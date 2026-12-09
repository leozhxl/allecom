"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { activateEmployeeDevice } from "@/lib/checkin";
import { PasskeySetup } from "./passkey-setup";

export function ConfirmActivation({ token, name, proof, swap, expiresAt }: { token: string; name: string; proof: "cpf" | "matricula"; swap: boolean; expiresAt: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(activateEmployeeDevice, null);
  const [left, setLeft] = useState(() => Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)));
  useEffect(() => { const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000); return () => clearInterval(t); }, []);

  if (state?.ok) return (
    <section className="mt-14">
      <ShieldCheck className="h-9 w-9 text-lime" strokeWidth={1.2} />
      <h1 className="mt-6 font-display text-4xl font-light leading-tight">Celular ativado.</h1>
      <p className="mt-4 text-sm text-white/50">A partir de agora, abra o app e toque em “Registrar ponto”. Para mais segurança, crie uma passkey: assim você volta a entrar com a biometria, mesmo se a sessão expirar.</p>
      <div className="mt-8 space-y-3">
        <PasskeySetup onDone={() => setTimeout(() => router.replace("/app"), 1200)} />
        <button onClick={() => router.replace("/app")} className="h-14 w-full bg-cream text-sm font-medium text-ink">Ir para o registro de ponto</button>
      </div>
    </section>
  );
  return (
    <form action={action} className="mt-12">
      <input type="hidden" name="token" value={token} />
      <p className="text-[10px] uppercase tracking-[0.32em] text-white/45">{swap ? "Troca de celular" : "Confirmar identidade"}</p>
      <h1 className="mt-4 font-display text-[2.4rem] font-light leading-[1.05]">Olá, {name}</h1>
      <p className="mt-4 text-sm text-white/50">Para vincular este celular ao seu ponto, confirme {proof === "cpf" ? "seu CPF" : "sua matrícula"}.{swap ? " O celular anterior será desconectado." : ""}</p>
      <div className="mt-10"><label htmlFor="proof" className="text-[10px] uppercase tracking-[0.28em] text-white/45">{proof === "cpf" ? "CPF" : "Matrícula"}</label><input id="proof" name="proof" required inputMode={proof === "cpf" ? "numeric" : "text"} autoComplete="off" className="lux-input" /></div>
      {state?.error && <p role="alert" className="mt-6 border-l-2 border-red-400 bg-red-500/10 px-3 py-2 text-sm text-red-200">{state.error}</p>}
      <button disabled={pending || left === 0} className="mt-10 h-14 w-full bg-cream text-sm font-medium text-ink disabled:opacity-60">{pending ? "Vinculando…" : left === 0 ? "Código expirado" : "Vincular este celular"}</button>
      <p className="mt-3 text-center text-xs tabular-nums text-white/40">Código válido por {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
    </form>
  );
}
