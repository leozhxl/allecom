import Link from "next/link";
import { Plus, Pencil } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { ImportCsv } from "@/components/import-csv";

export const dynamic = "force-dynamic";
const PAGE = 25;

export default async function Funcionarios({ searchParams }: { searchParams: Promise<{ q?: string; dep?: string; st?: string; p?: string }> }) {
  const sp = await searchParams;
  const { sb, profile } = (await requireUser())!;
  const page = Math.max(0, Number(sp.p ?? 0) || 0);
  const isAdmin = ["superadmin", "rh"].includes(profile.role);

  let q = sb.from("employees").select("id, full_name, registration, job_title, active, departments(name), manager:manager_id(full_name)", { count: "exact" }).order("full_name").range(page * PAGE, page * PAGE + PAGE - 1);
  if (sp.q) { const t = sp.q.replace(/[%,()]/g, ""); q = q.or(`full_name.ilike.%${t}%,registration.ilike.%${t}%,email.ilike.%${t}%`); }
  if (sp.dep) q = q.eq("department_id", sp.dep);
  if (sp.st !== "todos") q = q.eq("active", sp.st !== "inativos");
  const [{ data, count }, { data: deps }] = await Promise.all([q, sb.from("departments").select("id, name").order("name")]);
  const total = count ?? 0;
  const link = (p: number) => `?${new URLSearchParams({ ...sp, p: String(p) })}`;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Funcionários</h1><p className="muted">{total} encontrados</p><p className="mt-1 max-w-2xl text-xs text-slate-500">Para adicionar, toque em “Novo”: só nome, CPF e cargo. Depois ative o celular da pessoa em Dispositivos autorizados.</p></div>
        {isAdmin && <div className="flex gap-2"><ImportCsv /><Link href="/admin/funcionarios/novo" className="btn"><Plus size={16} />Novo funcionário</Link></div>}
      </header>

      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Buscar por nome, matrícula ou e-mail" className="input max-w-xs" />
        <select name="dep" defaultValue={sp.dep ?? ""} className="input w-auto"><option value="">Todos os departamentos</option>{deps?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <select name="st" defaultValue={sp.st ?? "ativos"} className="input w-auto"><option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="todos">Todos</option></select>
        <button className="btn bg-navy hover:bg-slate-800 dark:bg-slate-700">Filtrar</button>
      </form>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800"><tr>{["Nome", "Matrícula", "Cargo", "Departamento", "Gestor", "Situação", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {!data?.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Nenhum funcionário encontrado.</td></tr>}
            {data?.map((e) => (
              <tr key={e.id} className="relative cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                <td className="px-4 py-3"><Link href={`/admin/funcionarios/${e.id}`} className="font-medium after:absolute after:inset-0 hover:text-brand">{e.full_name}</Link></td>
                <td className="px-4 py-3 tabular-nums">{e.registration}</td>
                <td className="px-4 py-3">{e.job_title ?? "—"}</td>
                <td className="px-4 py-3">{(e.departments as unknown as { name: string } | null)?.name ?? "—"}</td>
                <td className="px-4 py-3">{(e.manager as unknown as { full_name: string } | null)?.full_name ?? "—"}</td>
                <td className="px-4 py-3"><span className={`text-xs font-medium ${e.active ? "text-ok" : "text-slate-400"}`}>● {e.active ? "Ativo" : "Inativo"}</span></td>
                <td className="px-4 py-3 text-right"><span className="inline-flex items-center gap-1 text-xs font-medium text-brand"><Pencil size={13} />Editar</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > PAGE && (
        <nav className="flex items-center justify-end gap-3 text-sm">
          {page > 0 && <Link href={link(page - 1)} className="hover:text-brand">← Anterior</Link>}
          <span className="muted">Página {page + 1} de {Math.ceil(total / PAGE)}</span>
          {(page + 1) * PAGE < total && <Link href={link(page + 1)} className="hover:text-brand">Próxima →</Link>}
        </nav>
      )}
    </div>
  );
}
