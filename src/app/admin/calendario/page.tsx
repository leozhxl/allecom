import { requireUser } from "@/lib/supabase/server";
import { eachDay, expectedFor, versionAt, type ScheduleRules } from "@/lib/engine/schedule";
import { fmtMin } from "@/lib/engine/journey";

export const dynamic = "force-dynamic";

export default async function Calendario({ searchParams }: { searchParams: Promise<{ e?: string; m?: string }> }) {
  const sp = await searchParams;
  const { sb } = (await requireUser())!;
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : new Date().toISOString().slice(0, 7);
  const from = `${month}-01`;
  const to = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).toISOString().slice(0, 10);
  const { data: emps } = await sb.from("employees").select("id, full_name, schedule_id, unit_id").eq("active", true).order("full_name");
  const emp = emps?.find((x) => x.id === sp.e) ?? emps?.[0];

  const [vers, hols, vacs, abss, sums] = emp ? await Promise.all([
    emp.schedule_id ? sb.from("schedule_versions").select("valid_from, rules").eq("schedule_id", emp.schedule_id) : Promise.resolve({ data: [] }),
    sb.from("holidays").select("day, name, unit_id").gte("day", from).lte("day", to),
    sb.from("vacations").select("starts_on, ends_on").eq("employee_id", emp.id).lte("starts_on", to).gte("ends_on", from),
    sb.from("absences").select("starts_on, ends_on, kind").eq("employee_id", emp.id).lte("starts_on", to).gte("ends_on", from),
    sb.from("attendance_summaries").select("work_date, worked_min, incomplete, overtime_min, missing_min").eq("employee_id", emp.id).gte("work_date", from).lte("work_date", to),
  ]) : [];

  const days = eachDay(from, to).map((day) => {
    const v = versionAt((vers?.data ?? []) as { valid_from: string; rules: ScheduleRules }[], day);
    const holiday = hols?.data?.find((h) => h.day === day && (!h.unit_id || h.unit_id === emp?.unit_id))?.name;
    const leave = vacs?.data?.some((x) => x.starts_on <= day && x.ends_on >= day) ? "Férias" : abss?.data?.find((x) => x.starts_on <= day && x.ends_on >= day)?.kind;
    const exp = v ? expectedFor(v.rules, day, -180, { holiday, leave }) : null;
    const local = (d?: Date) => d?.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
    return { day, exp, label: exp ? (exp.dayOff ? exp.reason : `${local(exp.start)}–${local(exp.end)}`) : "Sem jornada", sum: sums?.data?.find((s) => s.work_date === day), leave: !!leave || !!holiday };
  });
  const lead = new Date(from + "T12:00:00Z").getUTCDay();
  const prev = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 1)).toISOString().slice(0, 7);
  const q = (m: string) => `?${new URLSearchParams({ m, ...(emp ? { e: emp.id } : {}) })}`;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Calendário</h1><p className="muted">{new Date(from + "T12:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</p></div>
        <form className="flex gap-2">
          <select name="e" defaultValue={emp?.id} className="input w-auto" aria-label="Funcionário">{emps?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</select>
          <input type="month" name="m" defaultValue={month} className="input w-auto" aria-label="Mês" />
          <button className="btn">Ver</button>
        </form>
      </header>
      {!emp ? <p className="muted">Nenhum funcionário ativo.</p> : (
        <>
          <div className="flex justify-between text-sm"><a href={q(prev)} className="hover:text-brand">← Mês anterior</a><a href={q(next)} className="hover:text-brand">Próximo mês →</a></div>
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 text-sm dark:border-slate-800 dark:bg-slate-800">
            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => <div key={d} className="bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-500 dark:bg-slate-900">{d}</div>)}
            {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} className="bg-white dark:bg-slate-950" />)}
            {days.map((d) => (
              <div key={d.day} className={`min-h-24 p-2 ${d.leave ? "bg-amber-50 dark:bg-amber-950/20" : d.exp?.dayOff ? "bg-slate-50 dark:bg-slate-900" : "bg-white dark:bg-slate-950"}`}>
                <p className="text-xs font-semibold">{+d.day.slice(8)}</p>
                <p className={`mt-1 text-xs ${d.exp?.dayOff ? "text-slate-500" : ""}`}>{d.label}</p>
                {d.sum && <p className={`mt-1 text-xs tabular-nums ${d.sum.incomplete ? "text-bad" : d.sum.overtime_min ? "text-warn" : d.sum.missing_min ? "text-bad" : "text-ok"}`}>{d.sum.incomplete ? "incompleto" : `${fmtMin(d.sum.worked_min)} trab.`}</p>}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
