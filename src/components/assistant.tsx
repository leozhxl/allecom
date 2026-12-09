"use client";
import { useState, useTransition } from "react";
import { Send } from "lucide-react";
import { ask } from "@/lib/intelligence";

const EXAMPLES = ["Quantos funcionários estão trabalhando agora?", "Qual é o total de horas extras deste mês?", "Quais registros precisam de revisão?", "Como está o banco de horas do setor operacional?"];

export function Assistant() {
  const [q, setQ] = useState("");
  const [log, setLog] = useState<{ q: string; a: string; items?: string[] }[]>([]);
  const [pending, start] = useTransition();
  const send = (text: string) => { if (!text.trim()) return; setQ(""); start(async () => { try { const r = await ask(text); setLog((l) => [{ q: text, a: r.answer, items: r.items }, ...l].slice(0, 10)); } catch { setLog((l) => [{ q: text, a: "Não foi possível consultar agora." }, ...l]); } }); };
  return (
    <div className="space-y-3">
      <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="Pergunte sobre a operação…" className="input" aria-label="Pergunta" />
        <button className="btn" disabled={pending} aria-label="Enviar"><Send size={16} /></button>
      </form>
      {!log.length && <div className="flex flex-wrap gap-2">{EXAMPLES.map((e) => <button key={e} onClick={() => send(e)} className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:border-brand hover:text-brand dark:border-slate-700 dark:text-slate-400">{e}</button>)}</div>}
      {pending && <p className="muted">Consultando…</p>}
      <ul className="space-y-3">{log.map((m, i) => (
        <li key={i} className="text-sm"><p className="text-slate-500">{m.q}</p><p className="mt-1 font-medium">{m.a}</p>{m.items?.length ? <ul className="mt-1 list-inside list-disc text-xs text-slate-600 dark:text-slate-400">{m.items.map((x) => <li key={x}>{x}</li>)}</ul> : null}</li>
      ))}</ul>
    </div>
  );
}
