import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseService } from "@/lib/supabase/server";
import { deliver } from "@/lib/notify";
import { recalcEmployee } from "@/lib/recalc";
import { expectedFor, groupJornadas, localDate, versionAt, type ScheduleRules } from "@/lib/engine/schedule";
import { entryReminderDue, exitReminderDue, vacationSoon } from "@/lib/engine/reminders";
import { fmtMin } from "@/lib/engine/journey";

const OFFSET = -180;

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace("Bearer ", "") ?? "";
  return !!secret && got.length === secret.length && timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

/** Agendado: ?job=reminders (a cada 15 min) e ?job=daily (06:00). Ver vercel.json. */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  const job = req.nextUrl.searchParams.get("job");
  const svc = supabaseService();
  const now = new Date();
  const today = localDate(now, OFFSET);
  const { data: emps } = await svc.from("employees").select("id, user_id, full_name, manager_id, schedule_id, company_id").eq("active", true);
  const list = emps ?? [];
  const msgs: Parameters<typeof deliver>[1] = [];

  if (job === "reminders") {
    const [{ data: recs }, { data: vers }] = await Promise.all([
      svc.from("time_records").select("employee_id, recorded_at").gte("recorded_at", new Date(now.getTime() - 30 * 3600_000).toISOString()),
      svc.from("schedule_versions").select("schedule_id, valid_from, rules"),
    ]);
    for (const e of list) {
      if (!e.user_id || !e.schedule_id) continue;
      const v = versionAt((vers ?? []).filter((x) => x.schedule_id === e.schedule_id) as { valid_from: string; rules: ScheduleRules }[], today);
      if (!v) continue;
      const exp = expectedFor(v.rules, today, OFFSET);
      const times = (recs ?? []).filter((r) => r.employee_id === e.id).map((r) => new Date(r.recorded_at));
      const cur = [...groupJornadas(times, OFFSET).entries()].find(([d]) => d === today)?.[1] ?? [];
      if (entryReminderDue(exp.start, now, cur.length)) msgs.push({ user_id: e.user_id, kind: "lembrete", title: "Lembrete de marcação", body: "Sua jornada estava prevista para começar. Se já iniciou, registre o ponto.", dedupe_key: `entrada:${today}` });
      if (exitReminderDue(exp.end, now, cur.length)) msgs.push({ user_id: e.user_id, kind: "lembrete", title: "Jornada ainda aberta", body: "O horário previsto de saída já passou. Se encerrou, registre a saída.", dedupe_key: `saida:${today}` });
    }
  } else if (job === "daily") {
    await svc.rpc("purge_qr_challenges"); // desafios QR expirados que não comprovam marcação
    const yesterday = new Date(Date.parse(today) - 86400_000).toISOString().slice(0, 10);
    for (const e of list) await recalcEmployee(svc, e.id, yesterday, yesterday, null).catch(() => null); // mês fechado é ignorado
    const monthStart = `${today.slice(0, 7)}-01`;
    const [{ data: inc }, { data: vac }, { data: sums }, { data: admins }, { data: closings }] = await Promise.all([
      svc.from("attendance_summaries").select("employee_id").eq("work_date", yesterday).eq("incomplete", true),
      svc.from("vacations").select("employee_id, starts_on").gte("starts_on", today),
      svc.from("attendance_summaries").select("employee_id, overtime_min, worked_min, work_date").gte("work_date", monthStart),
      svc.from("users").select("id, company_id").in("role", ["rh", "superadmin"]),
      svc.from("monthly_closings").select("company_id, period, version, status").order("version"),
    ]);
    const byId = new Map(list.map((e) => [e.id, e]));
    for (const r of inc ?? []) { const e = byId.get(r.employee_id); if (e?.user_id) msgs.push({ user_id: e.user_id, kind: "incompleto", title: "Registro incompleto", body: `Sua jornada de ${new Date(yesterday + "T12:00").toLocaleDateString("pt-BR")} está incompleta. Solicite a inclusão da marcação esquecida.`, dedupe_key: `inc:${yesterday}` }); }
    for (const v of vac ?? []) { const e = byId.get(v.employee_id); if (e?.user_id && vacationSoon(v.starts_on, today)) msgs.push({ user_id: e.user_id, kind: "ferias", title: "Férias próximas", body: `Suas férias começam em ${new Date(v.starts_on + "T12:00").toLocaleDateString("pt-BR")}.`, dedupe_key: `ferias:${v.starts_on}` }); }

    // Resumo diário + alerta de horas extras para gestores (equipe direta)
    const managers = new Map<string, typeof list>();
    for (const e of list) if (e.manager_id) managers.set(e.manager_id, [...(managers.get(e.manager_id) ?? []), e]);
    for (const [mgrId, team] of managers) {
      const mgr = byId.get(mgrId);
      if (!mgr?.user_id) continue;
      const ids = new Set(team.map((t) => t.id));
      const y = (sums ?? []).filter((s) => ids.has(s.employee_id) && s.work_date === yesterday);
      const incTeam = (inc ?? []).filter((r) => ids.has(r.employee_id)).length;
      msgs.push({ user_id: mgr.user_id, kind: "resumo", title: "Resumo diário da equipe", body: `Ontem: ${y.length} jornada(s), ${fmtMin(y.reduce((a, s) => a + s.worked_min, 0))} trabalhadas, ${fmtMin(y.reduce((a, s) => a + s.overtime_min, 0))} de extras, ${incTeam} registro(s) incompleto(s).`, dedupe_key: `resumo:${today}` });
      for (const t of team) {
        const ot = (sums ?? []).filter((s) => s.employee_id === t.id).reduce((a, s) => a + s.overtime_min, 0);
        if (ot >= 600) msgs.push({ user_id: mgr.user_id, kind: "extras", title: "Alerta de horas extras", body: `${t.full_name} acumula ${fmtMin(ot)} de extras no mês.`, dedupe_key: `extras:${t.id}:${today.slice(0, 7)}:${Math.floor(ot / 600)}` });
      }
    }

    // Pendência de fechamento: até o dia 5, mês anterior ainda não fechado
    if (+today.slice(8) <= 5) {
      const prev = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 10);
      for (const a of admins ?? []) {
        const st = (closings ?? []).filter((c) => c.company_id === a.company_id && c.period === prev).at(-1)?.status;
        if (st !== "fechado") msgs.push({ user_id: a.id, kind: "fechamento", title: "Fechamento mensal pendente", body: `O mês ${prev.slice(5, 7)}/${prev.slice(0, 4)} ainda não foi fechado.`, dedupe_key: `fech:${prev}` });
      }
    }
  } else return NextResponse.json({ error: "job inválido" }, { status: 400 });

  return NextResponse.json({ job, sent: await deliver(svc, msgs) });
}
