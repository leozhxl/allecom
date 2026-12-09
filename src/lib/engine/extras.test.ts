import { describe, expect, it } from "vitest";
import { declaredMinutes, entryValue, totalsApproved, type ExtraEntry } from "./extras";

const e = (o: Partial<ExtraEntry>): ExtraEntry => ({ kind: "carreta", status: "aprovada", quantity: 1, unit_value: 100, starts_at: null, ends_at: null, ...o });

describe("extras e descargas", () => {
  it("minutos declarados, inclusive virando a meia-noite", () => {
    expect(declaredMinutes({ starts_at: "05:00", ends_at: "07:00" })).toBe(120);
    expect(declaredMinutes({ starts_at: "17:18", ends_at: "19:00" })).toBe(102);
    expect(declaredMinutes({ starts_at: "23:00", ends_at: "01:30" })).toBe(150);
  });
  it("valor das carretas", () => {
    expect(entryValue(e({ quantity: 3 }))).toBe(300);
    expect(entryValue(e({ kind: "hora_extra" }))).toBe(0);
  });
  it("só aprovados entram nos totais", () => {
    const t = totalsApproved([e({ quantity: 2 }), e({ status: "recusada" }), e({ status: "enviada" }), e({ kind: "hora_extra", starts_at: "05:00", ends_at: "07:00", unit_value: null })]);
    expect(t).toEqual({ carretas: 2, valor: 200, minutos: 120, pendentes: 1 });
  });
});
