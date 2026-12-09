import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { createTerminal, setTerminalActive } from "@/lib/terminal";
import { ActionForm } from "@/components/action-form";

export const dynamic = "force-dynamic";

export default async function Terminais() {
  const { sb, profile } = (await requireUser())!;
  if (profile.role !== "superadmin") redirect("/admin");
  const [t, u] = await Promise.all([
    sb.from("terminals").select("id, name, active, last_seen_at, created_at, units(name)").order("created_at"),
    sb.from("units").select("id, name").order("name"),
  ]);
  return (
    <div className="space-y-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Terminais de ponto</h1><p className="muted">Computadores ou tablets compartilhados. Abra <code>/terminal</code> no dispositivo e informe o código de ativação.</p></header>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card overflow-x-auto p-0 lg:col-span-2">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800"><tr>{["Terminal", "Unidade", "Último uso", "Situação", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {!t.data?.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Nenhum terminal.</td></tr>}
              {t.data?.map((x) => (
                <tr key={x.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="px-4 py-3 font-medium">{x.name}</td>
                  <td className="px-4 py-3">{(x.units as unknown as { name: string } | null)?.name ?? "—"}</td>
                  <td className="px-4 py-3 tabular-nums">{x.last_seen_at ? new Date(x.last_seen_at).toLocaleString("pt-BR") : "nunca"}</td>
                  <td className={`px-4 py-3 text-xs font-medium ${x.active ? "text-ok" : "text-slate-400"}`}>● {x.active ? "Ativo" : "Desativado"}</td>
                  <td className="px-4 py-3 text-right"><form action={setTerminalActive}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="active" value={String(!x.active)} /><button className={`text-xs ${x.active ? "text-bad" : "text-ok"}`}>{x.active ? "Desativar" : "Reativar"}</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card space-y-3">
          <h2 className="text-sm font-semibold">Novo terminal</h2>
          <ActionForm action={createTerminal} submit="Gerar código de ativação">
            <input name="name" required minLength={2} placeholder="Ex.: Recepção — tablet 1" className="input" aria-label="Nome" />
            <select name="unit_id" className="input" aria-label="Unidade"><option value="">Sem unidade</option>{u.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          </ActionForm>
          <p className="text-xs text-slate-500">O código aparece uma única vez. Desativar o terminal invalida o dispositivo imediatamente.</p>
        </section>
      </div>
    </div>
  );
}
