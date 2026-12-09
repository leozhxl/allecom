import { describe, expect, it } from "vitest";
import { employeeSchema, isValidCpf } from "./validation";

const base = { full_name: "Ana Souza", registration: "1001", cpf: "52998224725", email: "", phone: "", job_title: "Auxiliar", department_id: "", manager_id: "", unit_id: "", schedule_id: "", admission_date: "2024-01-15" };

describe("validação de funcionário", () => {
  it("CPF", () => {
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("11111111111")).toBe(false);
    expect(isValidCpf("52998224724")).toBe(false);
  });
  it("aceita campos opcionais vazios e normaliza CPF", () => {
    const r = employeeSchema.parse({ ...base, cpf: "529.982.247-25", remote_allowed: "on" });
    expect(r).toMatchObject({ cpf: "52998224725", email: null, department_id: null, remote_allowed: true, external_worker: false });
  });
  it("rejeita dados inválidos", () => {
    expect(employeeSchema.safeParse({ ...base, full_name: "A" }).success).toBe(false);
    expect(employeeSchema.safeParse({ ...base, admission_date: "15/01/2024" }).success).toBe(false);
    expect(employeeSchema.safeParse({ ...base, cpf: "123" }).success).toBe(false);
    expect(employeeSchema.safeParse({ ...base, cpf: "" }).success).toBe(false);
    expect(employeeSchema.safeParse({ ...base, job_title: "" }).success).toBe(false);
  });
  it("cadastro simples: só nome, CPF, e-mail e cargo", () => {
    const r = employeeSchema.parse({ full_name: "Ana Souza", cpf: "529.982.247-25", email: "ana@x.com", job_title: "Auxiliar" });
    expect(r).toMatchObject({ cpf: "52998224725", schedule_id: null }); expect(r.registration).toBeUndefined(); expect(r.admission_date).toBeUndefined();
  });
});
