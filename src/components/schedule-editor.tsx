"use client";
import { useActionState, useState } from "react";
import { saveSchedule } from "@/lib/planning";
import { PRESETS, shiftMinutes, type DayShift, type ScheduleRules } from "@/lib/engine/schedule";
import { fmtMin } from "@/lib/engine/journey";

const WEEK = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const today = () => new Date().toISOString().slice(0, 10);

export function ScheduleEditor({ id, name = "", kind = "personalizada", rules: initial }: { id?: string; name?: string; kind?: string; rules?: ScheduleRules }) {
  const [state, action, pending] = useActionState(saveSchedule, null);
  const [rules, setRules] = useState<ScheduleRules>(initial ?? PRESETS.comercial!.rules);
  const [k, setK] = useState(initial ? kind : "comercial");
  const [n, setN] = useState(name);

  const setDay = (i: number, d: DayShift | null) => setRules((r) => ({ ...r, days: r.days.map((x, j) => (j === i ? d : x)) }));
  const applyPreset = (key: string) => { const p = PRESETS[key]; if (!p) return; setK(key); setRules({ ...p.rules, anchor: p.rules.mode === "cycle" ? today() : undefined }); if (!n) setN(p.label); };
  const total = rules.days.reduce((s, d) => s + (d ? shiftMinutes(d) : 0), 0);

  return (
    <form action={action} className="card space-y-5">
      {id && <input type="hidden" name="id" value={id} />}
      <input type="hidden" name="rules" value={JSON.stringify(rules)} />
      <input type="hidden" name="kind" value={k} />
      {!id && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(PRESETS).map(([key, p]) => <button key={key} type="button" onClick={() => applyPreset(key)} className={`rounded-md border px-3 py-1.5 text-xs ${k === key ? "border-brand bg-brand/10 text-brand dark:bg-brand/20" : "border-slate-300 dark:border-slate-700"}`}>{p.label}</button>)}
          <button type="button" onClick={() => { setK("personalizada"); setRules({ mode: "cycle", anchor: today(), days: [{ start: "08:00", end: "17:00", breakMin: 60 }, null] }); }} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700">Ciclo personalizado</button>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <div><label className="label" htmlFor="name">Nome *</label><input id="name" name="name" required minLength={2} value={n} onChange={(e) => setN(e.target.value)} className="input" /></div>
        <div><label className="label" htmlFor="vf">{id ? "Vigência da nova versão *" : "Vigente a partir de *"}</label><input id="vf" name="valid_from" type="date" required defaultValue={today()} className="input" /></div>
        {rules.mode === "cycle" && <div><label className="label" htmlFor="anc">Início do ciclo (dia 1)</label><input id="anc" type="date" value={rules.anchor ?? ""} onChange={(e) => setRules({ ...rules, anchor: e.target.value })} className="input" required /></div>}
      </div>

      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-2">{rules.mode === "weekly" ? "Dia" : "Dia do ciclo"}</th><th>Trabalha</th><th>Início</th><th>Fim</th><th>Intervalo (min)</th><th className="text-right">Previsto</th></tr></thead>
        <tbody>
          {rules.days.map((d, i) => (
            <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
              <td className="py-2 font-medium">{rules.mode === "weekly" ? WEEK[i] : `Dia ${i + 1}`}</td>
              <td><input type="checkbox" aria-label="Dia de trabalho" checked={!!d} onChange={(e) => setDay(i, e.target.checked ? { start: "08:00", end: "17:00", breakMin: 60 } : null)} /></td>
              <td>{d && <input type="time" aria-label="Início" value={d.start} onChange={(e) => setDay(i, { ...d, start: e.target.value })} className="input w-28" />}</td>
              <td>{d && <input type="time" aria-label="Fim" value={d.end} onChange={(e) => setDay(i, { ...d, end: e.target.value })} className="input w-28" />}</td>
              <td>{d && <input type="number" aria-label="Intervalo" min={0} max={240} value={d.breakMin} onChange={(e) => setDay(i, { ...d, breakMin: Number(e.target.value) })} className="input w-24" />}</td>
              <td className="text-right tabular-nums">{d ? <>{fmtMin(shiftMinutes(d))}{d.end <= d.start && <span className="ml-1 text-xs text-warn">+1d</span>}</> : <span className="text-slate-400">folga</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rules.mode === "cycle" && (
        <div className="flex gap-2 text-xs">
          <button type="button" className="underline" onClick={() => setRules({ ...rules, days: [...rules.days, null] })} disabled={rules.days.length >= 28}>+ dia no ciclo</button>
          <button type="button" className="underline" onClick={() => setRules({ ...rules, days: rules.days.slice(0, -1) })} disabled={rules.days.length <= 1}>− dia</button>
        </div>
      )}
      <p className="muted">Total do {rules.mode === "weekly" ? "semana" : "ciclo"}: <b className="tabular-nums">{fmtMin(total)}</b>. Confirme a validade da escala frente à legislação e aos instrumentos coletivos aplicáveis.</p>
      {state?.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Salvando…" : id ? "Salvar nova versão" : "Criar jornada"}</button>
    </form>
  );
}
