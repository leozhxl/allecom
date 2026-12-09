import { requireUser } from "@/lib/supabase/server";
import { saveLocation, saveOrg } from "@/lib/planning";
import { ActionForm } from "@/components/action-form";

export const dynamic = "force-dynamic";

export default async function Estrutura() {
  const { sb, profile } = (await requireUser())!;
  const isAdmin = ["superadmin", "rh"].includes(profile.role);
  const [d, u, l] = await Promise.all([
    sb.from("departments").select("id, name").order("name"),
    sb.from("units").select("id, name, address").order("name"),
    sb.from("authorized_locations").select("id, name, lat, lng, radius_m, units(name)").order("name"),
  ]);
  return (
    <div className="space-y-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Departamentos, unidades e locais</h1><p className="muted">Estrutura usada no cadastro, nos filtros e na verificação de localização.</p></header>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card space-y-4">
          <h2 className="text-sm font-semibold">Departamentos</h2>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">{d.data?.length ? d.data.map((x) => <li key={x.id} className="py-2">{x.name}</li>) : <li className="muted py-2">Nenhum departamento.</li>}</ul>
          {isAdmin && <ActionForm action={saveOrg} submit="Adicionar"><input type="hidden" name="table" value="departments" /><input name="name" required minLength={2} placeholder="Nome do departamento" className="input" aria-label="Nome do departamento" /></ActionForm>}
        </section>
        <section className="card space-y-4">
          <h2 className="text-sm font-semibold">Unidades</h2>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">{u.data?.length ? u.data.map((x) => <li key={x.id} className="py-2"><p>{x.name}</p>{x.address && <p className="text-xs text-slate-500">{x.address}</p>}</li>) : <li className="muted py-2">Nenhuma unidade.</li>}</ul>
          {isAdmin && <ActionForm action={saveOrg} submit="Adicionar"><input type="hidden" name="table" value="units" /><input name="name" required minLength={2} placeholder="Nome da unidade" className="input" aria-label="Nome da unidade" /><input name="address" placeholder="Endereço" className="input" aria-label="Endereço" /></ActionForm>}
        </section>
        <section className="card space-y-4">
          <h2 className="text-sm font-semibold">Locais autorizados</h2>
          <p className="muted text-xs">Marcações fora do raio são aceitas e apenas sinalizadas para análise.</p>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">{l.data?.length ? l.data.map((x) => <li key={x.id} className="py-2"><p>{x.name} · {x.radius_m} m</p><p className="text-xs tabular-nums text-slate-500">{x.lat.toFixed(5)}, {x.lng.toFixed(5)}</p></li>) : <li className="muted py-2">Nenhum local.</li>}</ul>
          {isAdmin && (
            <ActionForm action={saveLocation} submit="Adicionar">
              <input name="name" required placeholder="Nome do local" className="input" aria-label="Nome do local" />
              <select name="unit_id" className="input" aria-label="Unidade"><option value="">Sem unidade</option>{u.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              <div className="grid grid-cols-3 gap-2"><input name="lat" required inputMode="decimal" placeholder="Latitude" className="input" aria-label="Latitude" /><input name="lng" required inputMode="decimal" placeholder="Longitude" className="input" aria-label="Longitude" /><input name="radius_m" required defaultValue={150} inputMode="numeric" className="input" aria-label="Raio em metros" /></div>
            </ActionForm>
          )}
        </section>
      </div>
    </div>
  );
}
