import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { brl, declaredMinutes, entryValue, totalsApproved, type ExtraEntry } from "@/lib/engine/extras";
import { fmtMin } from "@/lib/engine/journey";
import { monthRange, validMonth } from "@/lib/mirror";
import { ExtraForm } from "@/components/extra-form";

export const dynamic = "force-dynamic";
const ST: Record<string, [string, string]> = { enviada: ["Aguardando", "text-warn"], em_analise: ["Em análise", "text-warn"], aprovada: ["Aprovado", "text-ok"], recusada: ["Recusado", "text-bad"] };

export default async function Extras({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  const month = validMonth((await searchParams).m);
  const { from, to } = monthRange(month);
  const [{ data: emp }, { data: cfg }] = await Promise.all([
    ctx.sb.from("employees").select("id").eq("user_id", ctx.profile.id).maybeSingle(),
    ctx.sb.from("company_settings").select("carreta_value").eq("company_id", ctx.profile.company_id).maybeSingle(),
  ]);
  const { data: rows } = emp ? await ctx.sb.from("extra_entries").select("id, kind, work_date, starts_at, ends_at, quantity, unit_value, reference, description, status, decision_note").eq("employee_id", emp.id).gte("work_date", from).lte("work_date", to).order("work_date", { ascending: false }) : { data: [] };
  const t = totalsApproved((rows ?? []) as ExtraEntry[]);

  return (
    <main className="mx-auto max-w-md space-y-5 p-5 pb-24">
      <Link href="/ponto" className="muted">← Voltar</Link>
      <h1 className="text-xl font-semibold">Extras e descargas</h1>
      {!emp ? <p className="muted">Cadastro de funcionário não encontrado.</p> : <>
        <ExtraForm carretaValue={Number(cfg?.carreta_value ?? 100)} />
        <section className="grid grid-cols-3 gap-2 text-center">
          {[["Carretas", String(t.carretas)], ["A receber", brl(t.valor)], ["Horas extras", fmtMin(t.minutos)]].map(([k, v]) => <div key={k} className="card p-3"><p className="text-xs text-slate-500">{k}</p><p className="font-semibold tabular-nums">{v}</p></div>)}
        </section>
        <p className="text-xs text-slate-500">Totais aprovados em {new Date(`${month}-01T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}{t.pendentes > 0 && ` · ${t.pendentes} aguardando aprovação`}.</p>
        <form className="flex gap-2"><input type="month" name="m" defaultValue={month} className="input" aria-label="Mês" /><button className="btn">Ver</button></form>
        <ul className="card divide-y divide-slate-100 p-0 dark:divide-slate-800">
          {!rows?.length && <li className="muted p-4">Nenhum lançamento neste mês.</li>}
          {rows?.map((r) => { const [label, tone] = ST[r.status] ?? [r.status, ""]; return (
            <li key={r.id} className="p-4 text-sm">
              <div className="flex justify-between"><b>{r.kind === "carreta" ? `${r.quantity} carreta(s) · ${brl(entryValue(r as ExtraEntry))}` : `Hora extra · ${fmtMin(declaredMinutes(r))}`}</b><span className={`text-xs font-medium ${tone}`}>{label}</span></div>
              <p className="text-slate-500">{new Date(r.work_date + "T12:00").toLocaleDateString("pt-BR")}{r.starts_at && ` · ${r.starts_at.slice(0, 5)}–${r.ends_at?.slice(0, 5) ?? ""}`}{r.reference && ` · ${r.reference}`}</p>
              <p>{r.description}</p>
              {r.decision_note && <p className="text-xs text-slate-500">Gestor: {r.decision_note}</p>}
            </li>); })}
        </ul>
      </>}
    </main>
  );
}
