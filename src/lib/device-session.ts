import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseService } from "./supabase/server";
import { deviceLabel, newToken, reqMeta, safeEqual, secureCookie, securityAudit, sha, verify } from "./secure";

export const DEVICE_COOKIE = "allecom_device";
export const PRESENCE_COOKIE = "allecom_presence";
const SESSION_DAYS = 180;      // renovada a cada uso (janela deslizante)
const ROTATE_AFTER_MS = 24 * 3600e3;

export type DeviceCtx = {
  svc: SupabaseClient;
  session: { id: string; created_at: string; expires_at: string };
  device: { id: string; label: string; company_id: string };
  employee: { id: string; full_name: string; company_id: string; schedule_id: string | null; user_id: string | null; email: string | null };
};

/** Cria sessão persistente para o aparelho e grava o cookie HttpOnly (id.segredo; o banco guarda só o hash). */
export async function startDeviceSession(svc: SupabaseClient, deviceId: string, employeeId: string, rotatedFrom?: string) {
  const m = await reqMeta();
  const secret = newToken();
  const { data, error } = await svc.from("employee_sessions").insert({
    device_id: deviceId, employee_id: employeeId, token_hash: sha(secret), ip: m.ip, user_agent: m.ua,
    expires_at: new Date(Date.now() + SESSION_DAYS * 86400e3).toISOString(),
  }).select("id").single();
  if (error || !data) throw new Error("Falha ao criar sessão.");
  if (rotatedFrom) await svc.from("employee_sessions").update({ revoked_at: new Date().toISOString(), revoke_reason: "rotacao", rotated_to: data.id }).eq("id", rotatedFrom);
  (await cookies()).set(DEVICE_COOKIE, `${data.id}.${secret}`, secureCookie("/", SESSION_DAYS * 86400));
  return data.id as string;
}

/** Valida o cookie do aparelho no servidor. Nunca confia no cliente: confere hash, revogação, validade, aparelho e funcionário ativos. */
export async function readDeviceSession(): Promise<DeviceCtx | null> {
  const raw = (await cookies()).get(DEVICE_COOKIE)?.value;
  const [id, secret] = raw?.split(".") ?? [];
  if (!id || !secret || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const svc = supabaseService();
  const { data: s } = await svc.from("employee_sessions")
    .select("id, token_hash, created_at, expires_at, revoked_at, last_seen_at, employee_devices!inner(id, label, company_id, status), employees!inner(id, full_name, company_id, schedule_id, user_id, email, active)")
    .eq("id", id).maybeSingle();
  if (!s || s.revoked_at || new Date(s.expires_at) < new Date() || !safeEqual(s.token_hash, sha(secret))) return null;
  const device = s.employee_devices as unknown as { id: string; label: string; company_id: string; status: string };
  const employee = s.employees as unknown as DeviceCtx["employee"] & { active: boolean };
  if (device.status !== "ativo" || !employee.active) return null;
  if (Date.now() - new Date(s.last_seen_at).getTime() > 5 * 60e3) {
    const now = new Date().toISOString();
    await Promise.all([
      svc.from("employee_sessions").update({ last_seen_at: now, expires_at: new Date(Date.now() + SESSION_DAYS * 86400e3).toISOString() }).eq("id", s.id),
      svc.from("employee_devices").update({ last_seen_at: now }).eq("id", device.id),
    ]);
  }
  return { svc, session: { id: s.id, created_at: s.created_at, expires_at: s.expires_at }, device, employee };
}

/** Rotação: sessões com mais de 24h recebem novo segredo (chamado apenas em Server Actions, onde é possível gravar cookie). */
export async function rotateIfNeeded(ctx: DeviceCtx) {
  if (Date.now() - new Date(ctx.session.created_at).getTime() < ROTATE_AFTER_MS) return;
  await startDeviceSession(ctx.svc, ctx.device.id, ctx.employee.id, ctx.session.id);
}

export type Presence = { ch: string; term: string; termName: string; sid: string; exp: number };
/** Presença no terminal válida apenas para a mesma sessão de aparelho que leu o QR. */
export async function readPresence(sessionId: string) {
  const p = verify<Presence>((await cookies()).get(PRESENCE_COOKIE)?.value);
  return p && p.sid === sessionId ? p : null;
}

/** Revoga aparelho, sessões e passkeys vinculadas. */
export async function revokeDeviceCascade(svc: SupabaseClient, deviceId: string, reason: string, actor: string | null) {
  const now = new Date().toISOString();
  await svc.from("employee_devices").update({ status: "revogado", revoked_at: now, revoked_by: actor, revoke_reason: reason }).eq("id", deviceId).eq("status", "ativo");
  await svc.from("employee_sessions").update({ revoked_at: now, revoke_reason: reason }).eq("device_id", deviceId).is("revoked_at", null);
  await svc.from("passkey_credentials").update({ revoked_at: now }).eq("device_id", deviceId).is("revoked_at", null);
}

/** Aviso ao funcionário (interno + e-mail/WhatsApp conforme preferências; e-mail direto se ele não tiver usuário). */
export async function notifyEmployee(svc: SupabaseClient, emp: { user_id: string | null; email: string | null }, title: string, body: string) {
  if (emp.user_id) {
    const { deliver } = await import("./notify");
    await deliver(svc, [{ user_id: emp.user_id, kind: "seguranca_dispositivo", title, body }]);
  } else if (emp.email && process.env.RESEND_API_KEY) {
    await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "ALL.ECOMM Time <no-reply@allecom.com.br>", to: emp.email, subject: title, text: `${body}\n\nSe não foi você, procure o RH imediatamente.\n\nALL.ECOMM Time` }) }).catch(() => null);
  }
}

/**
 * Ativação pelo login: quem entra com matrícula/celular e senha num CELULAR já fica com o aparelho ativado.
 * A senha comprova a identidade (substitui o QR de ativação). Não roda em computador nem se o aparelho já estiver ativo.
 */
export async function activateOnLogin(userId: string): Promise<boolean> {
  const m = await reqMeta();
  if (!/Android|iPhone|iPad|Mobile/i.test(m.ua)) return false;
  if (await readDeviceSession()) return true;
  const svc = supabaseService();
  const { data: emp } = await svc.from("employees").select("id, company_id, user_id, email, active").eq("user_id", userId).maybeSingle();
  if (!emp?.active) return false;
  const label = deviceLabel(m.ua);
  const { data: dev } = await svc.from("employee_devices").insert({ company_id: emp.company_id, employee_id: emp.id, label, user_agent: m.ua, last_seen_at: new Date().toISOString() }).select("id").single();
  if (!dev) return false;
  await startDeviceSession(svc, dev.id, emp.id);
  await securityAudit(svc, { company_id: emp.company_id, employee_id: emp.id, device_id: dev.id, actor: userId, event: "dispositivo_ativado", data: { aparelho: label, via: "login_senha" } });
  const when = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  await notifyEmployee(svc, emp, "Novo dispositivo vinculado ao seu ponto", `${label} foi vinculado ao seu ponto em ${when}, ao entrar com sua senha.`);
  return true;
}
