import { describe, expect, it } from "vitest";
import { toCsv } from "./reports";

describe("exportação CSV", () => {
  it("BOM, separador e escape", () => {
    const csv = toCsv(["a", "b"], [["x;y", 'diz "oi"']]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"x;y";"diz ""oi"""');
  });
  it("neutraliza injeção de fórmula, mas preserva saldos negativos", () => {
    const csv = toCsv(["v"], [["=HYPERLINK(1)"], ["-01:15"], ["@cmd"]]);
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain("\r\n-01:15");
    expect(csv).toContain("'@cmd");
  });
});
