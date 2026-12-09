import { requireUser } from "@/lib/supabase/server";
import { decideExtra } from "@/lib/extras";
import { brl, declaredMinutes, entryValue, totalsApproved, type ExtraEntry } from "@/lib/engine/extras";
import { fmtMin } from "@/lib/engine/journey";
import { monthRange, validMonth } from "@/lib/mirror";

export const dynamic = "force-dynamic";
type Row = ExtraEntry & { id: string; employee_id: string; work_date: string; reference: string | null; description: string; decision_note: string | null; employees: { full_name: string; registration: string } | null };

export default async function ExtrasAdmin({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { sb } = (await requireUser())!;
  const month = validMonth((await searchParams).m);
  const { from, to } = monthRange(month);
  const [{ data }, { data: recs }, { data: sums }] = await Promise.all([
    sb.from("extra_entries").select("id, employee_id, kind, work_date, starts_at, ends_at, quantity, unit_value, reference, description, status, decision_note, employees(full_name, registration)").gte("work_date", from).lte("work_date", to).order("work_date", { ascending: false }),
    sb.from("time_records").select("employee_id, recorded_at").gte("recorded_at", `${from}T00:00:00-03:00`).lte("recorded_at", `${to}T23:59:59-03:00`).order("recorded_at"),
    sb.from("attendance_summaries").select("employee_id, work_date, overtime_min").gte("work_date", from).lte("work_date", to),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const hhmm = (d: string) => new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const punchesOf = (emp: string, day: string) => (recs ?? []).filter((r) => r.employee_id === emp && new Date(new Date(r.recorded_at).getTime() - 3 * 3600_000).toISOString().startsWith(day)).map((r) => hhmm(r.recorded_at));
  const pending = rows.filter((r) => r.status === "enviada" || r.status === "em_analise");

  const byEmp = new Map<string, { name: string; reg: string; entries: Row[] }>();
  for (const r of rows) { const g = byEmp.get(r.employee_id) ?? { name: r.employees?.full_name ?? "—", reg: r.employees?.registration ?? "", entries: [] }; g.entries.push(r); byEmp.set(r.employee_id, g); }
  const grand = totalsApproved(rows);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Extras e descargas</h1><p className="muted">Lançamentos dos funcionários conferidos com o ponto. Aprovados: {grand.carretas} carreta(s) · {brl(grand.valor)} · {fmtMin(grand.minutos)} de horas extras declaradas.</p></div>
        <form className="flex gap-2"><input type="month" name="m" defaultValue={month} className="input w-auto" aria-label="Mês" /><button className="btn">Ver</button>
          <a href={`/api/export?type=extras&f=xlsx&m=${month}`} className="btn bg-white text-navy ring-1 ring-slate-300 hover:bg-slate-50">XLSX</a><a href={`/api/export?type=extras&f=csv&m=${month}`} className="btn bg-white text-navy ring-1 ring-slate-300 hover:bg-slate-50">CSV</a></form>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Aguardando aprovação ({pending.length})</h2>
        {!pending.length && <div className="card muted">Nada pendente.</div>}
        {pending.map((r) => {
          const p = punchesOf(r.employee_id, r.work_date);
          const ot = sums?.find((s) => s.employee_id === r.employee_id && s.work_date === r.work_date)?.overtime_min;
          return (
            <article key={r.id} className="card grid gap-4 lg:grid-cols-[1fr_auto]">
              <div className="space-y-1 text-sm">
                <p className="font-medium">{r.employees?.full_name} <span className="font-normal text-slate-500">· {new Date(r.work_date + "T12:00").toLocaleDateString("pt-BR")}</span></p>
                <p>{r.kind === "carreta" ? <><b>{r.quantity} carreta(s)</b> · {brl(entryValue(r))}{r.reference && ` · ${r.reference}`}</> : <><b>Hora extra {fmtMin(declaredMinutes(r))}</b></>}{r.starts_at && ` · ${r.starts_at.slice(0, 5)}–${r.ends_at?.slice(0, 5) ?? ""}`}</p>
                <p className="text-slate-600 dark:text-slate-400">{r.description}</p>
                <p className={`text-xs ${p.length ? "text-slate-500" : "text-warn"}`}>Ponto do dia: {p.length ? p.join(" · ") : "nenhuma marcação"}{ot !== undefined && ` · extras calculadas pelo ponto: ${fmtMin(ot)}`}</p>
              </div>
              <form action={decideExtra} className="flex min-w-64 flex-col gap-2">
                <input type="hidden" name="id" value={r.id} />
                <input name="note" maxLength={300} placeholder="Observação (obrigatória para recusar)" className="input" aria-label="Observação" />
                <div className="flex gap-2"><button name="decision" value="aprovada" className="btn flex-1 bg-ok hover:bg-green-700">Aprovar</button><button name="decision" value="recusada" className="btn flex-1 bg-bad hover:bg-red-700">Recusar</button></div>
              </form>
            </article>
          );
        })}
      </section>

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-5 text-sm font-semibold">Resumo do mês por funcionário (aprovados)</h2>
        <table className="mt-3 w-full text-sm">
          <thead className="border-y border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800"><tr>{["Funcionário", "Matrícula", "Carretas", "Valor a pagar", "Horas extras declaradas", "Pendentes"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {!byEmp.size && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">Nenhum lançamento no mês.</td></tr>}
            {[...byEmp.values()].map((g) => { const t = totalsApproved(g.entries); return (
              <tr key={g.reg + g.name} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                <td className="px-4 py-2.5 font-medium">{g.name}</td><td className="px-4 py-2.5">{g.reg}</td><td className="px-4 py-2.5 tabular-nums">{t.carretas}</td><td className="px-4 py-2.5 tabular-nums">{brl(t.valor)}</td><td className="px-4 py-2.5 tabular-nums">{fmtMin(t.minutos)}</td><td className={`px-4 py-2.5 ${t.pendentes ? "text-warn" : ""}`}>{t.pendentes}</td>
              </tr>); })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
