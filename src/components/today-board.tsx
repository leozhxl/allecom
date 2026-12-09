"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";

type Emp = { id: string; name: string; job: string | null };
type Rec = { employee_id: string; punch: string; recorded_at: string };
const COLS = [["entrada", "Entrada"], ["inicio_intervalo", "Almoço"], ["fim_intervalo", "Retorno"], ["saida", "Saída"]] as const;
const ST = {
  trabalhando: { label: "Trabalhando", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", dot: "bg-emerald-500 animate-pulse" },
  intervalo: { label: "Em intervalo", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400", dot: "bg-amber-500" },
  encerrou: { label: "Encerrou", cls: "bg-slate-500/15 text-slate-500", dot: "bg-slate-400" },
  ausente: { label: "Não bateu", cls: "bg-slate-500/10 text-slate-400", dot: "bg-slate-300 dark:bg-slate-600" },
} as const;
const ORDER = { trabalhando: 0, intervalo: 1, encerrou: 2, ausente: 3 };
const hm = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Quadro do dia em tempo real: quem bateu, que horas e quem está trabalhando agora. */
export function TodayBoard({ employees, initial }: { employees: Emp[]; initial: Rec[] }) {
  const [recs, setRecs] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sb = supabaseBrowser();
    const ch = sb.channel("today_board").on("postgres_changes", { event: "INSERT", schema: "public", table: "time_records" }, ({ new: r }) => {
      setRecs((s) => [...s, { employee_id: r.employee_id, punch: r.punch, recorded_at: r.recorded_at }]);
    }).subscribe();
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => { sb.removeChannel(ch); clearInterval(t); };
  }, []);

  const rows = useMemo(() => employees.map((e) => {
    const mine = recs.filter((r) => r.employee_id === e.id).sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
    const at = Object.fromEntries(COLS.map(([k]) => [k, mine.find((r) => r.punch === k)?.recorded_at]));
    let worked = 0;
    for (let i = 0; i < mine.length; i += 2) worked += ((mine[i + 1] ? new Date(mine[i + 1]!.recorded_at).getTime() : now) - new Date(mine[i]!.recorded_at).getTime()) / 60000;
    const status: keyof typeof ST = !mine.length ? "ausente" : mine.length % 2 ? "trabalhando" : mine.at(-1)!.punch === "saida" ? "encerrou" : "intervalo";
    return { ...e, at, status, worked: Math.max(0, Math.round(worked)), last: mine.at(-1)?.recorded_at };
  }).sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name)), [employees, recs, now]);

  const count = (s: keyof typeof ST) => rows.filter((r) => r.status === s).length;
  return (
    <section className="card p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
        <h2 className="flex items-center gap-3 text-xl font-semibold"><span className="size-3 animate-pulse rounded-full bg-emerald-500" />Ponto de hoje · ao vivo</h2>
        <div className="flex flex-wrap gap-2 text-sm">{(Object.keys(ST) as (keyof typeof ST)[]).map((s) => <span key={s} className={`rounded-full px-3.5 py-1.5 font-semibold ${ST[s].cls}`}>{ST[s].label}: {count(s)}</span>)}</div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-base">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500 dark:bg-slate-900/60"><tr>
            <th className="px-6 py-4 font-semibold">Funcionário</th><th className="px-4 py-4 font-semibold">Situação</th>
            {COLS.map(([k, l]) => <th key={k} className="px-4 py-4 text-center font-semibold">{l}</th>)}
            <th className="px-6 py-4 text-right font-semibold">Trabalhado</th>
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className={`border-t border-slate-100 transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40 ${r.status === "ausente" ? "opacity-60" : ""}`}>
              <td className="px-6 py-5"><p className="text-lg font-semibold">{r.name}</p>{r.job && <p className="text-sm text-slate-500">{r.job}</p>}</td>
              <td className="px-4 py-5"><span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold ${ST[r.status].cls}`}><span className={`size-2 rounded-full ${ST[r.status].dot}`} />{ST[r.status].label}</span></td>
              {COLS.map(([k]) => <td key={k} className={`px-4 py-5 text-center text-xl tabular-nums ${r.at[k] ? "font-semibold" : "text-slate-300 dark:text-slate-600"}`}>{r.at[k] ? hm(r.at[k]!) : "--:--"}</td>)}
              <td className="px-6 py-5 text-right text-xl font-semibold tabular-nums">{r.worked ? fmt(r.worked) : "—"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}
