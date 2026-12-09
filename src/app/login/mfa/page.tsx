"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

export default function MfaPage() {
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    const sb = supabaseBrowser();
    const { data } = await sb.auth.mfa.listFactors();
    const factor = data?.totp[0];
    if (!factor) return setErr("Nenhum autenticador configurado. Procure o superadministrador.");
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (error) return setErr("Código inválido ou expirado.");
    router.replace("/");
  }
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <form onSubmit={verify} className="card w-full max-w-sm space-y-4">
        <h1 className="text-lg font-semibold">Verificação em duas etapas</h1>
        <input className="input text-center text-2xl tracking-[0.5em]" inputMode="numeric" maxLength={6} pattern="\d{6}" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Código de 6 dígitos" required />
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
        <button className="btn w-full">Verificar</button>
      </form>
    </main>
  );
}
