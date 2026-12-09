"use client";
import { useActionState } from "react";

type State = { error?: string; ok?: string } | null;

/** Formulário genérico ligado a uma server action com mensagens de erro/sucesso. */
export function ActionForm({ action, children, submit = "Salvar", className = "" }: { action: (s: State, f: FormData) => Promise<State>; children: React.ReactNode; submit?: string; className?: string }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className={`space-y-3 ${className}`}>
      {children}
      {state?.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-ok">{state.ok}</p>}
      <button className="btn" disabled={pending}>{pending ? "Processando…" : submit}</button>
    </form>
  );
}
