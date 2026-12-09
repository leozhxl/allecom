import { requireUser } from "@/lib/supabase/server";
import { buildDays, monthRange, totals, validMonth } from "@/lib/mirror";
import { MirrorLegend, MirrorTable } from "@/components/mirror-table";
import { MirrorHeader } from "@/components/mirror-header";

export const dynamic = "force-dynamic";

export default async function Espelho({ searchParams }: { searchParams: Promise<{ e?: string; m?: string }> }) {
  const sp = await searchParams;
  const { sb } = (await requireUser())!;
  const month = validMonth(sp.m);
  const { data: emps } = await sb.from("employees").select("id, full_name").order("full_name");
  const empId = emps?.find((x) => x.id === sp.e)?.id ?? emps?.[0]?.id;
  const data = empId ? await buildDays(sb, empId, monthRange(month).from, monthRange(month).to) : null;
  const ack = empId ? (await sb.from("mirror_acknowledgements").select("acknowledged_at").eq("employee_id", empId).eq("period", `${month}-01`).order("acknowledged_at", { ascending: false }).limit(1)).data?.[0] : null;
  const qs = empId ? `e=${empId}&m=${month}` : "";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Espelho de ponto</h1><p className="mt-1 max-w-2xl text-xs text-slate-500">Escolha o funcionário e o mês para ver dia a dia as marcações, horas trabalhadas, extras e faltas. Dá para imprimir ou salvar em PDF.</p></div>
        <form className="flex gap-2">
          <select name="e" defaultValue={empId} className="input w-auto" aria-label="Funcionário">{emps?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</select>
          <input type="month" name="m" defaultValue={month} className="input w-auto" aria-label="Mês" />
          <button className="btn">Ver</button>
        </form>
      </header>
      {!data ? <p className="muted">Nenhum funcionário.</p> : (
        <section className="card space-y-5">
          <MirrorHeader emp={data.emp} month={month} t={totals(data.days)} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">{ack ? `Ciência do funcionário em ${new Date(ack.acknowledged_at).toLocaleString("pt-BR")}` : "Funcionário ainda não deu ciência deste período."}</p>
            <div className="flex gap-2 text-sm">
              <a href={`/espelho/imprimir?${qs}`} target="_blank" className="btn bg-navy hover:bg-slate-800">PDF</a>
              <a href={`/api/export?type=espelho&f=xlsx&${qs}`} className="btn bg-white text-navy ring-1 ring-slate-300 hover:bg-slate-50">XLSX</a>
              <a href={`/api/export?type=espelho&f=csv&${qs}`} className="btn bg-white text-navy ring-1 ring-slate-300 hover:bg-slate-50">CSV</a>
            </div>
          </div>
          <div className="overflow-x-auto"><MirrorTable days={data.days} /></div>
          <MirrorLegend />
          {data.adjustments.length > 0 && (
            <div><h2 className="mb-2 text-sm font-semibold">Histórico de ajustes</h2>
              <ul className="space-y-1 text-sm">{data.adjustments.map((a, i) => <li key={i}><span className="text-slate-500">{new Date(a.created_at).toLocaleString("pt-BR")}</span> · {a.action === "incluir" ? `Inclusão ${a.at ? new Date(a.at).toLocaleString("pt-BR") : ""}` : "Desconsideração"} · {a.reason}</li>)}</ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
