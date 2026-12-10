import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { lookups } from "@/lib/lookups";
import { toggleActive } from "@/lib/employees";
import { bankBalance, fmtMin } from "@/lib/engine/journey";
import { EmployeeForm } from "@/components/employee-form";
import { AccessInvite } from "@/components/access-invite";
import { FaceEnrollCard } from "@/components/face-enroll";
import { getTemplate, signedPhoto } from "@/lib/face";
import { supabaseService } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const LABEL: Record<string, string> = { entrada: "Entrada", inicio_intervalo: "Início intervalo", fim_intervalo: "Fim intervalo", saida: "Saída", extra: "Adicional" };

export default async function Perfil({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string }> }) {
  const { id } = await params;
  const { salvo } = await searchParams;
  const { sb, profile } = (await requireUser())!;
  const isAdmin = ["superadmin", "rh"].includes(profile.role);

  const { data: e } = await sb.from("employees").select("id, user_id, full_name, registration, cpf, email, phone, job_title, department_id, manager_id, unit_id, schedule_id, admission_date, remote_allowed, external_worker, active, departments(name), units(name), work_schedules(name)").eq("id", id).maybeSingle();
  if (!e) notFound(); // RLS: inexistente ou fora do escopo do usuário

  const [recs, reqs, bank, hist, opts] = await Promise.all([
    sb.from("time_records").select("id, nsr, recorded_at, punch, origin, location_flag").eq("employee_id", id).order("recorded_at", { ascending: false }).limit(20),
    sb.from("employee_requests").select("id, kind, status, created_at").eq("employee_id", id).order("created_at", { ascending: false }).limit(10),
    sb.from("hour_bank_transactions").select("minutes, kind").eq("employee_id", id),
    isAdmin ? sb.from("audit_logs").select("id, action, data, at").eq("entity", "employees").eq("entity_id", id).order("at", { ascending: false }).limit(20) : Promise.resolve({ data: [] as { id: number; action: string; data: Record<string, { de: unknown; para: unknown }> | null; at: string }[] }),
    isAdmin ? lookups(sb) : null,
  ]);
  const svc = supabaseService();
  const face = isAdmin ? await getTemplate(svc, e.id) : null;
  const facePhoto = face ? await signedPhoto(svc, `cadastro/${e.id}.jpg`) : null;
  const { data: acc } = e.user_id && isAdmin ? await sb.from("users").select("role").eq("id", e.user_id).maybeSingle() : { data: null };
  const balance = bankBalance(bank.data ?? []);
  const rel = (x: unknown) => (x as { name: string } | null)?.name ?? "—";

  return (
    <div className="space-y-6">
      <Link href="/admin/funcionarios" className="muted">← Funcionários</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{e.full_name}</h1>
          <p className="muted">Matrícula {e.registration} · {e.job_title ?? "Sem cargo"} · {rel(e.departments)} · {rel(e.units)}</p>
        </div>
        {isAdmin && (
          <form action={toggleActive}>
            <input type="hidden" name="id" value={e.id} /><input type="hidden" name="active" value={String(!e.active)} />
            <button className={`btn ${e.active ? "bg-transparent text-bad ring-1 ring-red-200 hover:bg-red-50" : "bg-ok hover:bg-green-700"}`}>{e.active ? "Desativar" : "Reativar"}</button>
          </form>
        )}
      </header>

      {isAdmin && opts && <section id="editar" className="space-y-3"><h2 className="text-sm font-semibold">Editar dados</h2>{salvo && <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-ok dark:bg-emerald-950/30">Alterações salvas.</p>}<EmployeeForm e={e} {...opts} canGrantAdmin={profile.role === "superadmin"} /></section>}
      {isAdmin && <FaceEnrollCard id={e.id} name={e.full_name} enrolledAt={face?.enrolledAt ?? null} photo={facePhoto} />}
      {isAdmin && <AccessInvite id={e.id} phone={e.phone} role={acc?.role ?? null} canGrantAdmin={profile.role === "superadmin"} />}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Situação", e.active ? "Ativo" : "Inativo"], ["Banco de horas", fmtMin(balance)], ["Jornada", rel(e.work_schedules)], ["Admissão", new Date(e.admission_date + "T12:00").toLocaleDateString("pt-BR")]].map(([k, v]) => (
          <div key={k} className="card"><p className="muted text-xs">{k}</p><p className={`mt-1 text-lg font-semibold tabular-nums ${k === "Banco de horas" ? (balance < 0 ? "text-bad" : "text-ok") : ""}`}>{v}</p></div>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-sm font-semibold">Últimos registros</h2>
          {!recs.data?.length ? <p className="muted">Sem registros.</p> : (
            <table className="w-full text-sm"><tbody>{recs.data.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                <td className="py-2 tabular-nums">{new Date(r.recorded_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
                <td className="py-2">{LABEL[r.punch]}</td><td className="py-2 text-slate-500">{r.origin}</td>
                <td className="py-2 text-right text-xs">{r.location_flag === "fora_da_area" ? <span className="text-warn">fora da área</span> : <span className="text-slate-400">NSR {r.nsr}</span>}</td>
              </tr>))}</tbody></table>
          )}
        </section>
        <section className="card">
          <h2 className="mb-3 text-sm font-semibold">Solicitações</h2>
          {!reqs.data?.length ? <p className="muted">Nenhuma solicitação.</p> : (
            <ul className="space-y-2 text-sm">{reqs.data.map((r) => <li key={r.id} className="flex justify-between"><span>{r.kind.replaceAll("_", " ")}</span><span className="text-slate-500">{r.status.replace("_", " ")} · {new Date(r.created_at).toLocaleDateString("pt-BR")}</span></li>)}</ul>
          )}
        </section>
      </div>

      {isAdmin && opts && (
        <>
          <section className="card">
            <h2 className="mb-3 text-sm font-semibold">Histórico de alterações</h2>
            {!hist.data?.length ? <p className="muted">Sem alterações registradas.</p> : (
              <ul className="space-y-3 text-sm">{hist.data.map((h) => (
                <li key={h.id}><p className="text-xs text-slate-500">{new Date(h.at).toLocaleString("pt-BR")} · {h.action === "insert" ? "cadastro" : "alteração"}</p>
                  {h.action === "update" && <p>{Object.entries((h.data ?? {}) as Record<string, { de: unknown; para: unknown }>).map(([k, v]) => `${k}: ${String(v.de ?? "—")} → ${String(v.para ?? "—")}`).join(" · ")}</p>}</li>
              ))}</ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
