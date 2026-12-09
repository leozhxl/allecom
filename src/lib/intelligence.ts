"use server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "./supabase/server";
import { buildInsights, detectIntent, norm, shortRests, type Summary } from "./engine/insights";
import { groupJornadas } from "./engine/schedule";
import { fmtMin } from "./engine/journey";
import { monthRange } from "./mirror";
import { summaryReport } from "./reports";

const OFFSET = -180;
const today = () => new Date(Date.now() + OFFSET * 60_000).toISOString().slice(0, 10);

async function summaries(sb: SupabaseClient, from: string, to: string): Promise<Summary[]> {
  const { data } = await sb.from("attendance_summaries").select("employee_id, work_date, worked_min, break_min, overtime_min, late_min, missing_min, incomplete, employees(departments(name))").gte("work_date", from).lte("work_date", to);
  return (data ?? []).map((r) => ({ ...r, department: (r.employees as unknown as { departments: { name: string } | null } | null)?.departments?.name ?? "Sem departamento" }));
}

async function workingNow(sb: SupabaseClient) {
  const { data } = await sb.from("time_records").select("employee_id, recorded_at, punch, employees(full_name)").gte("recorded_at", new Date(Date.now() - 30 * 3600_000).toISOString()).order("recorded_at");
  const by = new Map<string, { name: string; times: Date[]; lastPunch: string }>();
  for (const r of data ?? []) { const e = by.get(r.employee_id) ?? { name: (r.employees as unknown as { full_name: string } | null)?.full_name ?? "—", times: [], lastPunch: "" }; e.times.push(new Date(r.recorded_at)); e.lastPunch = r.punch; by.set(r.employee_id, e); }
  const working: string[] = [], onBreak: string[] = [];
  for (const { name, times, lastPunch } of by.values()) {
    const last = [...groupJornadas(times, OFFSET).values()].at(-1);
    if (!last || Date.now() - last.at(-1)!.getTime() > 6 * 3600_000) continue;
    if (last.length % 2 === 1) working.push(name); else if (lastPunch !== "saida") onBreak.push(name);
  }
  return { working, onBreak };
}

/** Alertas + resumos diário/semanal. Usa o cliente do usuário: o RLS limita à equipe que ele pode ver. */
export async function loadIntelligence(month: string) {
  const ctx = await requireUser();
  if (!ctx || ctx.profile.role === "funcionario") throw new Error("Sem permissão.");
  const { sb } = ctx;
  const { from, to } = monthRange(month);
  const prevMonth = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const t = today();
  const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();

  const [current, previous, pend, loc, recs] = await Promise.all([
    summaries(sb, from, to), summaries(sb, monthRange(prevMonth).from, monthRange(prevMonth).to),
    sb.from("employee_requests").select("id", { count: "exact", head: true }).in("status", ["enviada", "em_analise"]),
    sb.from("time_records").select("id", { count: "exact", head: true }).eq("location_flag", "fora_da_area").gte("recorded_at", `${from}T00:00:00-03:00`).lte("recorded_at", `${to}T23:59:59-03:00`),
    sb.from("time_records").select("employee_id, recorded_at").gte("recorded_at", since30).order("recorded_at"),
  ]);
  const byEmp = new Map<string, Date[]>();
  for (const r of recs.data ?? []) byEmp.set(r.employee_id, [...(byEmp.get(r.employee_id) ?? []), new Date(r.recorded_at)]);
  const shortRestCount = [...byEmp.values()].reduce((a, ts) => a + shortRests([...groupJornadas(ts, OFFSET).values()]).length, 0);
  const daysToClose = Math.max(0, Math.round((Date.parse(to) - Date.parse(t)) / 86400_000));

  const insights = buildInsights({ current: current.filter((s) => s.work_date <= t), previous, pendingRequests: pend.count ?? 0, locationFlags: loc.count ?? 0, shortRestCount, daysToClose, month });
  const yesterday = new Date(Date.parse(t) - 86400_000).toISOString().slice(0, 10);
  const week = new Date(Date.parse(t) - 7 * 86400_000).toISOString().slice(0, 10);
  const agg = (rows: Summary[]) => ({ jornadas: rows.length, trabalhado: rows.reduce((a, r) => a + r.worked_min, 0), extras: rows.reduce((a, r) => a + r.overtime_min, 0), atrasos: rows.filter((r) => r.late_min > 0).length, incompletos: rows.filter((r) => r.incomplete).length });
  const all = [...previous, ...current];
  return { insights, daily: agg(all.filter((r) => r.work_date === yesterday)), weekly: agg(all.filter((r) => r.work_date >= week && r.work_date < t)), month: agg(current) };
}

/** Assistente interno: responde só com consultas autorizadas (RLS); não altera dados. */
export async function ask(question: string): Promise<{ answer: string; items?: string[] }> {
  const q = z.string().trim().min(3).max(300).safeParse(question);
  if (!q.success) return { answer: "Escreva uma pergunta com até 300 caracteres." };
  const ctx = await requireUser();
  if (!ctx || ctx.profile.role === "funcionario") return { answer: "O assistente está disponível para gestores e RH." };
  const { sb } = ctx;
  const month = today().slice(0, 7);
  const intent = detectIntent(q.data);
  const { data: deps } = await sb.from("departments").select("id, name");
  const dep = deps?.find((d) => norm(q.data).includes(norm(d.name)));
  const scope = dep ? ` no departamento ${dep.name}` : "";

  if (intent === "trabalhando") {
    const { working, onBreak } = await workingNow(sb);
    return { answer: `${working.length} funcionário(s) trabalhando agora e ${onBreak.length} em intervalo.`, items: working.slice(0, 20) };
  }
  if (intent === "revisao") {
    const { from, to } = monthRange(month);
    const [{ data: inc }, { count }] = await Promise.all([
      sb.from("attendance_summaries").select("work_date, employees(full_name)").eq("incomplete", true).gte("work_date", from).lte("work_date", to).order("work_date").limit(20),
      sb.from("employee_requests").select("id", { count: "exact", head: true }).in("status", ["enviada", "em_analise"]),
    ]);
    return { answer: `${inc?.length ?? 0} registro(s) incompleto(s) neste mês e ${count ?? 0} solicitação(ões) aguardando decisão.`, items: (inc ?? []).map((x) => `${new Date(x.work_date + "T12:00").toLocaleDateString("pt-BR")} · ${(x.employees as unknown as { full_name: string } | null)?.full_name}`) };
  }
  if (intent === "ajuda") return { answer: "Posso responder sobre: funcionários trabalhando agora, horas extras do mês, registros que precisam de revisão, banco de horas, atrasos e faltas — inclusive por departamento (cite o nome)." };

  const rows = await summaryReport(sb, month, dep?.id);
  const total = (k: "extras" | "atrasos" | "faltas" | "banco") => rows.reduce((a, r) => a + r[k], 0);
  const top = (k: "extras" | "atrasos" | "faltas" | "banco") => [...rows].sort((a, b) => Math.abs(b[k]) - Math.abs(a[k])).filter((r) => r[k] !== 0).slice(0, 5).map((r) => `${r.nome}: ${fmtMin(r[k])}`);
  const map = { extras: ["Total de horas extras deste mês", "extras"], banco: ["Saldo do banco de horas", "banco"], atrasos: ["Total de atrasos deste mês", "atrasos"], faltas: ["Total de horas faltantes deste mês", "faltas"] } as const;
  const [label, k] = map[intent];
  return { answer: `${label}${scope}: ${fmtMin(total(k))} (${rows.length} funcionário(s)). Fonte: resumos recalculados.`, items: top(k) };
}
