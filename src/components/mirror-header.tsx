import { fmtMin } from "@/lib/engine/journey";
import type { totals } from "@/lib/mirror";

type Emp = { full_name: string; registration: string; job_title: string | null; departments: unknown; work_schedules: unknown };
const rel = (x: unknown) => (x as { name: string } | null)?.name ?? "—";

export function MirrorHeader({ emp, month, t }: { emp: Emp; month: string; t: ReturnType<typeof totals> }) {
  const period = new Date(`${month}-01T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return (
    <>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
        {[["Funcionário", emp.full_name], ["Matrícula", emp.registration], ["Cargo", emp.job_title ?? "—"], ["Departamento", rel(emp.departments)], ["Jornada", rel(emp.work_schedules)], ["Período", period]].map(([k, v]) => <div key={k}><p className="text-xs text-slate-500">{k}</p><p className="font-medium">{v}</p></div>)}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {[["Previsto", t.expected], ["Trabalhado", t.worked], ["Extras", t.overtime], ["Faltas", t.missing], ["Noturno", t.night], ["Saldo", t.balance]].map(([k, v]) => (
          <div key={k} className="rounded-md border border-slate-200 p-2 dark:border-slate-800"><p className="text-xs text-slate-500">{k}</p><p className={`font-semibold tabular-nums ${k === "Saldo" ? ((v as number) < 0 ? "text-bad" : "text-ok") : ""}`}>{fmtMin(v as number)}</p></div>
        ))}
      </div>
      {t.incomplete > 0 && <p className="text-sm text-bad">{t.incomplete} dia(s) com registro incompleto.</p>}
    </>
  );
}
