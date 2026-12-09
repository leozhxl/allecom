import { requireUser } from "@/lib/supabase/server";
import { REPORT_COLS, summaryReport } from "@/lib/reports";
import { validMonth } from "@/lib/mirror";
import { fmtMin } from "@/lib/engine/journey";

export const dynamic = "force-dynamic";

export default async function Relatorios({ searchParams }: { searchParams: Promise<{ m?: string; d?: string }> }) {
  const sp = await searchParams;
  const { sb } = (await requireUser())!;
  const month = validMonth(sp.m);
  const [rows, { data: deps }] = await Promise.all([summaryReport(sb, month, sp.d || undefined), sb.from("departments").select("id, name").order("name")]);
  const qs = `m=${month}${sp.d ? `&d=${sp.d}` : ""}`;

  // Agregado por departamento
  const byDep = new Map<string, { trabalhado: number; extras: number; faltas: number; banco: number; n: number }>();
  for (const r of rows) { const g = byDep.get(r.departamento) ?? { trabalhado: 0, extras: 0, faltas: 0, banco: 0, n: 0 }; g.trabalhado += r.trabalhado; g.extras += r.extras; g.faltas += r.faltas; g.banco += r.banco; g.n++; byDep.set(r.departamento, g); }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Relatórios</h1><p className="muted">Frequência, horas, extras, atrasos, faltas, noturno, inconsistências e banco de horas. Baseado nos resumos recalculados.</p></div>
        <form className="flex gap-2">
          <input type="month" name="m" defaultValue={month} className="input w-auto" aria-label="Mês" />
          <select name="d" defaultValue={sp.d ?? ""} className="input w-auto" aria-label="Departamento"><option value="">Todos os departamentos</option>{deps?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          <button className="btn">Gerar</button>
        </form>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[...byDep].map(([dep, g]) => (
          <div key={dep} className="card"><p className="text-sm font-semibold">{dep} <span className="font-normal text-slate-500">· {g.n}</span></p>
            <dl className="mt-2 grid grid-cols-2 gap-1 text-xs tabular-nums"><dt className="text-slate-500">Trabalhado</dt><dd>{fmtMin(g.trabalhado)}</dd><dt className="text-slate-500">Extras</dt><dd className="text-warn">{fmtMin(g.extras)}</dd><dt className="text-slate-500">Faltas</dt><dd className="text-bad">{fmtMin(g.faltas)}</dd><dt className="text-slate-500">Banco</dt><dd>{fmtMin(g.banco)}</dd></dl></div>
        ))}
      </section>

      <section className="card space-y-3 p-0">
        <div className="flex items-center justify-between px-5 pt-5"><h2 className="text-sm font-semibold">Consolidado por funcionário</h2>
          <div className="flex gap-2"><a href={`/api/export?type=mensal&f=xlsx&${qs}`} className="btn">XLSX</a><a href={`/api/export?type=mensal&f=csv&${qs}`} className="btn bg-white text-navy ring-1 ring-slate-300 hover:bg-slate-50">CSV</a></div></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-y border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800"><tr>{REPORT_COLS.map(([, l]) => <th key={l} className="px-4 py-3 font-medium">{l}</th>)}</tr></thead>
            <tbody>
              {!rows.length && <tr><td colSpan={REPORT_COLS.length} className="px-4 py-8 text-center text-slate-500">Sem dados. Recalcule o período em Escalas e jornadas.</td></tr>}
              {rows.map((r) => (
                <tr key={r.employee_id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  {REPORT_COLS.map(([k, , isMin]) => <td key={k} className={`px-4 py-2.5 ${isMin ? "tabular-nums" : ""} ${k === "incompletos" && r.incompletos ? "text-bad" : ""} ${k === "banco" ? (r.banco < 0 ? "text-bad" : "text-ok") : ""}`}>{k === "nome" ? <a href={`/admin/espelho?e=${r.employee_id}&m=${month}`} className="font-medium hover:text-brand">{r.nome}</a> : isMin ? fmtMin(r[k] as number) : String(r[k])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
