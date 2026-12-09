"use client";
import { useActionState } from "react";
import { saveEmployee } from "@/lib/employees";

type Opt = { id: string; name: string };
export type EmployeeData = Partial<Record<"id" | "full_name" | "registration" | "cpf" | "email" | "phone" | "job_title" | "department_id" | "manager_id" | "unit_id" | "schedule_id" | "admission_date", string | null>> & { remote_allowed?: boolean; external_worker?: boolean; user_id?: string | null };

export function EmployeeForm({ e, departments, units, schedules, managers, canGrantAdmin }: { e?: EmployeeData; departments: Opt[]; units: Opt[]; schedules: Opt[]; managers: Opt[]; canGrantAdmin: boolean }) {
  const [state, action, pending] = useActionState(saveEmployee, null);
  const typed = (state as { values?: Record<string, string> } | null)?.values;
  const val = (name: string) => typed ? typed[name] ?? "" : ((e?.[name as keyof EmployeeData] as string) ?? "");
  const f = (name: keyof EmployeeData, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label className="label" htmlFor={name}>{label}</label><input id={name} name={name} defaultValue={val(name)} className="input" {...props} /></div>
  );
  const s = (name: keyof EmployeeData, label: string, opts: Opt[]) => (
    <div><label className="label" htmlFor={name}>{label}</label><select id={name} name={name} defaultValue={val(name)} className="input"><option value="">—</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>
  );
  return (
    <form key={typed ? JSON.stringify(typed) : "inicial"} action={action} className="card space-y-6">
      {e?.id && <input type="hidden" name="id" value={e.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {f("full_name", "Nome completo *", { required: true, minLength: 3 })}
        {f("cpf", "CPF *", { required: true, inputMode: "numeric", placeholder: "000.000.000-00" })}
        {f("email", "E-mail", { type: "email", placeholder: "Para o funcionário acessar o sistema" })}
        {f("job_title", "Cargo *", { required: true, placeholder: "Ex.: Auxiliar de expedição" })}
      </div>
      {!e?.user_id && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="invite" defaultChecked />Enviar convite de acesso por e-mail como</label>
          <select name="role" className="input w-auto"><option value="funcionario">Funcionário</option><option value="gestor">Gestor</option>{canGrantAdmin && <><option value="rh">RH</option><option value="superadmin">Superadministrador</option></>}</select>
        </div>
      )}
      <details className="rounded-md border border-slate-200 p-4 dark:border-slate-700">
        <summary className="cursor-pointer text-sm font-semibold">Mais opções (opcional)</summary>
        <p className="mt-2 text-xs text-slate-500">Se não preencher: matrícula = CPF, admissão = hoje, jornada = 44h da empresa.</p>
      <fieldset className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {f("registration", "Matrícula", { maxLength: 20 })}
        {f("phone", "Telefone", { type: "tel" })}
        {f("admission_date", "Admissão", { type: "date" })}
        {s("department_id", "Departamento", departments)}
        {s("unit_id", "Unidade", units)}
        {s("manager_id", "Gestor responsável", managers.filter((m) => m.id !== e?.id))}
        {s("schedule_id", "Jornada / escala", schedules)}
        {f("pin" as never, e?.id ? "Novo PIN do terminal" : "PIN do terminal", { inputMode: "numeric", pattern: "\\d{4,8}", placeholder: "4 a 8 dígitos", autoComplete: "off" })}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="remote_allowed" defaultChecked={e?.remote_allowed} />Trabalho remoto</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="external_worker" defaultChecked={e?.external_worker} />Trabalho externo</label>
      </fieldset>
      </details>
      {state?.error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-bad dark:bg-red-950/40">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Salvando…" : "Salvar"}</button>
    </form>
  );
}
