"use client";
import { useActionState } from "react";
import { acceptInvite } from "@/lib/access";

export function AcceptInviteForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(acceptInvite, null);
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="token" value={decodeURIComponent(token)} />
      <div><label htmlFor="password" className="text-[10px] uppercase tracking-[0.28em] text-white/45">Nova senha</label><input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} placeholder="Mínimo 8 caracteres" className="lux-input" /></div>
      <div><label htmlFor="confirm" className="text-[10px] uppercase tracking-[0.28em] text-white/45">Repita a senha</label><input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} className="lux-input" /></div>
      {state?.error && <p role="alert" className="text-sm text-red-300">{state.error}</p>}
      <button disabled={pending} className="w-full bg-cream py-3.5 text-sm font-semibold text-ink transition hover:bg-white disabled:opacity-60">{pending ? "Salvando…" : "Criar senha e entrar"}</button>
      <p className="text-xs text-white/45">Depois, para entrar, use seu celular (com DDD) e esta senha.</p>
    </form>
  );
}
