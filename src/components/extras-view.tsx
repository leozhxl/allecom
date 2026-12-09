import type { SupabaseClient } from "@supabase/supabase-js";
import { brl, declaredMinutes, entryValue, totalsApproved, type ExtraEntry } from "@/lib/engine/extras";
import { fmtMin } from "@/lib/engine/journey";
import { monthRange } from "@/lib/mirror";
import { ExtraForm } from "./extra-form";

const ST: Record<string, [string, string]> = { enviada: ["Aguardando aprovação", "text-warn"], em_analise: ["Em análise", "text-warn"], aprovada: ["Aprovado", "text-ok"], recusada: ["Recusado", "text-bad"] };
type Act = Parameters<typeof ExtraForm>[0]["submit"];

/** Lançamentos de carretas e horas extras do funcionário (usado no login web e no app do celular). */
export async function ExtrasView({ sb, employeeId, companyId, month, submit }: { sb: SupabaseClient; employeeId: string; companyId: string; month: string; submit?: Act }) {
  const { from, to } = monthRange(month);
  const [{ data: cfg }, { data: rows }] = await Promise.all([
    sb.from("company_settings").select("carreta_value").eq("company_id", companyId).maybeSingle(),
    sb.from("extra_entries").select("id, kind, work_date, starts_at, ends_at, quantity, unit_value, reference, description, status, decision_note").eq("employee_id", employeeId).gte("work_date", from).lte("work_date", to).order("work_date", { ascending: false }),
  ]);
  const t = totalsApproved((rows ?? []) as ExtraEntry[]);
  const value = Number(cfg?.carreta_value ?? 100);
  return (
    <>
      <div className="rounded-md border border-slate-200 p-4 text-sm dark:border-slate-800">
        <p className="font-medium">Como funciona</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-500 dark:text-slate-400">
          <li>Escolha <b>Descarga de carreta</b> ({brl(value)} por carreta) ou <b>Hora extra</b>.</li>
          <li>Informe a data, os horários e uma descrição curta.</li>
          <li>Envie. O gestor confere com o seu ponto e aprova. O valor aparece aqui em “A receber”.</li>
        </ol>
      </div>
      <ExtraForm carretaValue={value} submit={submit} />
      <section className="grid grid-cols-3 gap-2 text-center">
        {[["Carretas", String(t.carretas)], ["A receber", brl(t.valor)], ["Horas extras", fmtMin(t.minutos)]].map(([k, v]) => <div key={k} className="card p-3"><p className="text-xs text-slate-500">{k}</p><p className="font-semibold tabular-nums">{v}</p></div>)}
      </section>
      <p className="text-xs text-slate-500">Totais já aprovados em {new Date(`${month}-01T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}{t.pendentes > 0 && ` · ${t.pendentes} aguardando aprovação`}.</p>
      <form className="flex gap-2"><input type="month" name="m" defaultValue={month} className="input" aria-label="Mês" /><button className="btn">Ver mês</button></form>
      <h2 className="text-sm font-semibold">Meus lançamentos</h2>
      <ul className="card divide-y divide-slate-100 p-0 dark:divide-slate-800">
        {!rows?.length && <li className="muted p-4">Nenhum lançamento neste mês.</li>}
        {rows?.map((r) => { const [label, tone] = ST[r.status] ?? [r.status, ""]; return (
          <li key={r.id} className="p-4 text-sm">
            <div className="flex justify-between gap-3"><b>{r.kind === "carreta" ? `${r.quantity} carreta(s) · ${brl(entryValue(r as ExtraEntry))}` : `Hora extra · ${fmtMin(declaredMinutes(r))}`}</b><span className={`text-xs font-medium ${tone}`}>{label}</span></div>
            <p className="text-slate-500">{new Date(r.work_date + "T12:00").toLocaleDateString("pt-BR")}{r.starts_at && ` · ${r.starts_at.slice(0, 5)}–${r.ends_at?.slice(0, 5) ?? ""}`}{r.reference && ` · ${r.reference}`}</p>
            <p>{r.description}</p>
            {r.decision_note && <p className="text-xs text-slate-500">Gestor: {r.decision_note}</p>}
          </li>); })}
      </ul>
    </>
  );
}
