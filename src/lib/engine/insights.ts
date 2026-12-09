// Allecom Intelligence: regras determinísticas e auditáveis. Apenas leitura — nunca altera registros,
// não aplica punições e não toma decisões trabalhistas.

export type Summary = { employee_id: string; work_date: string; worked_min: number; break_min: number; overtime_min: number; late_min: number; missing_min: number; incomplete: boolean; department: string };
export type Insight = { id: string; severity: "alta" | "media" | "info"; title: string; detail: string; href?: string };

/** Intervalo intrajornada (referência CLT art. 71): >6h exige 1h; >4h até 6h exige 15 min; acima de 2h merece análise. */
export function breakIssue(s: Pick<Summary, "worked_min" | "break_min">) {
  if (s.worked_min > 360 && s.break_min < 60) return "curto";
  if (s.worked_min > 240 && s.worked_min <= 360 && s.break_min < 15) return "curto";
  if (s.break_min > 120) return "longo";
  return null;
}

/** Interjornada (referência CLT art. 66): mínimo de 11h entre o fim de uma jornada e o início da próxima. */
export function shortRests(jornadas: Date[][], minHours = 11) {
  const out: { end: Date; start: Date; hours: number }[] = [];
  for (let i = 1; i < jornadas.length; i++) {
    const end = jornadas[i - 1]!.at(-1)!, start = jornadas[i]![0]!;
    const h = (start.getTime() - end.getTime()) / 3600_000;
    if (h < minHours) out.push({ end, start, hours: Math.round(h * 10) / 10 });
  }
  return out;
}

const pct = (a: number, b: number) => (b === 0 ? (a > 0 ? Infinity : 0) : ((a - b) / b) * 100);
const h = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;

export function buildInsights(input: { current: Summary[]; previous: Summary[]; pendingRequests: number; locationFlags: number; shortRestCount: number; daysToClose: number; month: string }): Insight[] {
  const out: Insight[] = [];
  const inc = input.current.filter((s) => s.incomplete);
  if (inc.length) out.push({ id: "incompletos", severity: "alta", title: `Existem ${inc.length} registros incompletos aguardando revisão.`, detail: `${new Set(inc.map((s) => s.employee_id)).size} funcionário(s) afetado(s).`, href: `/admin/fechamento?m=${input.month}` });

  const breaks = input.current.filter((s) => !s.incomplete && breakIssue(s));
  const short = breaks.filter((s) => breakIssue(s) === "curto").length;
  if (short) out.push({ id: "intervalo-curto", severity: "alta", title: `Existem ${short} jornadas com intervalos que precisam ser analisados.`, detail: "Intervalo menor que o mínimo previsto para a duração trabalhada." });
  if (breaks.length - short) out.push({ id: "intervalo-longo", severity: "media", title: `${breaks.length - short} jornada(s) com intervalo acima de 2 horas.`, detail: "Verifique se há acordo ou instrumento coletivo que autorize." });
  if (input.shortRestCount) out.push({ id: "interjornada", severity: "alta", title: `${input.shortRestCount} caso(s) de descanso entre jornadas inferior a 11 horas.`, detail: "Analise as escalas dos últimos 30 dias." });

  // Tendência de horas extras por departamento (mês atual vs anterior, proporcional aos dias decorridos)
  const sum = (rows: Summary[], dep: string) => rows.filter((r) => r.department === dep).reduce((a, r) => a + r.overtime_min, 0);
  const deps = [...new Set(input.current.map((s) => s.department))];
  const elapsed = new Set(input.current.map((s) => s.work_date)).size || 1;
  const prevDays = new Set(input.previous.map((s) => s.work_date)).size || 1;
  for (const d of deps) {
    const cur = sum(input.current, d) / elapsed, prev = sum(input.previous, d) / prevDays;
    const p = pct(cur, prev);
    if (cur * elapsed >= 120 && p >= 20) out.push({ id: `extras-${d}`, severity: "media", title: `O departamento ${d} apresentou aumento nas horas extras em relação ao mês anterior.`, detail: Number.isFinite(p) ? `Média diária ${Math.round(p)}% maior (${h(Math.round(cur * elapsed))} no mês até agora).` : `${h(Math.round(cur * elapsed))} no mês; sem extras no mês anterior.` });
    // Sugestão de revisão de escala: extras recorrentes em mais da metade dos dias trabalhados
    const rows = input.current.filter((r) => r.department === d && r.worked_min > 0);
    const withOt = rows.filter((r) => r.overtime_min > 0).length;
    if (rows.length >= 10 && withOt / rows.length > 0.5) out.push({ id: `escala-${d}`, severity: "info", title: `Sugestão: revisar a escala do departamento ${d}.`, detail: `Horas extras em ${Math.round((withOt / rows.length) * 100)}% das jornadas do mês.`, href: "/admin/escalas" });
  }

  const late = input.current.filter((s) => s.late_min > 0);
  const prevLate = input.previous.filter((s) => s.late_min > 0);
  if (late.length >= 5 && pct(late.length / elapsed, prevLate.length / prevDays) >= 25) out.push({ id: "atrasos", severity: "media", title: "Tendência de aumento nos atrasos.", detail: `${late.length} ocorrência(s) no mês até agora.` });
  if (input.locationFlags) out.push({ id: "localizacao", severity: "media", title: `${input.locationFlags} marcação(ões) fora da área autorizada.`, detail: "As marcações foram aceitas; avalie se há justificativa (trabalho externo, remoto).", href: `/admin/espelho` });
  if (input.pendingRequests) out.push({ id: "solicitacoes", severity: input.daysToClose <= 5 ? "alta" : "media", title: `${input.pendingRequests} solicitação(ões) aguardando decisão.`, detail: input.daysToClose <= 5 ? `Faltam ${input.daysToClose} dia(s) para o fim do mês: antecipe para não atrasar o fechamento.` : "Decida antes do fechamento mensal.", href: "/admin/solicitacoes" });
  return out.sort((a, b) => ["alta", "media", "info"].indexOf(a.severity) - ["alta", "media", "info"].indexOf(b.severity));
}

/** Normaliza texto para casamento de intenções do assistente (sem acentos, minúsculas). */
export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export type Intent = "trabalhando" | "extras" | "revisao" | "banco" | "atrasos" | "faltas" | "ajuda";
export function detectIntent(q: string): Intent {
  const t = norm(q);
  if (/trabalhando|agora|presentes|em servico/.test(t)) return "trabalhando";
  if (/banco de horas|saldo/.test(t)) return "banco";
  if (/extra/.test(t)) return "extras";
  if (/revis|pendenc|incomplet|inconsist/.test(t)) return "revisao";
  if (/atras/.test(t)) return "atrasos";
  if (/falta|ausen/.test(t)) return "faltas";
  return "ajuda";
}
