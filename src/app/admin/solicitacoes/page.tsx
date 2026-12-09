import { requireUser } from "@/lib/supabase/server";
import { decideRequest } from "@/lib/actions";

export const dynamic = "force-dynamic";

export default async function Solicitacoes() {
  const { sb } = (await requireUser())!;
  const { data } = await sb.from("employee_requests").select("id, kind, status, reason, created_at, employees(full_name, registration)").order("created_at", { ascending: false }).limit(100);
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight">Solicitações</h1><p className="mt-1 max-w-2xl text-xs text-slate-500">Pedidos dos funcionários (ponto esquecido, correção, atestado, folga). Ao aprovar, o ajuste vira um novo registro: o original nunca é apagado.</p></div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800"><tr>{["Funcionário", "Tipo", "Motivo", "Enviada", "Situação", "Decisão"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {!data?.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">Nenhuma solicitação.</td></tr>}
            {data?.map((r) => {
              const e = r.employees as unknown as { full_name: string; registration: string } | null;
              const open = r.status === "enviada" || r.status === "em_analise";
              return (
                <tr key={r.id} className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800">
                  <td className="px-4 py-3"><p className="font-medium">{e?.full_name}</p><p className="text-xs text-slate-500">{e?.registration}</p></td>
                  <td className="px-4 py-3">{r.kind.replaceAll("_", " ")}</td>
                  <td className="max-w-xs px-4 py-3 text-slate-600 dark:text-slate-400">{r.reason}</td>
                  <td className="px-4 py-3 tabular-nums">{new Date(r.created_at).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-3">{r.status.replace("_", " ")}</td>
                  <td className="px-4 py-3">{open ? (
                    <form action={decideRequest} className="flex min-w-64 flex-col gap-2">
                      <input type="hidden" name="id" value={r.id} />
                      <input name="justification" required minLength={5} placeholder="Justificativa obrigatória" className="input" />
                      <div className="flex gap-2"><button name="decision" value="aprovada" className="btn flex-1 bg-ok hover:bg-green-700">Aprovar</button><button name="decision" value="recusada" className="btn flex-1 bg-bad hover:bg-red-700">Recusar</button></div>
                    </form>) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
