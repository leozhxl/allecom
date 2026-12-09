import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { verifyChain } from "@/lib/system";
import { ActionForm } from "@/components/action-form";

export const dynamic = "force-dynamic";
const PAGE = 50;

export default async function Auditoria({ searchParams }: { searchParams: Promise<{ entity?: string; from?: string; to?: string; p?: string }> }) {
  const sp = await searchParams;
  const { sb, profile } = (await requireUser())!;
  if (profile.role !== "superadmin") redirect("/admin");
  const page = Math.max(0, Number(sp.p ?? 0) || 0);
  let q = sb.from("audit_logs").select("id, action, entity, entity_id, data, at, users:actor(full_name)", { count: "exact" }).order("at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
  if (sp.entity) q = q.eq("entity", sp.entity);
  if (/^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "")) q = q.gte("at", `${sp.from}T00:00:00-03:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "")) q = q.lte("at", `${sp.to}T23:59:59-03:00`);
  const { data, count } = await q;
  const link = (p: number) => `?${new URLSearchParams({ ...sp, p: String(p) })}`;
  const month = new Date().toISOString().slice(0, 7);

  return (
    <div className="space-y-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Auditoria</h1><p className="muted">Registro imutável de ações: marcações, decisões, cadastros, configurações e falhas de PIN.</p></header>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="text-sm font-semibold">Integridade dos comprovantes</h2>
          <p className="text-xs text-slate-500">Recalcula o hash SHA-256 encadeado de cada comprovante e confere a ligação com o anterior.</p>
          <ActionForm action={verifyChain} submit="Verificar cadeia">{null}</ActionForm>
        </section>
        <section className="card space-y-3">
          <h2 className="text-sm font-semibold">Registros originais (base para AFD)</h2>
          <p className="text-xs text-slate-500">Exporta as marcações originais com NSR, data/hora com fuso, CPF, origem e hash. <b>Não</b> é o AFD no leiaute oficial: o arquivo oficial deve ser implementado e validado conforme o anexo técnico vigente da Portaria MTP nº 671/2021.</p>
          <form action="/api/registros" className="flex gap-2"><input type="month" name="m" defaultValue={month} className="input w-auto" aria-label="Mês" /><button className="btn">Exportar CSV</button></form>
        </section>
      </div>
      <form className="flex flex-wrap gap-2">
        <select name="entity" defaultValue={sp.entity ?? ""} className="input w-auto" aria-label="Entidade"><option value="">Todas as entidades</option>{["time_records", "employee_requests", "employees", "company_settings", "terminals"].map((e) => <option key={e}>{e}</option>)}</select>
        <input type="date" name="from" defaultValue={sp.from} className="input w-auto" aria-label="De" /><input type="date" name="to" defaultValue={sp.to} className="input w-auto" aria-label="Até" />
        <button className="btn bg-navy hover:bg-slate-800">Filtrar</button>
      </form>
      <section className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800"><tr>{["Quando", "Quem", "Ação", "Entidade", "Detalhes"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {!data?.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Nenhum evento.</td></tr>}
            {data?.map((a) => (
              <tr key={a.id} className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800">
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">{new Date(a.at).toLocaleString("pt-BR")}</td>
                <td className="px-4 py-2.5">{(a.users as unknown as { full_name: string } | null)?.full_name ?? <span className="text-slate-400">sistema/terminal</span>}</td>
                <td className="px-4 py-2.5">{a.action}</td><td className="px-4 py-2.5 text-slate-500">{a.entity}</td>
                <td className="max-w-md truncate px-4 py-2.5 font-mono text-xs text-slate-500" title={JSON.stringify(a.data)}>{a.data ? JSON.stringify(a.data) : a.entity_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {(count ?? 0) > PAGE && <nav className="flex justify-end gap-3 text-sm">{page > 0 && <Link href={link(page - 1)}>← Anterior</Link>}<span className="muted">Página {page + 1} de {Math.ceil((count ?? 0) / PAGE)}</span>{(page + 1) * PAGE < (count ?? 0) && <Link href={link(page + 1)}>Próxima →</Link>}</nav>}
    </div>
  );
}
