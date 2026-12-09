import { fmtMin } from "@/lib/engine/journey";
import type { MirrorDay } from "@/lib/mirror";

/** Tabela do espelho de ponto (usada na tela, no espelho do funcionário e na impressão/PDF). */
export function MirrorTable({ days, compact = false }: { days: MirrorDay[]; compact?: boolean }) {
  const cell = compact ? "px-1.5 py-1" : "px-3 py-2";
  return (
    <table className={`w-full ${compact ? "text-[10px]" : "text-sm"}`}>
      <thead className="border-b border-slate-300 text-left uppercase tracking-wider text-slate-500"><tr>
        {["Data", "Marcações originais", "Marcações tratadas", "Intervalo", "Previsto", "Trabalhado", "Extras", "Faltas", "Saldo", "Observações"].map((h) => <th key={h} className={`${cell} font-medium`}>{h}</th>)}
      </tr></thead>
      <tbody>
        {days.map((d) => (
          <tr key={d.date} className={`border-b border-slate-100 align-top dark:border-slate-800 ${d.incomplete ? "bg-red-50/60 dark:bg-red-950/20" : d.note ? "text-slate-500" : ""}`}>
            <td className={`${cell} whitespace-nowrap tabular-nums`}>{d.date.slice(8)}/{d.date.slice(5, 7)} <span className="text-slate-400">{d.weekday}</span></td>
            <td className={`${cell} tabular-nums`}>{d.original.map((o, i) => <span key={i} className={`mr-1.5 ${o.ignored ? "line-through text-slate-400" : ""}`}>{o.time}{o.flag === "fora_da_area" && <sup className="text-warn">L</sup>}</span>)}</td>
            <td className={`${cell} tabular-nums`}>{d.treated.map((t, i) => <span key={i} className={`mr-1.5 ${t.included ? "text-brand" : ""}`}>{t.time}{t.included && <sup>I</sup>}</span>)}</td>
            <td className={`${cell} tabular-nums`}>{d.breakMinutes ? fmtMin(d.breakMinutes) : ""}</td>
            <td className={`${cell} tabular-nums`}>{d.expected ? fmtMin(d.expected) : ""}</td>
            <td className={`${cell} tabular-nums`}>{d.workedMinutes ? fmtMin(d.workedMinutes) : ""}</td>
            <td className={`${cell} tabular-nums`}>{d.overtimeMinutes ? fmtMin(d.overtimeMinutes) : ""}</td>
            <td className={`${cell} tabular-nums`}>{d.missingMinutes ? fmtMin(d.missingMinutes) : ""}</td>
            <td className={`${cell} tabular-nums font-medium ${d.balanceMinutes < 0 ? "text-bad" : d.balanceMinutes > 0 ? "text-ok" : ""}`}>{d.balanceMinutes ? fmtMin(d.balanceMinutes) : ""}</td>
            <td className={cell}>{[d.note, d.incomplete && "Registro incompleto", d.lateMinutes && `Atraso ${d.lateMinutes} min`, ...d.justifications].filter(Boolean).join(" · ")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function MirrorLegend() {
  return <p className="text-xs text-slate-500">Riscado: marcação original desconsiderada por ajuste aprovado · <span className="text-brand">I</span>: incluída por ajuste aprovado · <span className="text-warn">L</span>: fora da área autorizada. Marcações originais nunca são alteradas.</p>;
}
