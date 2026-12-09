"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import { Fingerprint } from "lucide-react";
import { passkeyLoginOptions, passkeyLoginVerify } from "@/lib/passkeys";

export function PasskeyLogin() {
  const router = useRouter();
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);
  if (!supported) return <p className="text-xs text-white/40">Este navegador não suporta passkeys. Use a ativação por QR Code.</p>;
  async function go() {
    setBusy(true); setError(null);
    try {
      const options = await passkeyLoginOptions();
      const r = await passkeyLoginVerify(await startAuthentication({ optionsJSON: options }));
      if (r.ok) return router.replace("/app");
      setError(r.error);
    } catch (e) {
      setError((e as Error).name === "NotAllowedError" ? "Operação cancelada ou nenhuma passkey encontrada neste aparelho." : "Não foi possível entrar com passkey.");
    } finally { setBusy(false); }
  }
  return (
    <>
      <button onClick={go} disabled={busy} className="flex h-14 w-full items-center justify-between bg-cream px-6 text-sm font-medium text-ink disabled:opacity-60">{busy ? "Aguardando o aparelho…" : "Entrar com passkey"}<Fingerprint className="h-5 w-5" strokeWidth={1.4} /></button>
      {error && <p role="alert" className="border-l-2 border-red-400 bg-red-500/10 px-3 py-2 text-xs text-red-200">{error}</p>}
    </>
  );
}
