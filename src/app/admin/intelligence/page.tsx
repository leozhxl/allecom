import Link from "next/link";
import { AlertTriangle, Info, OctagonAlert } from "lucide-react";
import { loadIntelligence } from "@/lib/intelligence";
import { validMonth } from "@/lib/mirror";
import { fmtMin } from "@/lib/engine/journey";
import { Assistant } from "@/components/assistant";

export const dynamic = "force-dynamic";
const SEV = { alta: [OctagonAlert, "text-bad", "border-l-bad"], media: [AlertTriangle, "text-warn", "border-l-warn"], info: [Info, "text-brand", "border-l-brand"] } as const;

export default async function Intelligence({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const month = validMonth((await searchParams).m);
  const { insights, daily, weekly, month: m } = await loadIntelligence(month);
  const block = (title: string, a: typeof daily) => (
    <div className="card"><p className="text-sm font-semibold">{title}</p>
      <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm tabular-nums"><dt className="text-slate-500">Jornadas</dt><dd>{a.jornadas}</dd><dt className="text-slate-500">Trabalhado</dt><dd>{fmtMin(a.trabalhado)}</dd><dt className="text-slate-500">Extras</dt><dd className="text-warn">{fmtMin(a.extras)}</dd><dt className="text-slate-500">Atrasos</dt><dd>{a.atrasos}</dd><dt className="text-slate-500">Incompletos</dt><dd className={a.incompletos ? "text-bad" : ""}>{a.incompletos}</dd></dl></div>
  );
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">ALL.ECOMM Intelligence</h1><p className="muted">Análises por regras auditáveis. Apenas apoio à decisão: nada é alterado, punido ou decidido automaticamente.</p></div>
        <form className="flex gap-2"><input type="month" name="m" defaultValue={month} className="input w-auto" aria-label="Mês" /><button className="btn">Ver</button></form>
      </header>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-semibold">Alertas ({insights.length})</h2>
          {!insights.length && <div className="card text-sm text-ok">Nenhum alerta para o período. Confirme que os dias foram recalculados.</div>}
          {insights.map((i) => { const [Icon, tone, border] = SEV[i.severity]; return (
            <article key={i.id} className={`card flex gap-3 border-l-4 ${border}`}>
              <Icon size={18} className={`mt-0.5 shrink-0 ${tone}`} />
              <div className="flex-1"><p className="font-medium">{i.title}</p><p className="muted">{i.detail}</p></div>
              {i.href && <Link href={i.href} className="self-center text-sm text-brand">Abrir →</Link>}
            </article>); })}
        </section>
        <section className="card space-y-3"><h2 className="text-sm font-semibold">Assistente</h2><Assistant /></section>
      </div>
      <section className="grid gap-4 sm:grid-cols-3">{block("Resumo de ontem", daily)}{block("Resumo dos últimos 7 dias", weekly)}{block("Mês selecionado", m)}</section>
    </div>
  );
}
