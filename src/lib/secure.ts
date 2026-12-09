import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
/** Token aleatório criptograficamente seguro (256 bits), seguro para URL. */
export const newToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const safeEqual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

const secret = () => { const s = process.env.TERMINAL_SECRET; if (!s || s.length < 32) throw new Error("TERMINAL_SECRET ausente ou curto."); return s; };

/** Valor assinado (HMAC-SHA256) com expiração: usado em cookies curtos (presença no terminal, desafio WebAuthn, ticket do PIN). */
export function sign(payload: object) {
  const b = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${b}.${createHmac("sha256", secret()).update(b).digest("base64url")}`;
}
export function verify<T>(value: string | undefined | null): (T & { exp: number }) | null {
  if (!value) return null;
  const [b, mac] = value.split(".");
  if (!b || !mac) return null;
  const exp = createHmac("sha256", secret()).update(b).digest("base64url");
  if (!safeEqual(mac, exp)) return null;
  try {
    const p = JSON.parse(Buffer.from(b, "base64url").toString()) as T & { exp: number };
    return p.exp > Date.now() ? p : null;
  } catch { return null; }
}

export const secureCookie = (path = "/", maxAge?: number) => ({ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path, ...(maxAge ? { maxAge } : {}) });

export async function reqMeta() {
  const h = await headers();
  const ua = (h.get("user-agent") ?? "").slice(0, 300);
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64) || null;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return { ua, ip, host, origin: process.env.APP_URL?.replace(/\/$/, "") ?? `${proto}://${host}` };
}

/** Nome amigável do aparelho a partir do User-Agent (apenas exibição). */
export function deviceLabel(ua: string) {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? (ua.match(/Android [\d.]+; ([^;)]+?)(?: Build|\))/)?.[1]?.trim() || "Android") : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Dispositivo";
  const br = /EdgA?\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  return `${os} · ${br}`.slice(0, 80);
}

export type AuditRow = { company_id?: string | null; employee_id?: string | null; device_id?: string | null; terminal_id?: string | null; actor?: string | null; event: string; data?: Record<string, unknown> };
export async function securityAudit(svc: SupabaseClient, row: AuditRow) {
  const m = await reqMeta();
  await svc.from("security_audit_logs").insert({ ...row, data: row.data ?? {}, ip: m.ip, user_agent: m.ua });
}

export const onlyDigits = (s: string) => s.replace(/\D/g, "");
