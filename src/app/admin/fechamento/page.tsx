import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { closingStatus, validMonth } from "@/lib/mirror";
import { closeMonth, closingPendencies, reopenMonth } from "@/lib/closing";
import { ActionForm } from "@/components/action-form";

export const dynamic = "force-dynamic";
const STATUS: Record<string, [string, string]> = { fechado: ["Fechado", "text-ok"], reaberto: ["Reaberto", "text-warn"] };

export default async function Fechamento({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const sp = await searchParams;
  const { sb, profile } = (await requireUser())!;
  const def = new Date(); def.setMonth(def.getMonth() - 1);
  const month = sp.m ? validMonth(sp.m) : def.toISOString().slice(0, 7);
  const [{ current, history }, pend] = await Promise.all([closingStatus(sb, `${month}-01`), closingPendencies(month)]);
  const isAdmin = ["superadmin", "rh"].includes(profile.role);
  const [label, tone] = current ? STATUS[current.status] ?? ["Aberto", ""] : ["Aberto", ""];
  const total = pend.incomplete.length + pend.requests.length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Fechamento mensal</h1><p className="mt-1 max-w-2xl text-xs text-slate-500">Depois de conferir o mês, feche para travar os cálculos. Se precisar mudar algo, reabra: cada fechamento fica guardado como uma versão.</p><p className="muted">{new Date(`${month}-01T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })} · <b className={tone}>{label}</b>{current && ` · versão ${current.version}`}</p></div>
        <form className="flex gap-2"><input type="month" name="m" defaultValue={month} className="input w-auto" aria-label="Mês" /><button className="btn">Ver</button></form>
      </header>

      <ol className="flex gap-2 text-xs">{["1. Recalcular período", "2. Revisar pendências", "3. Fechar", "4. Reabrir só com justificativa"].map((s) => <li key={s} className="rounded-md bg-white px-3 py-1.5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">{s}</li>)}</ol>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold">Pendências ({total})</h2>
          {total === 0 && pend.locationFlags === 0 ? <p className="text-sm text-ok">Nenhuma pendência encontrada nos resumos. Confirme que o período foi recalculado.</p> : (
            <div className="space-y-4 text-sm">
              {pend.requests.length > 0 && <div><p className="font-medium">Solicitações aguardando decisão</p><ul className="mt-1 text-slate-600 dark:text-slate-400">{pend.requests.slice(0, 10).map((r) => <li key={r.id}>{r.name} · {r.kind.replaceAll("_", " ")}</li>)}</ul><Link href="/admin/solicitacoes" className="text-xs text-brand">Analisar →</Link></div>}
              {pend.incomplete.length > 0 && <div><p className="font-medium">Dias com registro incompleto</p><ul className="mt-1 columns-2 text-slate-600 dark:text-slate-400">{pend.incomplete.slice(0, 30).map((x, i) => <li key={i}>{new Date(x.date + "T12:00").toLocaleDateString("pt-BR")} · {x.name}</li>)}</ul>{pend.incomplete.length > 30 && <p className="text-xs text-slate-500">+{pend.incomplete.length - 30}</p>}</div>}
              {pend.locationFlags > 0 && <p className="text-warn">{pend.locationFlags} marcação(ões) fora da área autorizada para análise (não impedem o fechamento).</p>}
            </div>
          )}
        </section>
        {isAdmin && (
          <section className="card space-y-3">
            {current?.status === "fechado" ? (
              <><h2 className="text-sm font-semibold">Reabrir mês</h2>
                <ActionForm action={reopenMonth} submit="Reabrir"><input type="hidden" name="m" value={month} /><textarea name="justification" required minLength={10} rows={3} placeholder="Justificativa obrigatória" className="input" aria-label="Justificativa" /></ActionForm></>
            ) : (
              <><h2 className="text-sm font-semibold">Fechar mês</h2>
                <p className="text-xs text-slate-500">Grava uma versão imutável com os totais. Depois de fechado, nenhum recálculo ou lançamento no banco de horas é aceito para o período.</p>
                <ActionForm action={closeMonth} submit="Fechar mês"><input type="hidden" name="m" value={month} /><textarea name="justification" rows={3} placeholder={total ? "Justificativa obrigatória para fechar com pendências" : "Observação (opcional)"} className="input" aria-label="Justificativa" /></ActionForm></>
            )}
          </section>
        )}
      </div>

      <section className="card">
        <h2 className="mb-3 text-sm font-semibold">Histórico de versões</h2>
        {!history.length ? <p className="muted">Mês nunca fechado.</p> : (
          <ul className="space-y-2 text-sm">{history.map((h) => <li key={h.version}><b>v{h.version}</b> · <span className={STATUS[h.status]?.[1]}>{STATUS[h.status]?.[0] ?? h.status}</span> · {h.decided_at && new Date(h.decided_at).toLocaleString("pt-BR")} · {(h.users as unknown as { full_name: string } | null)?.full_name}{h.justification && <span className="text-slate-500"> — {h.justification}</span>}</li>)}</ul>
        )}
      </section>
    </div>
  );
}
