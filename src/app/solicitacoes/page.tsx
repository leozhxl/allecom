"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { createRequest } from "@/lib/actions";

const KINDS = { inclusao: "Inclusão de marcação esquecida", correcao: "Correção de marcação", justificativa_atraso: "Justificativa de atraso", justificativa_ausencia: "Justificativa de ausência", compensacao: "Compensação de horas", folga: "Folga", ferias: "Férias" };

export default function NovaSolicitacao() {
  const [state, action, pending] = useActionState(createRequest, null);
  const [kind, setKind] = useState("inclusao");
  return (
    <main className="mx-auto max-w-md space-y-5 p-5">
      <Link href="/ponto" className="muted">← Voltar</Link>
      <h1 className="text-xl font-semibold">Nova solicitação</h1>
      <form action={action} className="card space-y-4">
        <div><label className="label" htmlFor="kind">Tipo</label><select id="kind" name="kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {(kind === "inclusao" || kind === "correcao") && (
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="at">Data e hora</label><input id="at" name="at" type="datetime-local" required className="input" /></div>
            <div><label className="label" htmlFor="punch">Marcação</label><select id="punch" name="punch" className="input"><option value="entrada">Entrada</option><option value="inicio_intervalo">Início intervalo</option><option value="fim_intervalo">Fim intervalo</option><option value="saida">Saída</option></select></div>
          </div>
        )}
        <div><label className="label" htmlFor="reason">Motivo</label><textarea id="reason" name="reason" rows={3} required minLength={5} className="input" /></div>
        {state?.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-ok">{state.ok}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? "Enviando…" : "Enviar solicitação"}</button>
      </form>
    </main>
  );
}
