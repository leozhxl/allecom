"use server";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser, supabaseService } from "./supabase/server";
import { groupJornadas } from "./engine/schedule";
import { suggestNext } from "./engine/journey";
import { reqMeta, securityAudit } from "./secure";

const COOKIE = "allecom_terminal";
const TSESS_COOKIE = "allecom_tsess";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => { const s = process.env.TERMINAL_SECRET; if (!s || s.length < 32) throw new Error("TERMINAL_SECRET ausente ou curto."); return s; };

/** Ticket de 60s que liga a identificação (PIN) à confirmação da marcação, sem sessão. */
function sign(payload: object) { const b = Buffer.from(JSON.stringify(payload)).toString("base64url"); return `${b}.${createHmac("sha256", secret()).update(b).digest("base64url")}`; }
function verify<T>(ticket: string): T | null {
  const [b, mac] = ticket.split(".");
  if (!b || !mac) return null;
  const exp = createHmac("sha256", secret()).update(b).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== exp.length || !timingSafeEqual(got, exp)) return null;
  const p = JSON.parse(Buffer.from(b, "base64url").toString()) as T & { exp: number };
  return p.exp > Date.now() ? p : null;
}

async function terminalToken() { return (await cookies()).get(COOKIE)?.value ?? null; }

// Administração ---------------------------------------------------------------
export async function createTerminal(_: unknown, form: FormData) {
  const ctx = await requireUser();
  if (!ctx || ctx.profile.role !== "superadmin") return { error: "Somente o superadministrador cadastra terminais." };
  const p = z.object({ name: z.string().trim().min(2, "Informe o nome."), unit_id: z.string().uuid().or(z.literal("")).transform((v) => v || null) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]!.message };
  const token = randomBytes(24).toString("base64url");
  const { error } = await ctx.sb.from("terminals").insert({ ...p.data, company_id: ctx.profile.company_id, token_hash: sha(token) });
  if (error) return { error: "Não foi possível cadastrar." };
  revalidatePath("/admin/terminais");
  return { ok: `Código de ativação (exibido uma única vez): ${token}` };
}

export async function setTerminalActive(form: FormData) {
  const ctx = await requireUser();
  if (!ctx || ctx.profile.role !== "superadmin") return;
  await ctx.sb.from("terminals").update({ active: form.get("active") === "true" }).eq("id", z.string().uuid().parse(form.get("id")));
  revalidatePath("/admin/terminais");
}

// Dispositivo ----------------------------------------------------------------
export async function activateDevice(_: unknown, form: FormData) {
  const token = String(form.get("token") ?? "").trim();
  if (token.length < 20) return { error: "Código inválido." };
  const svc = supabaseService();
  const { data } = await svc.from("terminals").select("id, company_id").eq("token_hash", sha(token)).eq("active", true).maybeSingle();
  if (!data) return { error: "Código inválido ou terminal desativado." };
  // Sessão própria desta tela (revogável em Dispositivos autorizados), usada para gerar o QR dinâmico
  const m = await reqMeta();
  const session = randomBytes(32).toString("base64url");
  const { error } = await svc.from("terminal_sessions").insert({ terminal_id: data.id, token_hash: sha(session), user_agent: m.ua, ip: m.ip });
  if (error) return { error: "Não foi possível ativar. Tente novamente." };
  await securityAudit(svc, { company_id: data.company_id, terminal_id: data.id, event: "terminal_ativado" });
  const opts = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/terminal", maxAge: 60 * 60 * 24 * 365 };
  const jar = await cookies();
  jar.set(COOKIE, token, opts);
  jar.set(TSESS_COOKIE, session, opts);
  return { ok: "Terminal ativado." };
}

type Ticket = { emp: string; term: string; name: string; exp: number };
export type IdentifyResult = { ok: true; ticket: string; name: string; suggested: string } | { ok: false; error: string };

export async function identify(registration: string, pin: string): Promise<IdentifyResult> {
  const token = await terminalToken();
  if (!token) return { ok: false, error: "Terminal não ativado." };
  if (!/^[\w.-]{1,20}$/.test(registration) || !/^\d{4,8}$/.test(pin)) return { ok: false, error: "Matrícula ou PIN inválidos." };
  const svc = supabaseService();
  const { data } = await svc.rpc("terminal_identify", { p_token_hash: sha(token), p_registration: registration, p_pin: pin }).single<{ employee_id: string | null; first_name: string | null; terminal_id: string | null; result: string }>();
  if (!data || data.result === "terminal_invalido") return { ok: false, error: "Terminal desativado. Procure o RH." };
  if (data.result === "bloqueado") return { ok: false, error: "Muitas tentativas. Aguarde 5 minutos." };
  if (data.result !== "ok" || !data.employee_id) return { ok: false, error: "Matrícula ou PIN inválidos." };

  const { data: recs } = await svc.from("time_records").select("recorded_at").eq("employee_id", data.employee_id).gte("recorded_at", new Date(Date.now() - 30 * 3600_000).toISOString());
  const groups = [...groupJornadas((recs ?? []).map((r) => new Date(r.recorded_at)), -180).values()];
  const last = groups.at(-1);
  const count = last && Date.now() - last.at(-1)!.getTime() <= 6 * 3600_000 ? last.length : 0;
  return { ok: true, ticket: sign({ emp: data.employee_id, term: data.terminal_id, name: data.first_name, exp: Date.now() + 60_000 }), name: data.first_name ?? "", suggested: suggestNext(count) };
}

export type TerminalPunchResult = { ok: true; name: string; at: string; nsr: number; hash: string } | { ok: false; error: string };

export async function terminalPunch(ticket: string, punch: string, idem: string): Promise<TerminalPunchResult> {
  const t = verify<Ticket>(ticket);
  if (!t) return { ok: false, error: "Tempo esgotado. Identifique-se novamente." };
  const p = z.object({ punch: z.enum(["entrada", "inicio_intervalo", "fim_intervalo", "saida", "extra"]), idem: z.string().uuid() }).safeParse({ punch, idem });
  if (!p.success) return { ok: false, error: "Marcação inválida." };
  const { data, error } = await supabaseService().rpc("register_punch", { p_punch: p.data.punch, p_origin: "terminal", p_idem: p.data.idem, p_employee: t.emp, p_terminal: t.term }).single<{ nsr: number; recorded_at: string; receipt_hash: string }>();
  if (error || !data) return { ok: false, error: "Registro NÃO confirmado. Tente novamente." };
  return { ok: true, name: t.name, at: data.recorded_at, nsr: data.nsr, hash: data.receipt_hash };
}
