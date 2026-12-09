import { NextResponse, type NextRequest } from "next/server";
import { supabaseService } from "@/lib/supabase/server";
import { secureCookie, securityAudit, sha, sign } from "@/lib/secure";
import { PRESENCE_COOKIE, readDeviceSession } from "@/lib/device-session";

export const dynamic = "force-dynamic";
const GRACE_MS = 60_000;      // tolera leitura no último segundo + rede lenta
const PRESENCE_MS = 3 * 60_000;

/**
 * Leitura do QR do terminal. O QR NÃO autentica: apenas comprova presença no local.
 * A identidade vem da sessão do aparelho (cookie HttpOnly). Sem sessão → ativação.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const go = (path: string) => NextResponse.redirect(new URL(path, req.url), 303);
  if (!/^[\w-]{40,60}$/.test(token)) return go("/app?qr=invalido");
  const svc = supabaseService();
  const { data: ch } = await svc.from("qr_challenges").select("id, terminal_id, expires_at, scans, terminals!inner(name, company_id, active)").eq("token_hash", sha(token)).maybeSingle();
  const term = ch?.terminals as unknown as { name: string; company_id: string; active: boolean } | undefined;
  const valid = !!ch && term?.active && new Date(ch.expires_at).getTime() + GRACE_MS > Date.now();
  const device = await readDeviceSession();

  if (ch && term) {
    await svc.from("qr_challenges").update({ scans: ch.scans + 1 }).eq("id", ch.id);
    await securityAudit(svc, { company_id: term.company_id, terminal_id: ch.terminal_id, employee_id: device?.employee.id ?? null, device_id: device?.device.id ?? null, event: valid ? "qr_lido" : "qr_expirado_lido" });
  }
  if (!device) return go(valid ? "/ativar?de=terminal" : "/ativar?qr=expirado");
  if (!valid) return go("/app?qr=expirado"); // nunca impede o registro: segue sem comprovação de presença
  const res = go("/app?via=terminal");
  res.cookies.set(PRESENCE_COOKIE, sign({ ch: ch!.id, term: ch!.terminal_id, termName: term!.name, sid: device.session.id, exp: Date.now() + PRESENCE_MS }), secureCookie("/", PRESENCE_MS / 1000));
  return res;
}
