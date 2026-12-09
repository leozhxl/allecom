import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { addHoliday, assignSchedule, recalc, removeHoliday } from "@/lib/planning";
import { fmtMin } from "@/lib/engine/journey";
import { ActionForm } from "@/components/action-form";
import { ScheduleEditor } from "@/components/schedule-editor";

export const dynamic = "force-dynamic";

export default async function Escalas() {
  const { sb, profile } = (await requireUser())!;
  const isAdmin = ["superadmin", "rh"].includes(profile.role);
  const year = new Date().getFullYear();
  const [s, h, d, e, u] = await Promise.all([
    sb.from("work_schedules").select("id, name, kind, weekly_minutes, employees(count)").order("name"),
    sb.from("holidays").select("id, day, name, units(name)").gte("day", `${year}-01-01`).order("day"),
    sb.from("departments").select("id, name").order("name"),
    sb.from("employees").select("id, full_name").eq("active", true).order("full_name"),
    sb.from("units").select("id, name").order("name"),
  ]);
  const monthStart = new Date().toISOString().slice(0, 8) + "01";

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between"><div><h1 className="text-2xl font-semibold tracking-tight">Escalas e jornadas</h1><p className="muted">Modelos versionados: alterações valem a partir da vigência e preservam o passado.</p></div><Link href="/admin/calendario" className="text-sm text-brand">Ver calendário →</Link></header>

      <section className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800"><tr>{["Jornada", "Tipo", "Média semanal", "Funcionários"].map((x) => <th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead>
          <tbody>
            {!s.data?.length && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">Nenhuma jornada cadastrada.</td></tr>}
            {s.data?.map((x) => <tr key={x.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800"><td className="px-4 py-3"><Link href={`/admin/escalas/${x.id}`} className="font-medium hover:text-brand">{x.name}</Link></td><td className="px-4 py-3">{x.kind}</td><td className="px-4 py-3 tabular-nums">{fmtMin(x.weekly_minutes)}</td><td className="px-4 py-3 tabular-nums">{(x.employees as unknown as { count: number }[])[0]?.count ?? 0}</td></tr>)}
          </tbody>
        </table>
      </section>

      {isAdmin && (
        <>
          <section className="space-y-3"><h2 className="text-sm font-semibold">Nova jornada</h2><ScheduleEditor /></section>
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="card space-y-3">
              <h2 className="text-sm font-semibold">Atribuir jornada</h2>
              <ActionForm action={assignSchedule} submit="Atribuir">
                <select name="schedule_id" required className="input" aria-label="Jornada"><option value="">Jornada…</option>{s.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <select name="department_id" className="input" aria-label="Departamento"><option value="">Por departamento…</option>{d.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <select name="employee_id" className="input" aria-label="Funcionário"><option value="">…ou funcionário individual</option>{e.data?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</select>
              </ActionForm>
            </section>
            <section className="card space-y-3">
              <h2 className="text-sm font-semibold">Feriados de {year}</h2>
              <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
                {h.data?.length ? h.data.map((x) => (
                  <li key={x.id} className="flex items-center justify-between py-1.5"><span><span className="tabular-nums text-slate-500">{new Date(x.day + "T12:00").toLocaleDateString("pt-BR")}</span> {x.name}{(x.units as unknown as { name: string } | null) && <span className="text-xs text-slate-500"> · {(x.units as unknown as { name: string }).name}</span>}</span>
                    <form action={removeHoliday}><input type="hidden" name="id" value={x.id} /><button className="text-xs text-bad" aria-label={`Remover ${x.name}`}>remover</button></form></li>
                )) : <li className="muted py-2">Nenhum feriado.</li>}
              </ul>
              <ActionForm action={addHoliday} submit="Adicionar feriado">
                <div className="grid grid-cols-2 gap-2"><input type="date" name="day" required className="input" aria-label="Data" /><input name="name" required placeholder="Nome" className="input" aria-label="Nome" /></div>
                <select name="unit_id" className="input" aria-label="Unidade"><option value="">Todas as unidades</option>{u.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              </ActionForm>
            </section>
            <section className="card space-y-3">
              <h2 className="text-sm font-semibold">Recalcular jornadas e banco de horas</h2>
              <p className="muted text-xs">Gera os resumos diários e lança só as diferenças no banco de horas. Meses fechados não são alterados.</p>
              <ActionForm action={recalc} submit="Recalcular">
                <div className="grid grid-cols-2 gap-2"><input type="date" name="from" required defaultValue={monthStart} className="input" aria-label="De" /><input type="date" name="to" required defaultValue={new Date().toISOString().slice(0, 10)} className="input" aria-label="Até" /></div>
                <select name="employee_id" className="input" aria-label="Funcionário"><option value="">Todos os ativos</option>{e.data?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</select>
              </ActionForm>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
