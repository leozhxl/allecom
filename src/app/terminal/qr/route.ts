import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { newToken, reqMeta, sha } from "@/lib/secure";
import { readTerminalSession } from "@/lib/terminal-session";

export const dynamic = "force-dynamic";
const TTL_MS = 30_000;

/** Novo desafio QR (30s). O conteúdo é só uma URL com token aleatório: nenhum dado pessoal. */
export async function GET() {
  const ctx = await readTerminalSession();
  if (!ctx) return NextResponse.json({ error: "Terminal não autorizado." }, { status: 401 });
  const { data: last } = await ctx.svc.from("qr_challenges").select("created_at").eq("terminal_session_id", ctx.sessionId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (last && Date.now() - new Date(last.created_at).getTime() < 5_000) return NextResponse.json({ error: "Aguarde." }, { status: 429, headers: { "Retry-After": "5" } });
  const token = newToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + TTL_MS);
  const { error } = await ctx.svc.from("qr_challenges").insert({ terminal_session_id: ctx.sessionId, terminal_id: ctx.terminal.id, token_hash: sha(token), expires_at: expiresAt.toISOString() });
  if (error) return NextResponse.json({ error: "Falha ao gerar QR." }, { status: 500 });
  await Promise.all([
    ctx.svc.from("terminal_sessions").update({ last_seen_at: now.toISOString() }).eq("id", ctx.sessionId),
    ctx.svc.from("terminals").update({ last_seen_at: now.toISOString() }).eq("id", ctx.terminal.id),
  ]);
  const { origin } = await reqMeta();
  const svg = await QRCode.toString(`${origin}/c/${token}`, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0a0a0a", light: "#f5f1ea" } });
  return NextResponse.json({ svg, expiresAt: expiresAt.toISOString(), serverNow: now.toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
