import type { SupabaseClient } from "@supabase/supabase-js";
import { bankBalance, fmtMin } from "./engine/journey";
import { buildDays, monthRange, totals } from "./mirror";
import { declaredMinutes, entryValue, type ExtraEntry } from "./engine/extras";

export type ReportRow = { employee_id: string; nome: string; matricula: string; departamento: string; previsto: number; trabalhado: number; extras: number; atrasos: number; faltas: number; noturno: number; incompletos: number; banco: number };

/** Relatório consolidado do mês a partir dos resumos diários (gerados pelo recálculo). */
export async function summaryReport(sb: SupabaseClient, month: string, department?: string) {
  const { from, to } = monthRange(month);
  let eq = sb.from("employees").select("id, full_name, registration, departments(name)").eq("active", true).order("full_name");
  if (department) eq = eq.eq("department_id", department);
  const { data: emps } = await eq;
  const ids = (emps ?? []).map((e) => e.id);
  if (!ids.length) return [];
  const [sums, bank] = await Promise.all([
    sb.from("attendance_summaries").select("employee_id, expected_min, worked_min, overtime_min, late_min, missing_min, night_min, incomplete").in("employee_id", ids).gte("work_date", from).lte("work_date", to),
    sb.from("hour_bank_transactions").select("employee_id, minutes, kind").in("employee_id", ids).lte("work_date", to),
  ]);
  return (emps ?? []).map((e): ReportRow => {
    const s = (sums.data ?? []).filter((x) => x.employee_id === e.id);
    const sum = (k: keyof (typeof s)[number]) => s.reduce((a, x) => a + Number(x[k]), 0);
    return {
      employee_id: e.id, nome: e.full_name, matricula: e.registration, departamento: (e.departments as unknown as { name: string } | null)?.name ?? "—",
      previsto: sum("expected_min"), trabalhado: sum("worked_min"), extras: sum("overtime_min"), atrasos: sum("late_min"), faltas: sum("missing_min"), noturno: sum("night_min"),
      incompletos: s.filter((x) => x.incomplete).length, banco: bankBalance((bank.data ?? []).filter((b) => b.employee_id === e.id)),
    };
  });
}

export const REPORT_COLS: [keyof ReportRow, string, boolean][] = [["nome", "Funcionário", false], ["matricula", "Matrícula", false], ["departamento", "Departamento", false], ["previsto", "Previsto", true], ["trabalhado", "Trabalhado", true], ["extras", "Extras", true], ["atrasos", "Atrasos", true], ["faltas", "Faltas", true], ["noturno", "Noturno", true], ["incompletos", "Dias incompletos", false], ["banco", "Banco de horas", true]];

/** Linhas tabulares (cabeçalho + dados) para CSV/XLSX. */
export async function exportTable(sb: SupabaseClient, type: string, month: string, opts: { employee?: string; department?: string }) {
  if (type === "espelho") {
    if (!opts.employee) throw new Error("Funcionário obrigatório.");
    const { emp, days } = await buildDays(sb, opts.employee, monthRange(month).from, monthRange(month).to);
    const t = totals(days);
    const rows = days.map((d) => [d.date, d.weekday, d.original.map((o) => (o.ignored ? `(${o.time})` : o.time)).join(" "), d.treated.map((x) => x.time).join(" "), fmtMin(d.breakMinutes), fmtMin(d.expected), fmtMin(d.workedMinutes), fmtMin(d.overtimeMinutes), fmtMin(d.missingMinutes), fmtMin(d.balanceMinutes), [d.note, d.incomplete && "Incompleto", ...d.justifications].filter(Boolean).join(" · ")]);
    rows.push(["TOTAL", "", "", "", "", fmtMin(t.expected), fmtMin(t.worked), fmtMin(t.overtime), fmtMin(t.missing), fmtMin(t.balance), `${t.incomplete} dia(s) incompleto(s)`]);
    return { title: `Espelho ${emp.full_name} ${month}`, meta: [`Funcionário: ${emp.full_name}`, `Matrícula: ${emp.registration}`, `Período: ${month}`], head: ["Data", "Dia", "Originais", "Tratadas", "Intervalo", "Previsto", "Trabalhado", "Extras", "Faltas", "Saldo", "Observações"], rows };
  }
  if (type === "extras") {
    const { from, to } = monthRange(month);
    const { data } = await sb.from("extra_entries").select("kind, work_date, starts_at, ends_at, quantity, unit_value, reference, description, status, employees(full_name, registration)").gte("work_date", from).lte("work_date", to).order("work_date");
    const rows = (data ?? []).map((r) => { const e = r.employees as unknown as { full_name: string; registration: string } | null; const x = r as unknown as ExtraEntry; return [r.work_date, e?.full_name ?? "", e?.registration ?? "", r.kind === "carreta" ? "Descarga" : "Hora extra", r.kind === "carreta" ? String(r.quantity) : "", r.kind === "carreta" ? entryValue(x).toFixed(2).replace(".", ",") : "", r.kind === "hora_extra" ? fmtMin(declaredMinutes(x)) : "", [r.starts_at?.slice(0, 5), r.ends_at?.slice(0, 5)].filter(Boolean).join("-"), r.reference ?? "", r.description, r.status]; });
    return { title: `Extras e descargas ${month}`, meta: [`Período: ${month}`], head: ["Data", "Funcionário", "Matrícula", "Tipo", "Carretas", "Valor (R$)", "Horas", "Horário", "Placa/NF", "Descrição", "Situação"], rows };
  }
  const data = await summaryReport(sb, month, opts.department);
  return { title: `Relatório mensal ${month}`, meta: [`Período: ${month}`], head: REPORT_COLS.map((c) => c[1]), rows: data.map((r) => REPORT_COLS.map(([k, , isMin]) => (isMin ? fmtMin(r[k] as number) : String(r[k])))) };
}

/** CSV compatível com Excel (separador ;, BOM UTF-8) com proteção contra injeção de fórmula. */
export function toCsv(head: string[], rows: (string | number | false | undefined)[][]) {
  const esc = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`; return /[;"\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  return "﻿" + [head, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
}
