"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "./supabase/server";
import { readDeviceSession } from "./device-session";

type State = { error?: string; ok?: string } | null;
const time = z.string().regex(/^\d{2}:\d{2}$/, "Horário inválido.");

const schema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("carreta"), work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), quantity: z.coerce.number().int().min(1, "Mínimo 1 carreta.").max(20), reference: z.string().trim().max(60).optional(), description: z.string().trim().min(3, "Descreva a descarga."), starts_at: time.or(z.literal("")).optional(), ends_at: time.or(z.literal("")).optional() }),
  z.object({ kind: z.literal("hora_extra"), work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), starts_at: time, ends_at: time, description: z.string().trim().min(3, "Informe o motivo.") }),
]);

export async function createExtra(_: State, form: FormData): Promise<State> {
  const ctx = await requireUser();
  if (!ctx) return { error: "Sessão expirada." };
  const { data: emp } = await ctx.sb.from("employees").select("id").eq("user_id", ctx.profile.id).maybeSingle();
  if (!emp) return { error: "Cadastro de funcionário não encontrado." };
  return insertExtra(ctx.sb, ctx.profile.company_id, emp.id, form, "/extras");
}

/** Mesmo lançamento pelo app do celular (sessão do aparelho validada no servidor). */
export async function createDeviceExtra(_: State, form: FormData): Promise<State> {
  const ctx = await readDeviceSession();
  if (!ctx) return { error: "Sessão do aparelho expirada. Entre novamente." };
  return insertExtra(ctx.svc, ctx.employee.company_id, ctx.employee.id, form, "/app/extras");
}

async function insertExtra(sb: SupabaseClient, companyId: string, employeeId: string, form: FormData, path: string): Promise<State> {
  const p = schema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]!.message };
  const d = p.data;
  const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  if (d.work_date > today) return { error: "Não é possível lançar datas futuras." };
  if (d.kind === "hora_extra" && d.starts_at === d.ends_at) return { error: "Início e fim iguais." };

  const { data: cfg } = await sb.from("company_settings").select("carreta_value").eq("company_id", companyId).maybeSingle();
  const row = {
    company_id: companyId, employee_id: employeeId, kind: d.kind, work_date: d.work_date, description: d.description,
    starts_at: d.starts_at || null, ends_at: d.ends_at || null,
    ...(d.kind === "carreta" ? { quantity: d.quantity, reference: d.reference || null, unit_value: cfg?.carreta_value ?? 100 } : {}),
  };
  const { error } = await sb.from("extra_entries").insert(row);
  if (error) { console.error("insertExtra:", error.message); return { error: "Não foi possível enviar o lançamento." }; }
  revalidatePath(path);
  return { ok: "Lançamento enviado para aprovação." };
}

export async function decideExtra(form: FormData) {
  const p = z.object({ id: z.string().uuid(), decision: z.enum(["aprovada", "recusada"]), note: z.string().trim().max(300).optional() }).safeParse(Object.fromEntries(form));
  if (!p.success) return;
  const ctx = await requireUser();
  if (!ctx) return;
  await ctx.sb.rpc("decide_extra", { p_id: p.data.id, p_decision: p.data.decision, p_note: p.data.note ?? "" });
  revalidatePath("/admin/extras");
}
