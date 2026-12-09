"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { activateDevice } from "@/lib/terminal";

export default function Ativar() {
  const [state, action, pending] = useActionState(activateDevice, null);
  const router = useRouter();
  useEffect(() => { if (state?.ok) router.replace("/terminal"); }, [state, router]);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-navy p-6 text-white">
      <form action={action} className="w-full max-w-sm space-y-4">
        <p className="text-xs font-semibold tracking-widest"><span className="brand-text">ALL.ECOMM</span> <span className="text-slate-400">TIME</span> · TERMINAL</p>
        <h1 className="text-2xl font-semibold">Ativar este dispositivo</h1>
        <p className="text-sm text-slate-400">Informe o código de ativação gerado pelo superadministrador em Sistema → Terminais.</p>
        <input name="token" required autoComplete="off" className="input bg-slate-900 text-white" aria-label="Código de ativação" />
        {state?.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? "Ativando…" : "Ativar"}</button>
      </form>
    </main>
  );
}
