"use server";
import { resolveLoginId } from "./access-core";
import { activateOnLogin } from "./device-session";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser, supabaseServer, supabaseService } from "./supabase/server";
import { faceInput, gateFace, logPunchFace } from "./face";

const punchSchema = z.object({
  punch: z.enum(["entrada", "inicio_intervalo", "fim_intervalo", "saida", "extra"]),
  idem: z.string().uuid(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  acc: z.number().nonnegative().optional(),
  face: faceInput.optional(),
  noFace: z.boolean().optional(),
});

export type PunchResult = { ok: true; nsr: number; at: string; hash: string; duplicate: boolean; face: string } | { ok: false; error: string; face?: "obrigatorio" | "nao_confere" };

export async function registerPunch(input: z.infer<typeof punchSchema>): Promise<PunchResult> {
  const parsed = punchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Dados de marcação inválidos." };
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: "Sua sessão expirou. Entre novamente." };
  const d = parsed.data;
  const svc = supabaseService();
  const { data: emp } = await ctx.sb.from("employees").select("id, company_id").eq("user_id", ctx.profile.id).maybeSingle();
  if (!emp) return { ok: false, error: "Sua conta não está ligada a um cadastro de funcionário." };
  const gate = await gateFace(svc, emp.id, d.face, d.noFace);
  if (!gate.allow) return { ok: false, error: gate.error, face: gate.face };
  // Horário é definido pelo banco (now()); o cliente não envia data/hora.
  const { data, error } = await ctx.sb.rpc("register_punch", { p_punch: d.punch, p_origin: "web", p_idem: d.idem, p_lat: d.lat ?? null, p_lng: d.lng ?? null, p_acc: d.acc ?? null }).single<{ record_id: string; nsr: number; recorded_at: string; receipt_hash: string; duplicate: boolean }>();
  if (error || !data) return { ok: false, error: "Não foi possível confirmar o registro. Tente novamente — a mesma tentativa não será duplicada." };
  if (!data.duplicate) await logPunchFace(svc, { companyId: emp.company_id, employeeId: emp.id, recordId: data.record_id, actor: ctx.profile.id }, d.face, gate.result).catch(() => null);
  revalidatePath("/ponto");
  return { ok: true, nsr: data.nsr, at: data.recorded_at, hash: data.receipt_hash, duplicate: data.duplicate, face: gate.result.status };
}

const loginSchema = z.object({ email: z.string().trim().min(3, "Informe seu e-mail ou celular."), password: z.string().min(6, "A senha tem ao menos 6 caracteres.") });

export async function login(_: unknown, form: FormData) {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const email = await resolveLoginId(parsed.data.email);
  const sb = await supabaseServer();
  const { error } = email ? await sb.auth.signInWithPassword({ email, password: parsed.data.password }) : { error: true };
  if (error) return { error: "Usuário ou senha não conferem. Confira os dados e tente de novo." };
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect("/login/mfa");
  // No celular, o login já ativa o aparelho para o ponto (funcionário vai direto para o app)
  const { data: u } = await sb.auth.getUser();
  const phone = u.user ? await activateOnLogin(u.user.id).catch(() => false) : false;
  const { data: prof } = u.user ? await sb.from("users").select("role").eq("id", u.user.id).maybeSingle() : { data: null };
  redirect(phone && prof?.role === "funcionario" ? "/app" : "/");
}

export async function logout() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/login");
}

const reqSchema = z.object({
  kind: z.enum(["correcao", "inclusao", "justificativa_atraso", "justificativa_ausencia", "compensacao", "folga", "ferias", "atestado"]),
  reason: z.string().trim().min(5, "Descreva o motivo com pelo menos 5 caracteres."),
  at: z.string().optional(),
  punch: z.string().optional(),
});

export async function createRequest(_: unknown, form: FormData) {
  const parsed = reqSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const ctx = await requireUser();
  if (!ctx) return { error: "Sessão expirada." };
  const { data: emp } = await ctx.sb.from("employees").select("id").eq("user_id", ctx.profile.id).single();
  if (!emp) return { error: "Cadastro de funcionário não encontrado." };
  const { kind, reason, at, punch } = parsed.data;
  const { error } = await ctx.sb.from("employee_requests").insert({ employee_id: emp.id, kind, reason, payload: at ? { at: new Date(`${at}:00-03:00`).toISOString(), punch } : {} });
  if (error) return { error: "Não foi possível enviar a solicitação." };
  revalidatePath("/solicitacoes");
  return { ok: "Solicitação enviada para análise." };
}

export async function decideRequest(form: FormData) {
  const s = z.object({ id: z.string().uuid(), decision: z.enum(["aprovada", "recusada"]), justification: z.string().trim().min(5) }).safeParse(Object.fromEntries(form));
  if (!s.success) return;
  const ctx = await requireUser();
  if (!ctx) return;
  await ctx.sb.rpc("decide_request", { p_request: s.data.id, p_decision: s.data.decision, p_justification: s.data.justification });
  revalidatePath("/admin/solicitacoes");
}
