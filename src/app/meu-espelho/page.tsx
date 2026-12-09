import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { buildDays, mirrorHash, monthRange, totals, validMonth } from "@/lib/mirror";
import { acknowledgeMirror } from "@/lib/closing";
import { MirrorLegend, MirrorTable } from "@/components/mirror-table";
import { MirrorHeader } from "@/components/mirror-header";
import { ActionForm } from "@/components/action-form";

export const dynamic = "force-dynamic";

export default async function MeuEspelho({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  const month = validMonth((await searchParams).m);
  const { data: emp } = await ctx.sb.from("employees").select("id").eq("user_id", ctx.profile.id).maybeSingle();
  if (!emp) return <main className="p-6"><p className="muted">Cadastro de funcionário não encontrado.</p></main>;
  const { from, to } = monthRange(month);
  const data = await buildDays(ctx.sb, emp.id, from, to);
  const hash = mirrorHash(data.days);
  const { data: ack } = await ctx.sb.from("mirror_acknowledgements").select("acknowledged_at").eq("employee_id", emp.id).eq("mirror_hash", hash).maybeSingle();

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-5 pb-24">
      <Link href="/ponto" className="muted">← Voltar</Link>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-semibold">Meu espelho de ponto</h1>
        <form className="flex gap-2"><input type="month" name="m" defaultValue={month} className="input w-auto" aria-label="Mês" /><button className="btn">Ver</button></form>
      </header>
      <section className="card space-y-5">
        <MirrorHeader emp={data.emp} month={month} t={totals(data.days)} />
        <div className="overflow-x-auto"><MirrorTable days={data.days} /></div>
        <MirrorLegend />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <a href={`/espelho/imprimir?m=${month}`} target="_blank" className="text-sm text-brand">Baixar PDF</a>
          {ack ? <p className="text-sm text-ok">Ciência registrada em {new Date(ack.acknowledged_at).toLocaleString("pt-BR")}.</p> : (
            <ActionForm action={acknowledgeMirror} submit="Confirmar ciência" className="flex items-center gap-3 space-y-0">
              <input type="hidden" name="m" value={month} /><input type="hidden" name="hash" value={hash} />
              <span className="text-xs text-slate-500">Confirma que visualizou este espelho. Discordâncias: use “Solicitar ajuste”.</span>
            </ActionForm>
          )}
        </div>
      </section>
    </main>
  );
}
