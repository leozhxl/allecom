// Regras de lembretes. Lembretes apenas avisam: nenhuma notificação registra ponto.

/** Lembrete de entrada: início previsto passou há 10–60 min e ainda não há marcação na jornada. */
export function entryReminderDue(expectedStart: Date | undefined, now: Date, punchesToday: number) {
  if (!expectedStart || punchesToday > 0) return false;
  const late = (now.getTime() - expectedStart.getTime()) / 60_000;
  return late >= 10 && late <= 60;
}

/** Lembrete de saída: fim previsto passou há 30–120 min e a jornada segue aberta (marcações ímpares). */
export function exitReminderDue(expectedEnd: Date | undefined, now: Date, punchesToday: number) {
  if (!expectedEnd || punchesToday % 2 === 0) return false;
  const after = (now.getTime() - expectedEnd.getTime()) / 60_000;
  return after >= 30 && after <= 120;
}

/** Férias começando em exatamente N dias. */
export const vacationSoon = (startsOn: string, todayIso: string, days = 7) => Math.round((Date.parse(startsOn) - Date.parse(todayIso)) / 86400_000) === days;
