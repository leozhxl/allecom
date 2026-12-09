import { describe, expect, it } from "vitest";
import { breakIssue, buildInsights, detectIntent, shortRests, type Summary } from "./insights";

const s = (o: Partial<Summary>): Summary => ({ employee_id: "e1", work_date: "2026-03-02", worked_min: 480, break_min: 60, overtime_min: 0, late_min: 0, missing_min: 0, incomplete: false, department: "Operacional", ...o });

describe("Allecom Intelligence", () => {
  it("regras de intervalo", () => {
    expect(breakIssue({ worked_min: 480, break_min: 30 })).toBe("curto");
    expect(breakIssue({ worked_min: 300, break_min: 10 })).toBe("curto");
    expect(breakIssue({ worked_min: 300, break_min: 15 })).toBeNull();
    expect(breakIssue({ worked_min: 480, break_min: 150 })).toBe("longo");
  });

  it("interjornada inferior a 11h", () => {
    const d = (x: string) => new Date(x);
    const r = shortRests([[d("2026-03-02T11:00Z"), d("2026-03-03T02:00Z")], [d("2026-03-03T11:00Z"), d("2026-03-03T20:00Z")]]);
    expect(r).toHaveLength(1);
    expect(r[0]!.hours).toBe(9);
  });

  it("gera alertas com as mensagens esperadas e ordena por severidade", () => {
    const current = [s({ incomplete: true }), s({ employee_id: "e2", break_min: 20 }), ...Array.from({ length: 12 }, (_, i) => s({ employee_id: "e3", work_date: `2026-03-${String(i + 3).padStart(2, "0")}`, overtime_min: 60 }))];
    const previous = Array.from({ length: 20 }, (_, i) => s({ work_date: `2026-02-${String(i + 1).padStart(2, "0")}`, overtime_min: i === 0 ? 30 : 0 }));
    const r = buildInsights({ current, previous, pendingRequests: 2, locationFlags: 0, shortRestCount: 0, daysToClose: 3, month: "2026-03" });
    expect(r[0]!.severity).toBe("alta");
    expect(r.map((x) => x.title)).toEqual(expect.arrayContaining([
      "Existem 1 registros incompletos aguardando revisão.",
      "Existem 1 jornadas com intervalos que precisam ser analisados.",
      "O departamento Operacional apresentou aumento nas horas extras em relação ao mês anterior.",
      "Sugestão: revisar a escala do departamento Operacional.",
    ]));
    expect(r.find((x) => x.id === "solicitacoes")?.severity).toBe("alta");
  });

  it("sem dados, sem alertas", () => {
    expect(buildInsights({ current: [], previous: [], pendingRequests: 0, locationFlags: 0, shortRestCount: 0, daysToClose: 20, month: "2026-03" })).toEqual([]);
  });

  it("intenções do assistente", () => {
    expect(detectIntent("Quantos funcionários estão trabalhando agora?")).toBe("trabalhando");
    expect(detectIntent("Qual é o total de horas extras deste mês?")).toBe("extras");
    expect(detectIntent("Quais registros precisam de revisão?")).toBe("revisao");
    expect(detectIntent("Como está o banco de horas do setor operacional?")).toBe("banco");
    expect(detectIntent("bom dia")).toBe("ajuda");
  });
});
