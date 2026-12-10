import { requireUser } from "@/lib/supabase/server";
import { LiveFeed } from "@/components/live-feed";
import { TodayBoard } from "@/components/today-board";
import { FaceReview } from "@/components/face-review";
import { WeeklyChart } from "@/components/weekly-chart";
import { CheckCircle2, Circle } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const { sb, profile } = (await requireUser())!;
  const since = new Date(Date.now() - 7 * 86400_000);

  // Meia-noite de hoje no horário de São Paulo (UTC−3), independente do fuso do servidor
  const spMidnight = new Date(new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) + "T03:00:00Z");
  const today = spMidnight;
  const [emps, recs, pending, sums, team, todayRecs] = await Promise.all([
    sb.from("employees").select("id", { count: "exact", head: true }).eq("active", true),
    sb.from("time_records").select("employee_id, punch, recorded_at, employees(full_name)").gte("recorded_at", since.toISOString()).order("recorded_at"),
    sb.from("employee_requests").select("id", { count: "exact", head: true }).in("status", ["enviada", "em_analise"]),
    sb.from("attendance_summaries").select("work_date, worked_min, overtime_min, incomplete").gte("work_date", since.toISOString().slice(0, 10)),
    sb.from("employees").select("id, full_name, job_title").eq("active", true).order("full_name"),
    sb.from("time_records").select("employee_id, punch, recorded_at").gte("recorded_at", spMidnight.toISOString()).order("recorded_at"),
  ]);

  // Primeiros passos: status real de cada etapa da implantação
  const [sched, devs, terms, pendEnr] = await Promise.all([
    sb.from("work_schedules").select("id", { count: "exact", head: true }),
    sb.from("employee_devices").select("id", { count: "exact", head: true }).eq("status", "ativo"),
    sb.from("terminals").select("id", { count: "exact", head: true }).eq("active", true),
    sb.from("device_enrollments").select("id", { count: "exact", head: true }).eq("status", "pendente"),
  ]);
  const steps = [
    { done: (sched.count ?? 0) > 0, title: "Conferir a jornada de trabalho", text: "A jornada 44h (07:00–11:30 / 13:00–17:18) é aplicada a quem você cadastrar.", href: "/admin/escalas", cta: "Ver jornadas" },
    { done: (emps.count ?? 0) > 0, title: "Cadastrar os funcionários", text: "Só nome, CPF, e-mail (opcional) e cargo.", href: "/admin/funcionarios/novo", cta: "Cadastrar funcionário" },
    { done: (devs.count ?? 0) > 0, title: "Ativar o celular de cada funcionário", text: (pendEnr.count ?? 0) > 0 ? `${pendEnr.count} pedido(s) aguardando sua aprovação.` : "Mostre o QR de ativação para o funcionário ler com a câmera.", href: "/admin/dispositivos", cta: (pendEnr.count ?? 0) > 0 ? "Aprovar pedidos" : "Gerar QR de ativação" },
    { done: (terms.count ?? 0) > 0, title: "Instalar o terminal na entrada (opcional)", text: "Tablet ou TV com QR dinâmico e opção de matrícula + PIN para quem não tem celular.", href: "/admin/terminais", cta: "Cadastrar terminal" },
  ];
  const doneCount = steps.filter((s) => s.done).length;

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
      {(doneCount < steps.length || (pendEnr.count ?? 0) > 0) && (
        <section className="card">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-sm font-semibold">Primeiros passos · {doneCount} de {steps.length} concluídos</h2><a href="/ajuda#rh" className="text-xs text-brand hover:underline">Guia completo</a></div>
          <div className="mt-2 h-1 rounded-full bg-slate-100 dark:bg-slate-800"><div className="brand-line h-full rounded-full" style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>
          <ol className="mt-4 grid gap-3 md:grid-cols-2">
            {steps.map((s, i) => (
              <li key={s.title} className={`flex gap-3 rounded-md border p-4 ${s.done ? "border-slate-200 opacity-70 dark:border-slate-800" : "border-brand/40"}`}>
                {s.done ? <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-ok" /> : <Circle size={20} className="mt-0.5 shrink-0 text-slate-400" />}
                <div className="min-w-0"><p className="text-sm font-medium">{i + 1}. {s.title}</p><p className="muted mt-0.5 text-xs">{s.text}</p>{(!s.done || s.href === "/admin/dispositivos") && <a href={s.href} className="mt-2 inline-block text-xs font-medium text-brand hover:underline">{s.cta} →</a>}</div>
              </li>
            ))}
          </ol>
        </section>
      )}
      <TodayBoard employees={(team.data ?? []).map((e) => ({ id: e.id, name: e.full_name, job: e.job_title }))} initial={todayRecs.data ?? []} />
      {["superadmin", "rh"].includes(profile.role) && <FaceReview companyId={profile.company_id} />}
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
