// Motor determinístico de cálculo de jornada. Sem IA, sem relógio do cliente.
// Entrada: marcações tratadas (originais + ajustes aprovados − desconsideradas).

export type Punch = { at: Date };

export type DayRules = {
  expectedMinutes: number;      // jornada prevista do dia (0 = folga)
  scheduledStart?: Date;        // início previsto, para cálculo de atraso
  perPunchTolerance: number;    // tolerância por marcação (min)
  dailyTolerance: number;       // tolerância diária total (CLT art. 58 §1º: até 10 min)
  utcOffsetMinutes: number;     // ex.: -180 para America/Sao_Paulo
  nightStartHour?: number;      // padrão 22
  nightEndHour?: number;        // padrão 5
};

export type DayResult = {
  workedMinutes: number;
  breakMinutes: number;
  overtimeMinutes: number;
  missingMinutes: number;
  lateMinutes: number;
  nightMinutes: number;
  balanceMinutes: number;
  incomplete: boolean;
  segments: { start: Date; end: Date }[];
};

const MIN = 60_000;
const diffMin = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / MIN);

/** Pareia marcações em ordem cronológica: [p0,p1], [p2,p3]... Suporta múltiplos intervalos e virada de dia. */
export function toSegments(punches: Punch[]) {
  const sorted = [...punches].sort((a, b) => a.at.getTime() - b.at.getTime());
  const segments: { start: Date; end: Date }[] = [];
  for (let i = 0; i + 1 < sorted.length; i += 2) segments.push({ start: sorted[i]!.at, end: sorted[i + 1]!.at });
  return { segments, incomplete: sorted.length % 2 === 1 };
}

/** Minutos de um intervalo que caem no período noturno (horário local). */
export function nightMinutes(start: Date, end: Date, offset: number, from = 22, to = 5) {
  let total = 0;
  for (let t = start.getTime(); t < end.getTime(); t += MIN) {
    const h = new Date(t + offset * MIN).getUTCHours();
    if (from > to ? h >= from || h < to : h >= from && h < to) total++;
  }
  return total;
}

export function computeDay(punches: Punch[], r: DayRules): DayResult {
  const { segments, incomplete } = toSegments(punches);
  const worked = segments.reduce((s, x) => s + diffMin(x.start, x.end), 0);
  let breaks = 0;
  for (let i = 1; i < segments.length; i++) breaks += diffMin(segments[i - 1]!.end, segments[i]!.start);
  const night = segments.reduce((s, x) => s + nightMinutes(x.start, x.end, r.utcOffsetMinutes, r.nightStartHour, r.nightEndHour), 0);

  let late = 0;
  if (r.scheduledStart && segments[0]) {
    const d = diffMin(r.scheduledStart, segments[0].start);
    late = d > r.perPunchTolerance ? d : 0;
  }

  const raw = worked - r.expectedMinutes;
  // Variações dentro da tolerância diária não são computadas
  const balance = incomplete ? 0 : Math.abs(raw) <= r.dailyTolerance ? 0 : raw;
  return {
    workedMinutes: worked,
    breakMinutes: breaks,
    overtimeMinutes: balance > 0 ? balance : 0,
    missingMinutes: balance < 0 ? -balance : 0,
    lateMinutes: late,
    nightMinutes: night,
    balanceMinutes: balance,
    incomplete,
    segments,
  };
}

/** Próxima marcação sugerida — apenas sugestão, nunca bloqueio. */
export function suggestNext(count: number): "entrada" | "inicio_intervalo" | "fim_intervalo" | "saida" {
  if (count === 0) return "entrada";
  if (count === 1) return "inicio_intervalo";
  if (count === 2) return "fim_intervalo";
  return count % 2 === 1 ? "saida" : "entrada";
}

/** Saldo do banco de horas a partir do livro de movimentações (somente acréscimo). */
export function bankBalance(tx: { minutes: number; kind: string }[]) {
  return tx.reduce((s, t) => s + (t.kind === "credito" ? Math.abs(t.minutes) : t.kind === "debito" || t.kind === "compensacao" || t.kind === "expiracao" || t.kind === "pagamento" ? -Math.abs(t.minutes) : 0), 0);
}

export const fmtMin = (m: number) => `${m < 0 ? "-" : ""}${String(Math.floor(Math.abs(m) / 60)).padStart(2, "0")}:${String(Math.abs(m) % 60).padStart(2, "0")}`;
