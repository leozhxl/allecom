import { z } from "zod";

const opt = z.string().trim().transform((v) => v || null);
const uuidOpt = z.string().uuid().or(z.literal("")).optional().transform((v) => v || null);
const cpf =z.string().trim().transform((v) => v.replace(/\D/g, "") || null).refine((v) => v === null || isValidCpf(v), "CPF inválido.");

export const employeeSchema = z.object({
  full_name: z.string().trim().min(3, "Informe o nome completo."),
  registration: z.string().trim().max(20).optional().transform((v) => v || undefined),
  cpf: cpf.refine((v) => v !== null, "Informe o CPF."),
  email: z.string().trim().email("E-mail inválido.").or(z.literal("")).transform((v) => v || null),
  phone: opt.optional(),
  job_title: z.string().trim().min(2, "Informe o cargo."),
  department_id: uuidOpt,
  manager_id: uuidOpt,
  unit_id: uuidOpt,
  schedule_id: uuidOpt,
  admission_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data de admissão inválida.").or(z.literal("")).optional().transform((v) => v || undefined),
  remote_allowed: z.preprocess((v) => v === "on", z.boolean()),
  external_worker: z.preprocess((v) => v === "on", z.boolean()),
});

export function isValidCpf(c: string) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}

