import { describe, expect, it } from "vitest";
import { PRESETS, eachDay, expectedFor, groupJornadas, shiftMinutes, versionAt } from "./schedule";

const OFF = -180;

describe("escalas", () => {
  it("semanal comercial: dia útil e folga", () => {
    const seg = expectedFor(PRESETS.comercial!.rules, "2026-03-02", OFF);
    expect(seg).toMatchObject({ expectedMinutes: 480, dayOff: false });
    expect(seg.start!.toISOString()).toBe("2026-03-02T11:00:00.000Z");
    expect(expectedFor(PRESETS.comercial!.rules, "2026-03-01", OFF).dayOff).toBe(true);
  });

  it("12x36 alterna a partir da âncora", () => {
    const r = { ...PRESETS["12x36"]!.rules, anchor: "2026-03-01" };
    expect(["2026-03-01", "2026-03-02", "2026-03-03", "2026-02-28"].map((d) => expectedFor(r, d, OFF).dayOff)).toEqual([false, true, false, true]);
  });

  it("turno noturno termina no dia seguinte", () => {
    const e = expectedFor(PRESETS.noturno!.rules, "2026-03-02", OFF);
    expect(e.expectedMinutes).toBe(420);
    expect(e.end!.toISOString()).toBe("2026-03-03T09:00:00.000Z");
    expect(shiftMinutes({ start: "22:00", end: "22:00", breakMin: 0 })).toBe(1440);
  });

  it("feriado e afastamento zeram a jornada prevista", () => {
    expect(expectedFor(PRESETS.comercial!.rules, "2026-03-02", OFF, { holiday: "Carnaval" })).toMatchObject({ expectedMinutes: 0, reason: "Carnaval" });
    expect(expectedFor(PRESETS.comercial!.rules, "2026-03-02", OFF, { leave: "Férias" }).dayOff).toBe(true);
  });

  it("versão vigente", () => {
    const v = [{ valid_from: "2026-01-01", n: 1 }, { valid_from: "2026-03-01", n: 2 }];
    expect(versionAt(v, "2026-02-15")?.n).toBe(1);
    expect(versionAt(v, "2026-03-01")?.n).toBe(2);
    expect(versionAt(v, "2025-12-31")).toBeNull();
  });

  it("agrupa jornada que atravessa a meia-noite no dia de início", () => {
    const t = ["2026-03-03T01:00:00Z", "2026-03-03T05:00:00Z", "2026-03-03T06:00:00Z", "2026-03-03T09:00:00Z", "2026-03-03T22:00:00Z"].map((s) => new Date(s));
    const g = groupJornadas(t, OFF);
    expect(g.get("2026-03-02")).toHaveLength(4);
    expect(g.get("2026-03-03")).toHaveLength(1);
  });

  it("intervalo de almoço não separa a jornada", () => {
    const t = ["11:00", "15:00", "17:00", "21:00"].map((h) => new Date(`2026-03-02T${h}:00Z`));
    expect([...groupJornadas(t, OFF).keys()]).toEqual(["2026-03-02"]);
    expect(eachDay("2026-02-27", "2026-03-02")).toEqual(["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
  });
});
