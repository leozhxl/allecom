import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeDay, type DayResult } from "./engine/journey";
import { eachDay, expectedFor, groupJornadas, localDate, versionAt, type ScheduleRules } from "./engine/schedule";

export const OFFSET = -180; // America/Sao_Paulo
const WEEK = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const hhmm = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export type MirrorDay = DayResult & {
  date: string; weekday: string; expected: number; note?: string;
  original: { time: string; ignored: boolean; flag?: string | null }[];
  treated: { time: string; included: boolean }[];
  justifications: string[];
};

/** Calcula os dias de um período a partir das marcações tratadas. Fonte única para espelho, relatórios e recálculo. */
export async function buildDays(sb: SupabaseClient, employeeId: string, from: string, to: string) {
  const fromTs = new Date(`${from}T00:00:00-03:00`).toISOString();
  const toTs = new Date(new Date(`${to}T00:00:00-03:00`).getTime() + 30 * 3600_000).toISOString();
  const { data: emp } = await sb.from("employees").select("id, company_id, full_name, registration, job_title, schedule_id, unit_id, admission_date, departments(name), work_schedules(name)").eq("id", employeeId).single();
  if (!emp) throw new Error("Funcionário não encontrado.");

  const [recs, adjs, vers, hols, vacs, abss, reqs, cfg] = await Promise.all([
    sb.from("time_records").select("id, recorded_at, location_flag").eq("employee_id", employeeId).gte("recorded_at", fromTs).lt("recorded_at", toTs).order("recorded_at"),
    sb.from("attendance_adjustments").select("original_record_id, action, adjusted_at, reason, created_at").eq("employee_id", employeeId),
    emp.schedule_id ? sb.from("schedule_versions").select("valid_from, rules").eq("schedule_id", emp.schedule_id) : Promise.resolve({ data: [] }),
    sb.from("holidays").select("day, name, unit_id").gte("day", from).lte("day", to),
    sb.from("vacations").select("starts_on, ends_on").eq("employee_id", employeeId).lte("starts_on", to).gte("ends_on", from),
    sb.from("absences").select("starts_on, ends_on, kind").eq("employee_id", employeeId).lte("starts_on", to).gte("ends_on", from),
    sb.from("employee_requests").select("kind, reason, status, payload, created_at").eq("employee_id", employeeId).eq("status", "aprovada").gte("created_at", fromTs),
    sb.from("company_settings").select("tolerance_minutes, daily_tolerance_minutes").eq("company_id", emp.company_id).maybeSingle(),
  ]);
  const tol = { per: cfg.data?.tolerance_minutes ?? 5, daily: cfg.data?.daily_tolerance_minutes ?? 10 };

  const ignored = new Set((adjs.data ?? []).filter((a) => a.action === "desconsiderar").map((a) => a.original_record_id));
  const included = (adjs.data ?? []).filter((a) => a.action === "incluir" && a.adjusted_at && a.adjusted_at >= fromTs && a.adjusted_at < toTs);
  const originals = (recs.data ?? []).map((r) => ({ at: new Date(r.recorded_at), id: r.id, flag: r.location_flag }));
  const treatedTimes = [...originals.filter((o) => !ignored.has(o.id)).map((o) => o.at), ...included.map((a) => new Date(a.adjusted_at!))];
  const includedSet = new Set(included.map((a) => new Date(a.adjusted_at!).getTime()));
  const groups = groupJornadas(treatedTimes, OFFSET);
  const origGroups = groupJornadas(originals.map((o) => o.at), OFFSET);
  const today = localDate(new Date(), OFFSET);

  const days: MirrorDay[] = [];
  for (const date of eachDay(from, to)) {
    const v = versionAt((vers.data ?? []) as { valid_from: string; rules: ScheduleRules }[], date);
    const holiday = (hols.data ?? []).find((h) => h.day === date && (!h.unit_id || h.unit_id === emp.unit_id))?.name;
    const leave = (vacs.data ?? []).some((x) => x.starts_on <= date && x.ends_on >= date) ? "Férias" : (abss.data ?? []).find((x) => x.starts_on <= date && x.ends_on >= date)?.kind;
    const exp = v ? expectedFor(v.rules, date, OFFSET, { holiday, leave }) : { expectedMinutes: 0, dayOff: true, reason: "Sem jornada" } as const;
    const tt = groups.get(date) ?? [];
    const future = date > today;
    const r = computeDay(future ? [] : tt.map((at) => ({ at })), { expectedMinutes: future ? 0 : exp.expectedMinutes, scheduledStart: "start" in exp ? exp.start : undefined, perPunchTolerance: tol.per, dailyTolerance: tol.daily, utcOffsetMinutes: OFFSET });
    const origTimes = new Set((origGroups.get(date) ?? []).map((d) => d.getTime()));
    days.push({
      ...r, date, weekday: WEEK[new Date(date + "T12:00:00Z").getUTCDay()]!, expected: exp.expectedMinutes,
      note: exp.dayOff ? exp.reason : undefined,
      original: originals.filter((o) => origTimes.has(o.at.getTime())).map((o) => ({ time: hhmm(o.at), ignored: ignored.has(o.id), flag: o.flag })),
      treated: tt.map((t) => ({ time: hhmm(t), included: includedSet.has(t.getTime()) })),
      justifications: (reqs.data ?? []).filter((q) => (q.payload as { at?: string })?.at?.startsWith(date) || q.created_at.startsWith(date)).map((q) => `${q.kind.replaceAll("_", " ")}: ${q.reason}`),
      incomplete: r.incomplete || (!future && !tt.length && exp.expectedMinutes > 0 && date < today),
    });
  }
  const adjustments = (adjs.data ?? []).filter((a) => a.created_at >= fromTs).map((a) => ({ action: a.action, at: a.adjusted_at, reason: a.reason, created_at: a.created_at }));
  return { emp, days, adjustments };
}

export function totals(days: MirrorDay[]) {
  const s = (k: keyof DayResult | "expected") => days.reduce((a, d) => a + (d[k] as number), 0);
  return { expected: s("expected"), worked: s("workedMinutes"), overtime: s("overtimeMinutes"), missing: s("missingMinutes"), late: s("lateMinutes"), night: s("nightMinutes"), balance: s("balanceMinutes"), incomplete: days.filter((d) => d.incomplete).length };
}

export const monthRange = (m: string) => ({ from: `${m}-01`, to: new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10) });
export const validMonth = (m?: string) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(m ?? "") ? m! : new Date().toISOString().slice(0, 7));
export const mirrorHash = (days: MirrorDay[]) => createHash("sha256").update(JSON.stringify(days.map((d) => [d.date, d.treated, d.workedMinutes, d.balanceMinutes]))).digest("hex");

/** Status atual do mês = última versão do fechamento. */
export async function closingStatus(sb: SupabaseClient, period: string) {
  const { data } = await sb.from("monthly_closings").select("version, status, justification, decided_at, snapshot, users:decided_by(full_name)").eq("period", period).order("version", { ascending: false });
  return { current: data?.[0] ?? null, history: data ?? [] };
}
