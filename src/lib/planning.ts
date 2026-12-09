"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "./supabase/server";
import { recalcEmployee } from "./recalc";
import { shiftMinutes, type ScheduleRules } from "./engine/schedule";

type State = { error?: string; ok?: string } | null;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");
const uuid = z.string().uuid();

async function admin() {
  const ctx = await requireUser();
  if (!ctx || !["superadmin", "rh"].includes(ctx.profile.role)) throw new Error("Sem permissão.");
  return ctx;
}
const first = (e: z.ZodError) => ({ error: e.issues[0]!.message });

// Departamentos e unidades ---------------------------------------------------
export async function saveOrg(_: State, form: FormData): Promise<State> {
  const ctx = await admin();
  const p = z.object({ table: z.enum(["departments", "units"]), name: z.string().trim().min(2, "Nome muito curto."), address: z.string().trim().optional() }).safeParse(Object.fromEntries(form));
  if (!p.success) return first(p.error);
  const row = p.data.table === "units" ? { name: p.data.name, address: p.data.address || null } : { name: p.data.name };
  const { error } = await ctx.sb.from(p.data.table).insert({ ...row, company_id: ctx.profile.company_id });
  if (error) return { error: error.code === "23505" ? "Já existe um registro com esse nome." : "Não foi possível salvar." };
  revalidatePath("/admin/estrutura");
  return { ok: "Salvo." };
}

export async function saveLocation(_: State, form: FormData): Promise<State> {
  const ctx = await admin();
  const p = z.object({ name: z.string().trim().min(2), unit_id: uuid.or(z.literal("")).transform((v) => v || null), lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), radius_m: z.coerce.number().int().min(20, "Raio mínimo de 20 m.").max(5000) }).safeParse(Object.fromEntries(form));
  if (!p.success) return first(p.error);
  const { error } = await ctx.sb.from("authorized_locations").insert({ ...p.data, company_id: ctx.profile.company_id });
  if (error) return { error: "Não foi possível salvar o local." };
  revalidatePath("/admin/estrutura");
  return { ok: "Local autorizado cadastrado." };
}

// Jornadas versionadas -------------------------------------------------------
const shift = z.object({ start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/), breakMin: z.number().int().min(0).max(240) });
const rulesSchema = z.object({ mode: z.enum(["weekly", "cycle"]), anchor: date.optional(), days: z.array(shift.nullable()).min(1).max(28) })
  .refine((r) => r.mode === "weekly" ? r.days.length === 7 : !!r.anchor, "Escala cíclica exige data de início do ciclo.")
  .refine((r) => r.days.some(Boolean), "Defina ao menos um dia de trabalho.")
  .refine((r) => r.days.every((d) => !d || shiftMinutes(d) > 0), "Intervalo maior que a duração do turno.");

const KINDS = ["comercial", "44h", "40h", "12x36", "6x1", "5x2", "flexivel", "noturno", "personalizada"] as const;

export async function saveSchedule(_: State, form: FormData): Promise<State> {
  const ctx = await admin();
  let rules: ScheduleRules;
  try { rules = rulesSchema.parse(JSON.parse(String(form.get("rules")))); } catch (e) { return e instanceof z.ZodError ? first(e) : { error: "Regras inválidas." }; }
  const p = z.object({ id: uuid.optional(), name: z.string().trim().min(2, "Informe o nome."), kind: z.enum(KINDS), valid_from: date }).safeParse({ ...Object.fromEntries(form), id: form.get("id") || undefined });
  if (!p.success) return first(p.error);
  const weekly = rules.mode === "weekly" ? rules.days.reduce((s, d) => s + (d ? shiftMinutes(d) : 0), 0) : Math.round((rules.days.reduce((s, d) => s + (d ? shiftMinutes(d) : 0), 0) / rules.days.length) * 7);

  let id = p.data.id;
  if (!id) {
    const { data, error } = await ctx.sb.from("work_schedules").insert({ company_id: ctx.profile.company_id, name: p.data.name, kind: p.data.kind, weekly_minutes: weekly }).select("id").single();
    if (error || !data) return { error: "Não foi possível criar a jornada." };
    id = data.id;
  } else {
    await ctx.sb.from("work_schedules").update({ name: p.data.name, kind: p.data.kind, weekly_minutes: weekly }).eq("id", id);
  }
  const { error } = await ctx.sb.from("schedule_versions").insert({ schedule_id: id, valid_from: p.data.valid_from, rules, created_by: ctx.profile.id });
  if (error) return { error: error.code === "23505" ? "Já existe uma versão com essa vigência. Escolha outra data." : "Não foi possível salvar a versão." };
  revalidatePath("/admin/escalas");
  redirect(`/admin/escalas/${id}`);
}

export async function assignSchedule(_: State, form: FormData): Promise<State> {
  const ctx = await admin();
  const p = z.object({ schedule_id: uuid, department_id: uuid.or(z.literal("")), employee_id: uuid.or(z.literal("")) }).safeParse(Object.fromEntries(form));
  if (!p.success || (!p.data.department_id && !p.data.employee_id)) return { error: "Escolha um departamento ou um funcionário." };
  let q = ctx.sb.from("employees").update({ schedule_id: p.data.schedule_id }, { count: "exact" }).eq("active", true);
  q = p.data.employee_id ? q.eq("id", p.data.employee_id) : q.eq("department_id", p.data.department_id);
  const { error, count } = await q;
  if (error) return { error: "Não foi possível atribuir." };
  revalidatePath("/admin/escalas");
  return { ok: `Jornada atribuída a ${count ?? 0} funcionário(s).` };
}

// Feriados, férias e afastamentos --------------------------------------------
export async function addHoliday(_: State, form: FormData): Promise<State> {
  const ctx = await admin();
  const p = z.object({ day: date, name: z.string().trim().min(2, "Informe o nome do feriado."), unit_id: uuid.or(z.literal("")).transform((v) => v || null) }).safeParse(Object.fromEntries(form));
  if (!p.success) return first(p.error);
  const { error } = await ctx.sb.from("holidays").insert({ ...p.data, company_id: ctx.profile.company_id });
  if (error) return { error: error.code === "23505" ? "Feriado já cadastrado nessa data." : "Não foi possível salvar." };
  revalidatePath("/admin/escalas");
  return { ok: "Feriado cadastrado." };
}

export async function removeHoliday(form: FormData) {
  const ctx = await admin();
  await ctx.sb.from("holidays").delete().eq("id", uuid.parse(form.get("id")));
  revalidatePath("/admin/escalas");
}

export async function addLeave(_: State, form: FormData): Promise<State> {
  const ctx = await admin();
  const p = z.object({ type: z.enum(["vacations", "absences"]), employee_id: uuid, starts_on: date, ends_on: date, kind: z.string().trim().optional() })
    .refine((x) => x.ends_on >= x.starts_on, "A data final deve ser igual ou posterior à inicial.")
    .refine((x) => x.type === "vacations" || (x.kind?.length ?? 0) >= 2, "Informe o tipo de afastamento.")
    .safeParse({ ...Object.fromEntries(form), employee_id: form.get("employee_id") || undefined });
  if (!p.success) return first(p.error);
  const { type, kind, ...row } = p.data;
  const { error } = await ctx.sb.from(type).insert(type === "vacations" ? { ...row, approved_by: ctx.profile.id } : { ...row, kind });
  if (error) return { error: error.code === "23P01" ? "Já existem férias nesse período." : "Não foi possível salvar." };
  revalidatePath("/admin/ferias");
  return { ok: type === "vacations" ? "Férias programadas." : "Afastamento registrado." };
}

// Recálculo ------------------------------------------------------------------
export async function recalc(_: State, form: FormData): Promise<State> {
  const ctx = await admin();
  const p = z.object({ from: date, to: date, employee_id: uuid.or(z.literal("")) }).refine((x) => x.to >= x.from, "Período inválido.").safeParse(Object.fromEntries(form));
  if (!p.success) return first(p.error);
  if ((Date.parse(p.data.to) - Date.parse(p.data.from)) / 86400_000 > 62) return { error: "Recalcule no máximo 2 meses por vez." };
  const ids = p.data.employee_id ? [p.data.employee_id] : ((await ctx.sb.from("employees").select("id").eq("active", true)).data ?? []).map((e) => e.id);
  let days = 0, ledger = 0;
  try {
    for (const id of ids) { const r = await recalcEmployee(ctx.sb, id, p.data.from, p.data.to, ctx.profile.id); days += r.days; ledger += r.ledger; }
  } catch { return { error: "Falha no recálculo. Nenhum período fechado foi alterado." }; }
  revalidatePath("/admin");
  return { ok: `${ids.length} funcionário(s), ${days} dia(s) calculados, ${ledger} lançamento(s) no banco de horas.` };
}
