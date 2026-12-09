"use client";
import { useActionState, useState } from "react";
import { createExtra } from "@/lib/extras";

type Act = (s: { error?: string; ok?: string } | null, f: FormData) => Promise<{ error?: string; ok?: string } | null>;
import { brl } from "@/lib/engine/extras";

export function ExtraForm({ carretaValue, submit = createExtra }: { carretaValue: number; submit?: Act }) {
  const [state, action, pending] = useActionState(submit, null);
  const [kind, setKind] = useState<"carreta" | "hora_extra">("carreta");
  const [qty, setQty] = useState(1);
  const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  return (
    <form action={action} className="card space-y-4">
      <input type="hidden" name="kind" value={kind} />
      <div className="grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1 text-sm dark:bg-slate-800" role="tablist">
        {([["carreta", "Descarga de carreta"], ["hora_extra", "Hora extra"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={`rounded px-3 py-2 font-medium ${kind === k ? "bg-white shadow-sm dark:bg-slate-950" : "text-slate-500"}`}>{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="wd">Data *</label><input id="wd" name="work_date" type="date" required max={today} defaultValue={today} className="input" /></div>
        {kind === "carreta" && <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="q">Carretas descarregadas *</label><input id="q" name="quantity" type="number" min={1} max={20} value={qty} onChange={(e) => setQty(Number(e.target.value))} required className="input" /></div>}
        <div><label className="label" htmlFor="st">Início{kind === "hora_extra" && " *"}</label><input id="st" name="starts_at" type="time" required={kind === "hora_extra"} className="input" /></div>
        <div><label className="label" htmlFor="en">Fim{kind === "hora_extra" && " *"}</label><input id="en" name="ends_at" type="time" required={kind === "hora_extra"} className="input" /></div>
        {kind === "carreta" && <div className="col-span-2"><label className="label" htmlFor="ref">Placa ou nota fiscal</label><input id="ref" name="reference" maxLength={60} className="input" placeholder="Opcional" /></div>}
        <div className="col-span-2"><label className="label" htmlFor="ds">{kind === "carreta" ? "Descrição *" : "Motivo *"}</label><input id="ds" name="description" required minLength={3} placeholder={kind === "carreta" ? "Ex.: descarga de eletrônicos, fornecedor X" : "Ex.: separação de pedidos da promoção"} className="input" /></div>
      </div>
      {kind === "carreta" && <p className="text-sm">Valor: <b>{brl(qty * carretaValue)}</b> <span className="text-slate-500">({brl(carretaValue)} por carreta)</span></p>}
      <p className="text-xs text-slate-500">O lançamento vai para aprovação do gestor, que confere com o seu ponto. Lembre-se de bater o ponto ao chegar e ao sair.</p>
      {state?.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-ok">{state.ok}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Enviando…" : "Enviar lançamento"}</button>
    </form>
  );
}
