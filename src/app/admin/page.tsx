import { requireUser } from "@/lib/supabase/server";
import { LiveFeed } from "@/components/live-feed";
import { WeeklyChart } from "@/components/weekly-chart";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const { sb } = (await requireUser())!;
  const since = new Date(Date.now() - 7 * 86400_000);
  const today = new Date(); today.setHours(0, 0, 0, 0);

  const [emps, recs, pending, sums] = await Promise.all([
    sb.from("employees").select("id", { count: "exact", head: true }).eq("active", true),
    sb.from("time_records").select("employee_id, punch, recorded_at, employees(full_name)").gte("recorded_at", since.toISOString()).order("recorded_at"),
    sb.from("employee_requests").select("id", { count: "exact", head: true }).in("status", ["enviada", "em_analise"]),
    sb.from("attendance_summaries").select("work_date, worked_min, overtime_min, incomplete").gte("work_date", since.toISOString().slice(0, 10)),
  ]);

  // Situação atual: último registro de hoje por funcionário
  const last = new Map<string, string>(); const countToday = new Map<string, number>();
  for (const r of recs.data ?? []) if (new Date(r.recorded_at) >= today) { last.set(r.employee_id, r.punch); countToday.set(r.employee_id, (countToday.get(r.employee_id) ?? 0) + 1); }
  let working = 0, onBreak = 0, done = 0;
  for (const [id, p] of last) { const odd = (countToday.get(id)! % 2) === 1; if (odd) working++; else if (p === "saida") done++; else onBreak++; }

  const byDay = new Map<string, { dia: string; horas: number; extras: number }>();
  for (const s of sums.data ?? []) {
    const d = byDay.get(s.work_date) ?? { dia: new Date(s.work_date + "T12:00").toLocaleDateString("pt-BR", { weekday: "short" }), horas: 0, extras: 0 };
    d.horas += s.worked_min / 60; d.extras += s.overtime_min / 60; byDay.set(s.work_date, d);
  }
  const incomplete = (sums.data ?? []).filter((s) => s.incomplete).length;

  const kpis = [
    { label: "Funcionários ativos", value: emps.count ?? 0 },
    { label: "Trabalhando agora", value: working, tone: "text-ok" },
    { label: "Em intervalo", value: onBreak, tone: "text-warn" },
    { label: "Jornada encerrada", value: done },
    { label: "Solicitações pendentes", value: pending.count ?? 0, tone: "text-brand" },
    { label: "Registros incompletos (7d)", value: incomplete, tone: incomplete ? "text-bad" : "" },
  ];

  const feed = (recs.data ?? []).slice(-15).reverse().map((r) => ({ name: (r.employees as unknown as { full_name: string } | null)?.full_name ?? "—", punch: r.punch, at: r.recorded_at }));

  return (
    <div className="space-y-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1><p className="muted">Situação operacional de hoje</p></header>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {kpis.map((k) => <div key={k.label} className="card"><p className="muted text-xs">{k.label}</p><p className={`mt-1 text-3xl font-semibold tabular-nums ${k.tone ?? ""}`}>{k.value}</p></div>)}
      </section>
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2"><h2 className="mb-4 text-sm font-semibold">Horas trabalhadas × extras (7 dias)</h2>{byDay.size ? <WeeklyChart data={[...byDay.values()]} /> : <p className="muted">Sem resumos calculados no período.</p>}</div>
        <div className="card"><h2 className="mb-4 text-sm font-semibold">Atividade em tempo real</h2><LiveFeed initial={feed} /></div>
      </section>
    </div>
  );
}
