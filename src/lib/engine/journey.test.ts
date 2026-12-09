import { describe, expect, it } from "vitest";
import { bankBalance, computeDay, fmtMin, suggestNext } from "./journey";

const at = (iso: string) => ({ at: new Date(iso) });
const rules = { expectedMinutes: 480, perPunchTolerance: 5, dailyTolerance: 10, utcOffsetMinutes: -180 };

describe("motor de jornada", () => {
  it("jornada comum com um intervalo", () => {
    const r = computeDay([at("2026-03-02T11:00:00Z"), at("2026-03-02T15:00:00Z"), at("2026-03-02T16:00:00Z"), at("2026-03-02T20:00:00Z")], rules);
    expect(r).toMatchObject({ workedMinutes: 480, breakMinutes: 60, balanceMinutes: 0, incomplete: false });
  });

  it("múltiplos intervalos", () => {
    const r = computeDay(["11:00", "13:00", "13:15", "15:00", "16:00", "20:00"].map((h) => at(`2026-03-02T${h}:00Z`)), rules);
    expect(r.workedMinutes).toBe(465);
    expect(r.breakMinutes).toBe(75);
    expect(r.missingMinutes).toBe(15);
  });

  it("jornada noturna atravessando a meia-noite", () => {
    // 22:00 → 06:00 local (01:00Z → 09:00Z), intervalo 02:00–03:00 local
    const r = computeDay([at("2026-03-03T01:00:00Z"), at("2026-03-03T05:00:00Z"), at("2026-03-03T06:00:00Z"), at("2026-03-03T09:00:00Z")], { ...rules, expectedMinutes: 420 });
    expect(r.workedMinutes).toBe(420);
    expect(r.nightMinutes).toBe(360); // 22–02 e 03–05
  });

  it("registro incompleto não gera saldo", () => {
    const r = computeDay([at("2026-03-02T11:00:00Z"), at("2026-03-02T15:00:00Z"), at("2026-03-02T16:00:00Z")], rules);
    expect(r.incomplete).toBe(true);
    expect(r.balanceMinutes).toBe(0);
  });

  it("tolerância diária e hora extra", () => {
    const base = [at("2026-03-02T11:00:00Z"), at("2026-03-02T15:00:00Z"), at("2026-03-02T16:00:00Z")];
    expect(computeDay([...base, at("2026-03-02T20:08:00Z")], rules).overtimeMinutes).toBe(0);
    expect(computeDay([...base, at("2026-03-02T21:00:00Z")], rules).overtimeMinutes).toBe(60);
  });

  it("atraso acima da tolerância", () => {
    const r = computeDay([at("2026-03-02T11:12:00Z"), at("2026-03-02T20:00:00Z")], { ...rules, scheduledStart: new Date("2026-03-02T11:00:00Z") });
    expect(r.lateMinutes).toBe(12);
  });

  it("marcações fora de ordem são ordenadas, nunca descartadas", () => {
    const r = computeDay([at("2026-03-02T20:00:00Z"), at("2026-03-02T11:00:00Z")], { ...rules, expectedMinutes: 540 });
    expect(r.workedMinutes).toBe(540);
  });

  it("sugestão e banco de horas", () => {
    expect([0, 1, 2, 3, 4].map(suggestNext)).toEqual(["entrada", "inicio_intervalo", "fim_intervalo", "saida", "entrada"]);
    expect(bankBalance([{ minutes: 90, kind: "credito" }, { minutes: 30, kind: "compensacao" }])).toBe(60);
    expect(fmtMin(-75)).toBe("-01:15");
  });
});
