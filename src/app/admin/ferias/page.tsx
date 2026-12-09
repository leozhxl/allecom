import { requireUser } from "@/lib/supabase/server";
import { addLeave } from "@/lib/planning";
import { ActionForm } from "@/components/action-form";

export const dynamic = "force-dynamic";
const fmt = (d: string) => new Date(d + "T12:00").toLocaleDateString("pt-BR");
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000) + 1;

export default async function Ferias() {
  const { sb, profile } = (await requireUser())!;
  const isAdmin = ["superadmin", "rh"].includes(profile.role);
  const since = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10);
  const [v, a, e] = await Promise.all([
    sb.from("vacations").select("id, starts_on, ends_on, employees(full_name)").gte("ends_on", since).order("starts_on"),
    sb.from("absences").select("id, starts_on, ends_on, kind, employees(full_name)").gte("ends_on", since).order("starts_on"),
    sb.from("employees").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  const name = (x: unknown) => (x as { full_name: string } | null)?.full_name ?? "—";
  const sel = <select name="employee_id" required className="input" aria-label="Funcionário"><option value="">Funcionário…</option>{e.data?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</select>;
  const period = <div className="grid grid-cols-2 gap-2"><input type="date" name="starts_on" required className="input" aria-label="Início" /><input type="date" name="ends_on" required className="input" aria-label="Fim" /></div>;

  return (
    <div className="space-y-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Férias e afastamentos</h1><p className="muted">Dias de férias e afastamento zeram a jornada prevista no cálculo.</p></header>
      <div className="grid gap-4 lg:grid-cols-2">
        {[{ title: "Férias", rows: v.data ?? [], type: "vacations" }, { title: "Afastamentos", rows: a.data ?? [], type: "absences" }].map((g) => (
          <section key={g.type} className="card space-y-4">
            <h2 className="text-sm font-semibold">{g.title}</h2>
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {g.rows.length ? g.rows.map((r) => <li key={r.id} className="flex justify-between py-2"><span>{name(r.employees)}{"kind" in r && <span className="text-slate-500"> · {String(r.kind)}</span>}</span><span className="tabular-nums text-slate-500">{fmt(r.starts_on)} – {fmt(r.ends_on)} ({days(r.starts_on, r.ends_on)}d)</span></li>) : <li className="muted py-2">Nada nos últimos 90 dias ou programado.</li>}
            </ul>
            {isAdmin && (
              <ActionForm action={addLeave} submit={g.type === "vacations" ? "Programar férias" : "Registrar afastamento"}>
                <input type="hidden" name="type" value={g.type} />{sel}{period}
                {g.type === "absences" && <input name="kind" required placeholder="Tipo (ex.: licença médica, licença-paternidade)" className="input" aria-label="Tipo de afastamento" />}
              </ActionForm>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
