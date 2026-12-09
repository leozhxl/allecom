import type { SupabaseClient } from "@supabase/supabase-js";
import { buildDays, OFFSET } from "./mirror";
import { localDate } from "./engine/schedule";

/**
 * Recalcula resumos diários e lança no banco de horas apenas a DIFERENÇA em relação ao já lançado
 * para cada dia (referência "dia:AAAA-MM-DD"). O livro nunca é reescrito; meses fechados são ignorados
 * aqui e também bloqueados por gatilho no banco.
 */
export async function recalcEmployee(sb: SupabaseClient, employeeId: string, from: string, to: string, actor: string | null) {
  const { emp, days } = await buildDays(sb, employeeId, from, to);
  const [bank, closings] = await Promise.all([
    sb.from("hour_bank_transactions").select("reference, minutes, kind").eq("employee_id", employeeId).like("reference", "dia:%"),
    sb.from("monthly_closings").select("period, version, status").eq("company_id", emp.company_id).order("version"),
  ]);
  const latest = new Map<string, string>();
  for (const c of closings.data ?? []) latest.set(c.period.slice(0, 7), c.status);
  const posted = new Map<string, number>();
  for (const t of bank.data ?? []) posted.set(t.reference!, (posted.get(t.reference!) ?? 0) + (t.kind === "credito" ? Math.abs(t.minutes) : -Math.abs(t.minutes)));

  const today = localDate(new Date(), OFFSET);
  const summaries = [], ledger = [];
  for (const d of days) {
    if (d.date > today || latest.get(d.date.slice(0, 7)) === "fechado") continue;
    if (!d.treated.length && d.expected === 0) continue;
    summaries.push({ employee_id: employeeId, work_date: d.date, expected_min: d.expected, worked_min: d.workedMinutes, break_min: d.breakMinutes, overtime_min: d.overtimeMinutes, late_min: d.lateMinutes, missing_min: d.missingMinutes, night_min: d.nightMinutes, incomplete: d.incomplete, computed_at: new Date().toISOString() });
    const ref = `dia:${d.date}`;
    const target = d.treated.length % 2 === 1 ? 0 : d.balanceMinutes; // dia com marcação faltando não gera saldo
    const delta = target - (posted.get(ref) ?? 0);
    if (delta !== 0) ledger.push({ employee_id: employeeId, work_date: d.date, minutes: Math.abs(delta), kind: delta > 0 ? "credito" : "debito", reference: ref, created_by: actor });
  }
  if (summaries.length) { const { error } = await sb.from("attendance_summaries").upsert(summaries); if (error) throw error; }
  if (ledger.length) { const { error } = await sb.from("hour_bank_transactions").insert(ledger); if (error) throw error; }
  return { days: summaries.length, ledger: ledger.length };
}
