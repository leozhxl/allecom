import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { buildDays, monthRange, totals, validMonth } from "@/lib/mirror";
import { MirrorLegend, MirrorTable } from "@/components/mirror-table";
import { MirrorHeader } from "@/components/mirror-header";

export const dynamic = "force-dynamic";

/** Versão de impressão do espelho → "Salvar como PDF" no navegador. Acesso controlado por RLS. */
export default async function Imprimir({ searchParams }: { searchParams: Promise<{ e?: string; m?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  const month = validMonth(sp.m);
  let empId = sp.e;
  if (ctx.profile.role === "funcionario" || !empId) empId = (await ctx.sb.from("employees").select("id").eq("user_id", ctx.profile.id).maybeSingle()).data?.id;
  if (!empId) notFound();
  let data;
  try { data = await buildDays(ctx.sb, empId, monthRange(month).from, monthRange(month).to); } catch { notFound(); }

  return (
    <main className="mx-auto max-w-[1100px] space-y-4 bg-white p-8 text-navy print:p-0">
      <style>{`@page { size: A4 landscape; margin: 12mm } @media print { .no-print { display: none } body { background: #fff } }`}</style>
      <header className="flex items-end justify-between border-b-2 border-navy pb-3">
        <div><p className="text-xs font-semibold tracking-widest"><span className="brand-text">ALL.ECOMM</span> <span className="text-slate-400">TIME</span></p><h1 className="text-xl font-semibold">Espelho de ponto</h1></div>
        <p className="text-xs text-slate-500">Emitido em {new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
      </header>
      <MirrorHeader emp={data.emp} month={month} t={totals(data.days)} />
      <MirrorTable days={data.days} compact />
      <MirrorLegend />
      <div className="grid grid-cols-2 gap-16 pt-12 text-center text-xs">
        <div className="border-t border-slate-400 pt-1">Funcionário</div><div className="border-t border-slate-400 pt-1">Empresa</div>
      </div>
      <button className="no-print btn" id="print">Imprimir / salvar PDF</button>
      <script dangerouslySetInnerHTML={{ __html: `document.getElementById('print').onclick=()=>print();setTimeout(()=>print(),400)` }} />
    </main>
  );
}
