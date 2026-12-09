"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, XCircle } from "lucide-react";
import { cancelEnrollmentCookie, enrollmentActivation, enrollmentStatus, requestEnrollment } from "@/lib/checkin";
import { ActivationQr } from "./activation-qr";

type St = Awaited<ReturnType<typeof enrollmentStatus>>;
const field = "lux-input";
const lab = "text-[10px] uppercase tracking-[0.28em] text-white/45";

export function Enrollment({ initial }: { initial: St }) {
  const router = useRouter();
  const [st, setSt] = useState(initial);
  const [state, action, pending] = useActionState(requestEnrollment, null);
  useEffect(() => { if (state?.ok) enrollmentStatus().then(setSt); }, [state]);
  // Aguardando aprovação: consulta a cada 10s
  useEffect(() => { if (st.status !== "pendente") return; const t = setInterval(() => enrollmentStatus().then(setSt), 10000); return () => clearInterval(t); }, [st.status]);

  if (st.status === "pendente") return (
    <section className="mt-16">
      <Clock3 className="h-8 w-8 text-amber-300" strokeWidth={1.2} />
      <h1 className="mt-6 font-display text-4xl font-light leading-tight">Aguardando<br />aprovação.</h1>
      <p className="mt-4 text-sm text-white/50">{st.name}, seu pedido foi enviado ao RH. Mantenha esta tela aberta ou volte depois — ela se atualiza sozinha.</p>
    </section>
  );
  if (st.status === "aprovado") return (
    <section className="mt-12">
      <CheckCircle2 className="h-8 w-8 text-lime" strokeWidth={1.2} />
      <h1 className="mt-6 font-display text-4xl font-light leading-tight">Acesso aprovado.</h1>
      <p className="mt-4 text-sm text-white/50">Toque para ativar neste celular, ou mostre o QR Code e leia com o celular que vai usar. Ele vale por 5 minutos e só uma vez.</p>
      <div className="mt-8"><ActivationQr generate={enrollmentActivation} /></div>
    </section>
  );
  if (st.status === "recusado") return (
    <section className="mt-16">
      <XCircle className="h-8 w-8 text-red-300" strokeWidth={1.2} />
      <h1 className="mt-6 font-display text-4xl font-light">Pedido não aprovado.</h1>
      {st.note && <p className="mt-4 text-sm text-white/60">Motivo: {st.note}</p>}
      <p className="mt-2 text-sm text-white/50">Procure o RH para mais informações.</p>
      <button onClick={async () => { await cancelEnrollmentCookie(); router.refresh(); setSt({ status: "nenhum" }); }} className="mt-8 h-12 w-full border border-white/15 text-sm">Fazer novo pedido</button>
    </section>
  );
  return (
    <form action={action} className="mt-12">
      <p className={lab}>Smart Check-in · primeiro acesso</p>
      <h1 className="mt-4 font-display text-[2.4rem] font-light leading-[1.05]">Ative seu celular<br />uma única vez.</h1>
      <p className="mt-4 text-sm text-white/50">Depois disso, você registra o ponto em segundos, sem digitar senha. O RH confirma seus dados antes de liberar.</p>
      <div className="mt-10 space-y-7">
        <div><label htmlFor="full_name" className={lab}>Nome completo</label><input id="full_name" name="full_name" required minLength={3} autoComplete="name" className={field} /></div>
        <div><label htmlFor="cpf" className={lab}>CPF</label><input id="cpf" name="cpf" required inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" className={field} /></div>
        <div><label htmlFor="email" className={lab}>E-mail (opcional)</label><input id="email" name="email" type="email" autoComplete="email" className={field} /></div>
        <div><label htmlFor="job_title" className={lab}>Cargo (opcional)</label><input id="job_title" name="job_title" className={field} /></div>
      </div>
      {state?.error && <p role="alert" className="mt-6 border-l-2 border-red-400 bg-red-500/10 px-3 py-2 text-sm text-red-200">{state.error}</p>}
      <button disabled={pending} className="mt-10 h-14 w-full bg-cream text-sm font-medium text-ink disabled:opacity-60">{pending ? "Enviando…" : "Solicitar ativação"}</button>
      <p className="mt-4 text-[11px] text-white/35">Seu CPF é usado só para confirmar sua identidade no cadastro da empresa e nunca aparece em QR Codes.</p>
      <p className="mt-6 text-xs text-white/45">Recebeu um QR do RH? Basta lê-lo com a câmera do celular.</p>
    </form>
  );
}
