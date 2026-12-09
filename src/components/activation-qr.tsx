"use client";
import { useEffect, useState } from "react";

type Gen = () => Promise<{ ok: true; url: string; svg: string; expiresAt: string } | { ok: false; error: string }>;

/** QR de ativação de uso único (5 min) com contagem regressiva e link para ativar neste mesmo aparelho. */
export function ActivationQr({ generate, autoStart = false, allowSelf = true }: { generate: Gen; autoStart?: boolean; allowSelf?: boolean }) {
  const [qr, setQr] = useState<{ url: string; svg: string; exp: number } | null>(null);
  const [left, setLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function make() {
    setBusy(true); setError(null);
    const r = await generate().catch(() => ({ ok: false as const, error: "Falha de conexão." }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setQr({ url: r.url, svg: r.svg, exp: new Date(r.expiresAt).getTime() });
  }
  useEffect(() => { if (autoStart) make(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!qr) return; const t = setInterval(() => setLeft(Math.max(0, Math.round((qr.exp - Date.now()) / 1000))), 250); return () => clearInterval(t); }, [qr]);
  const expired = qr && left === 0;
  if (!qr || expired) return (
    <div>
      {expired && <p className="mb-3 text-xs text-amber-300">QR expirado. Gere outro.</p>}
      <button onClick={make} disabled={busy} className="h-12 w-full bg-cream text-sm font-medium text-ink disabled:opacity-60">{busy ? "Gerando…" : "Gerar QR de ativação"}</button>
      {error && <p role="alert" className="mt-2 text-xs text-red-300">{error}</p>}
    </div>
  );
  return (
    <div>
      <div className="mx-auto w-full max-w-[260px] bg-cream p-4 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr.svg }} />
      <div className="mx-auto mt-3 h-[2px] w-full max-w-[260px] bg-white/10"><div className="brand-line h-full transition-[width] duration-300" style={{ width: `${(left / 300) * 100}%` }} /></div>
      <p className="mt-2 text-center text-xs tabular-nums text-white/50">Expira em {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} · uso único</p>
      {allowSelf && <a href={qr.url} className="mt-5 flex h-12 items-center justify-center border border-white/15 text-sm text-white/85">Ativar neste aparelho</a>}
    </div>
  );
}
