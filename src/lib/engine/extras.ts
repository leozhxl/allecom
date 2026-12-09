// Cálculos dos lançamentos extras (determinísticos).

export type ExtraEntry = { kind: "carreta" | "hora_extra"; status: string; quantity: number; unit_value: number | null; starts_at: string | null; ends_at: string | null };

/** Minutos declarados de hora extra; fim menor que início = atravessa a meia-noite. */
export function declaredMinutes(e: Pick<ExtraEntry, "starts_at" | "ends_at">) {
  if (!e.starts_at || !e.ends_at) return 0;
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const d = m(e.ends_at) - m(e.starts_at);
  return d < 0 ? d + 1440 : d;
}

export const entryValue = (e: Pick<ExtraEntry, "kind" | "quantity" | "unit_value">) => (e.kind === "carreta" ? e.quantity * Number(e.unit_value ?? 0) : 0);

/** Totais aprovados por funcionário: carretas, valor a pagar e horas extras declaradas. */
export function totalsApproved(entries: ExtraEntry[]) {
  const ok = entries.filter((e) => e.status === "aprovada");
  return {
    carretas: ok.filter((e) => e.kind === "carreta").reduce((a, e) => a + e.quantity, 0),
    valor: ok.reduce((a, e) => a + entryValue(e), 0),
    minutos: ok.filter((e) => e.kind === "hora_extra").reduce((a, e) => a + declaredMinutes(e), 0),
    pendentes: entries.filter((e) => e.status === "enviada" || e.status === "em_analise").length,
  };
}

export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
