// Escalas: regras versionadas → jornada prevista por dia. Determinístico.

export type DayShift = { start: string; end: string; breakMin: number }; // "HH:MM"; end < start = vira o dia
export type ScheduleRules = { mode: "weekly" | "cycle"; anchor?: string; days: (DayShift | null)[] };
export type Expected = { workDate: string; expectedMinutes: number; start?: Date; end?: Date; dayOff: boolean; reason?: string };

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h! * 60 + m!; };
export const shiftMinutes = (s: DayShift) => { const d = toMin(s.end) - toMin(s.start); return (d <= 0 ? d + 1440 : d) - s.breakMin; };
const dayIndex = (iso: string) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400_000);

/** Instante UTC de um horário local (offset fixo, ex.: -180). */
export function localToUtc(dateIso: string, hhmm: string, offset: number, plusDays = 0) {
  return new Date(Date.UTC(+dateIso.slice(0, 4), +dateIso.slice(5, 7) - 1, +dateIso.slice(8, 10) + plusDays) + (toMin(hhmm) - offset) * 60_000);
}

export function shiftFor(rules: ScheduleRules, dateIso: string): DayShift | null {
  if (!rules.days.length) return null;
  if (rules.mode === "weekly") return rules.days[new Date(dateIso + "T12:00:00Z").getUTCDay()] ?? null;
  const n = rules.days.length;
  const i = (((dayIndex(dateIso) - dayIndex(rules.anchor ?? dateIso)) % n) + n) % n;
  return rules.days[i] ?? null;
}

export function expectedFor(rules: ScheduleRules, dateIso: string, offset: number, opts: { holiday?: string; leave?: string } = {}): Expected {
  if (opts.leave) return { workDate: dateIso, expectedMinutes: 0, dayOff: true, reason: opts.leave };
  if (opts.holiday) return { workDate: dateIso, expectedMinutes: 0, dayOff: true, reason: opts.holiday };
  const s = shiftFor(rules, dateIso);
  if (!s) return { workDate: dateIso, expectedMinutes: 0, dayOff: true, reason: "Folga" };
  const crosses = toMin(s.end) <= toMin(s.start);
  return { workDate: dateIso, expectedMinutes: shiftMinutes(s), dayOff: false, start: localToUtc(dateIso, s.start, offset), end: localToUtc(dateIso, s.end, offset, crosses ? 1 : 0) };
}

/** Versão vigente numa data: a de maior valid_from ≤ data. */
export function versionAt<T extends { valid_from: string }>(versions: T[], dateIso: string) {
  return versions.filter((v) => v.valid_from <= dateIso).sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0] ?? null;
}

/**
 * Agrupa marcações em jornadas: um intervalo maior que `gapHours` inicia nova jornada.
 * A data da jornada é a data local da primeira marcação — trata turnos que atravessam a meia-noite.
 */
export function groupJornadas(times: Date[], offset: number, gapHours = 6) {
  const sorted = [...times].sort((a, b) => a.getTime() - b.getTime());
  const out = new Map<string, Date[]>();
  let cur: Date[] = [];
  const flush = () => { if (cur.length) { const k = localDate(cur[0]!, offset); out.set(k, [...(out.get(k) ?? []), ...cur]); } cur = []; };
  for (const t of sorted) {
    if (cur.length && t.getTime() - cur.at(-1)!.getTime() > gapHours * 3600_000) flush();
    cur.push(t);
  }
  flush();
  return out;
}

export const localDate = (d: Date, offset: number) => new Date(d.getTime() + offset * 60_000).toISOString().slice(0, 10);

export function eachDay(fromIso: string, toIso: string) {
  const out: string[] = [];
  for (let d = new Date(fromIso + "T12:00:00Z"); d.toISOString().slice(0, 10) <= toIso; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}

export const PRESETS: Record<string, { label: string; weekly: number; rules: ScheduleRules }> = {
  comercial: { label: "Comercial 40h (seg–sex 08–17)", weekly: 2400, rules: { mode: "weekly", days: [null, ...Array(5).fill({ start: "08:00", end: "17:00", breakMin: 60 }), null] } },
  "44h": { label: "44h (seg–sex 08–17, sáb 08–12)", weekly: 2640, rules: { mode: "weekly", days: [null, ...Array(5).fill({ start: "08:00", end: "17:00", breakMin: 60 }), { start: "08:00", end: "12:00", breakMin: 0 }] } },
  "12x36": { label: "12x36 (07–19)", weekly: 2310, rules: { mode: "cycle", days: [{ start: "07:00", end: "19:00", breakMin: 60 }, null] } },
  "6x1": { label: "6x1 (08–16:20)", weekly: 2640, rules: { mode: "cycle", days: [...Array(6).fill({ start: "08:00", end: "16:20", breakMin: 60 }), null] } },
  noturno: { label: "Noturno (seg–sex 22–06)", weekly: 2100, rules: { mode: "weekly", days: [null, ...Array(5).fill({ start: "22:00", end: "06:00", breakMin: 60 }), null] } },
};
