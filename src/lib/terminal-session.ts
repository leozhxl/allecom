import "server-only";
import { cookies } from "next/headers";
import { supabaseService } from "./supabase/server";
import { sha } from "./secure";

/** Identifica a tela /terminal pelo par de cookies (terminal ativo + sessão desta tela não revogada). */
export async function readTerminalSession() {
  const jar = await cookies();
  const token = jar.get("allecom_terminal")?.value, session = jar.get("allecom_tsess")?.value;
  if (!token || !session) return null;
  const svc = supabaseService();
  const { data: s } = await svc.from("terminal_sessions").select("id, revoked_at, terminals!inner(id, name, active, token_hash, company_id, units(name))").eq("token_hash", sha(session)).maybeSingle();
  const t = s?.terminals as unknown as { id: string; name: string; active: boolean; token_hash: string; company_id: string; units: { name: string } | null } | undefined;
  if (!s || s.revoked_at || !t?.active || t.token_hash !== sha(token)) return null;
  return { svc, sessionId: s.id as string, terminal: { id: t.id, name: t.name, company_id: t.company_id, unit: t.units?.name ?? null } };
}
