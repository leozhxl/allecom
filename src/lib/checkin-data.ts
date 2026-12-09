import "server-only";
import type { DeviceCtx } from "./device-session";
import { expectedFor, groupJornadas, localDate, versionAt, type ScheduleRules } from "./engine/schedule";
import { bankBalance } from "./engine/journey";

const OFFSET = -180;
export type CheckinRecord = { id: string; nsr: number; recorded_at: string; punch: string; location_flag: string | null; inconsistencies: string[]; terminal_id: string | null; time_receipts: { hash: string } | null };

/** Dados da tela do aparelho, sempre filtrados pelo funcionário da sessão validada. */
export async function loadCheckin(ctx: DeviceCtx) {
  const { svc, employee } = ctx;
  const now = new Date();
  const [{ data: records }, { data: tx }, { data: receipts }, { data: devices }, { count: passkeys }] = await Promise.all([
    svc.from("time_records").select("id, nsr, recorded_at, punch, location_flag, inconsistencies, terminal_id, time_receipts(hash)").eq("employee_id", employee.id).gte("recorded_at", new Date(now.getTime() - 30 * 3600_000).toISOString()).order("recorded_at"),
    svc.from("hour_bank_transactions").select("minutes, kind").eq("employee_id", employee.id),
    svc.from("time_records").select("id, nsr, recorded_at, punch, time_receipts(hash)").eq("employee_id", employee.id).order("recorded_at", { ascending: false }).limit(10),
    svc.from("employee_devices").select("id, label, activated_at, last_seen_at, status").eq("employee_id", employee.id).order("activated_at", { ascending: false }).limit(5),
    svc.from("passkey_credentials").select("id", { count: "exact", head: true }).eq("device_id", ctx.device.id).is("revoked_at", null),
  ]);
  const all = (records ?? []) as unknown as CheckinRecord[];
  const groups = groupJornadas(all.map((r) => new Date(r.recorded_at)), OFFSET);
  const lastKey = [...groups.keys()].at(-1);
  const lastAt = lastKey ? groups.get(lastKey)!.at(-1)! : null;
  const active = !!lastAt && now.getTime() - lastAt.getTime() <= 6 * 3600_000;
  const workDate = active ? lastKey! : localDate(now, OFFSET);
  const current = active ? all.filter((r) => groups.get(lastKey!)!.some((t) => t.getTime() === new Date(r.recorded_at).getTime())) : [];

  let expected = 0;
  if (employee.schedule_id) {
    const { data: vers } = await svc.from("schedule_versions").select("valid_from, rules").eq("schedule_id", employee.schedule_id);
    const v = versionAt((vers ?? []) as { valid_from: string; rules: ScheduleRules }[], workDate);
    if (v) expected = expectedFor(v.rules, workDate, OFFSET).expectedMinutes;
  }
  return {
    serverNow: now.toISOString(),
    records: current,
    expected,
    bank: bankBalance(tx ?? []),
    receipts: (receipts ?? []) as unknown as Omit<CheckinRecord, "location_flag" | "inconsistencies" | "terminal_id">[],
    devices: devices ?? [],
    hasPasskey: (passkeys ?? 0) > 0,
  };
}
