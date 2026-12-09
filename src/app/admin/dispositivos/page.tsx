import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { decideEnrollment, revokeDevice, revokeTerminalSession } from "@/lib/checkin";
import { InviteForm } from "@/components/invite-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dispositivos autorizados · ALL.ECOMM Time" };

const EVENT: Record<string, string> = { cadastro_solicitado: "Cadastro solicitado", cadastro_aprovado: "Cadastro aprovado", cadastro_recusado: "Cadastro recusado", token_ativacao_gerado: "QR de ativação gerado", ativacao_falhou: "Falha na confirmação de identidade", dispositivo_ativado: "Dispositivo ativado", celular_trocado: "Troca de celular", dispositivo_revogado: "Dispositivo revogado", passkey_criada: "Passkey criada", login_passkey: "Entrada com passkey", sessao_encerrada: "Sessão encerrada", terminal_ativado: "Terminal ativado", terminal_revogado: "Terminal revogado", qr_lido: "QR do terminal lido", qr_expirado_lido: "QR expirado lido" };
const INC: Record<string, string> = { localizacao: "Fora da área", relogio_dispositivo: "Relógio do celular divergente", sequencia: "Sequência de marcações" };
const dt = (s: string | null) => (s ? new Date(s).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "—");
const maskCpf = (c: string) => `***.***.${c.slice(6, 9)}-${c.slice(9)}`;

export default async function Dispositivos({ searchParams }: { searchParams: Promise<{ troca?: string }> }) {
  const ctx = await requireUser();
  if (!ctx || !["superadmin", "rh"].includes(ctx.profile.role)) redirect("/admin");
  const { sb } = ctx;
  const since = new Date(Date.now() - 30 * 86400e3).toISOString();
  const [{ data: pend }, { data: devs }, { data: sess }, { data: keys }, { data: emps }, { data: tses }, { data: logs }, { data: incs }, sp] = await Promise.all([
    sb.from("device_enrollments").select("id, full_name, cpf, email, job_title, employee_id, created_at").eq("status", "pendente").order("created_at"),
    sb.from("employee_devices").select("id, employee_id, label, status, activated_at, last_seen_at, revoked_at, revoke_reason, employees(full_name, registration)").order("activated_at", { ascending: false }).limit(200),
    sb.from("employee_sessions").select("device_id, expires_at").is("revoked_at", null).gt("expires_at", new Date().toISOString()),
    sb.from("passkey_credentials").select("device_id").is("revoked_at", null),
    sb.from("employees").select("id, full_name, registration").eq("active", true).order("full_name"),
    sb.from("terminal_sessions").select("id, created_at, last_seen_at, revoked_at, user_agent, terminals(name)").order("created_at", { ascending: false }).limit(50),
    sb.from("security_audit_logs").select("id, event, at, ip, employees(full_name), terminals(name), data").order("at", { ascending: false }).limit(60),
    sb.from("time_records").select("id, recorded_at, punch, inconsistencies, employees(full_name)").neq("inconsistencies", "{}").gte("recorded_at", since).order("recorded_at", { ascending: false }).limit(50),
    searchParams,
  ]);
  const active = new Set((sess ?? []).map((s) => s.device_id));
  const withKey = new Set((keys ?? []).map((k) => k.device_id));
  const one = <T,>(v: unknown) => v as T | null;
  const th = "px-3 py-2 text-left text-xs font-medium text-slate-500";
  const td = "px-3 py-2 text-sm";

  return (
    <div className="space-y-8">
      <div><h1 className="text-2xl font-semibold tracking-tight">Dispositivos autorizados</h1><p className="muted">Smart Check-in: celulares vinculados, sessões, terminais com QR dinâmico e histórico de segurança.</p></div>

      {(pend?.length ?? 0) > 0 && (
        <section className="card space-y-3">
          <h2 className="text-sm font-semibold">Pedidos de ativação aguardando aprovação ({pend!.length})</h2>
          <p className="muted text-xs">Confira a identidade antes de aprovar. Se o CPF não estiver cadastrado, a aprovação cria o funcionário com o cadastro simples.</p>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {pend!.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center gap-4 py-3">
                <div className="min-w-60 flex-1"><p className="font-medium">{e.full_name}</p><p className="text-xs text-slate-500">CPF {maskCpf(e.cpf)} · {e.email ?? "sem e-mail"} · {e.job_title ?? "cargo não informado"} · {e.employee_id ? "cadastro encontrado" : "novo funcionário"} · {dt(e.created_at)}</p></div>
                <form action={decideEnrollment}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="decision" value="aprovado" /><button className="btn">Aprovar</button></form>
                <form action={decideEnrollment} className="flex gap-2"><input type="hidden" name="id" value={e.id} /><input type="hidden" name="decision" value="recusado" /><input name="note" placeholder="Motivo (opcional)" className="input w-48" /><button className="rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">Recusar</button></form>
              </div>
            ))}
          </div>
        </section>
      )}

      <section id="convite" className="card space-y-3">
        <h2 className="text-sm font-semibold">Convite individual / troca de celular</h2>
        <p className="muted text-xs">Gera um QR exclusivo, de uso único, válido por 5 minutos. O funcionário lê com o celular e confirma o CPF. Na troca, o celular anterior é desconectado no momento da nova ativação.</p>
        <InviteForm employees={(emps ?? []).map((e) => ({ id: e.id, name: `${e.full_name} · ${e.registration}` }))} preset={sp.troca} />
      </section>

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-5 text-sm font-semibold">Celulares vinculados</h2>
        <table className="mt-3 w-full min-w-[860px]">
          <thead className="border-y border-slate-200 dark:border-slate-800"><tr><th className={th}>Funcionário</th><th className={th}>Dispositivo</th><th className={th}>Ativação</th><th className={th}>Último acesso</th><th className={th}>Sessão</th><th className={th}>Passkey</th><th className={th} /></tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(devs ?? []).length === 0 && <tr><td colSpan={7} className={`${td} text-slate-500`}>Nenhum celular vinculado ainda.</td></tr>}
            {(devs ?? []).map((d) => {
              const e = one<{ full_name: string; registration: string }>(d.employees);
              const st = d.status === "revogado" ? { t: `Revogado ${dt(d.revoked_at)}`, c: "text-bad" } : active.has(d.id) ? { t: "Ativa", c: "text-ok" } : { t: "Sem sessão (entrar com passkey)", c: "text-warn" };
              return (
                <tr key={d.id}>
                  <td className={td}>{e?.full_name}<span className="block text-xs text-slate-500">{e?.registration}</span></td>
                  <td className={td}>{d.label}</td>
                  <td className={td}>{dt(d.activated_at)}</td>
                  <td className={td}>{dt(d.last_seen_at)}</td>
                  <td className={`${td} ${st.c}`}>{st.t}{d.revoke_reason && <span className="block text-xs text-slate-500">{d.revoke_reason.replaceAll("_", " ")}</span>}</td>
                  <td className={td}>{withKey.has(d.id) ? "Sim" : "Não"}</td>
                  <td className={`${td} whitespace-nowrap text-right`}>{d.status === "ativo" && <><a href={`?troca=${d.employee_id}#convite`} className="mr-3 text-brand hover:underline">Trocar celular</a><form action={revokeDevice} className="inline"><input type="hidden" name="id" value={d.id} /><button className="text-bad hover:underline">Revogar</button></form></>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-5 text-sm font-semibold">Telas de terminal (QR dinâmico)</h2>
        <table className="mt-3 w-full min-w-[640px]">
          <thead className="border-y border-slate-200 dark:border-slate-800"><tr><th className={th}>Terminal</th><th className={th}>Ativada em</th><th className={th}>Último sinal</th><th className={th}>Situação</th><th className={th} /></tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(tses ?? []).length === 0 && <tr><td colSpan={5} className={`${td} text-slate-500`}>Nenhuma tela ativada. Cadastre em Sistema → Terminais e abra /terminal no tablet ou TV.</td></tr>}
            {(tses ?? []).map((s) => {
              const online = s.last_seen_at && Date.now() - new Date(s.last_seen_at).getTime() < 90_000;
              return (
                <tr key={s.id}>
                  <td className={td}>{one<{ name: string }>(s.terminals)?.name}</td><td className={td}>{dt(s.created_at)}</td><td className={td}>{dt(s.last_seen_at)}</td>
                  <td className={`${td} ${s.revoked_at ? "text-bad" : online ? "text-ok" : "text-slate-500"}`}>{s.revoked_at ? "Revogada" : online ? "Online" : "Offline"}</td>
                  <td className={`${td} text-right`}>{!s.revoked_at && <form action={revokeTerminalSession}><input type="hidden" name="id" value={s.id} /><button className="text-bad hover:underline">Revogar</button></form>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2 className="text-sm font-semibold">Marcações sinalizadas para análise (30 dias)</h2>
        <p className="muted mt-1 text-xs">A marcação foi preservada; a divergência apenas aguarda análise. Ajustes seguem pelo fluxo de solicitações.</p>
        <ul className="mt-3 divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {(incs ?? []).length === 0 && <li className="py-2 text-slate-500">Nenhuma inconsistência.</li>}
          {(incs ?? []).map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{one<{ full_name: string }>(r.employees)?.full_name} · {r.punch.replaceAll("_", " ")} · {dt(r.recorded_at)}</span><span className="text-warn">{(r.inconsistencies as string[]).map((i) => INC[i] ?? i).join(", ")}</span></li>)}
        </ul>
      </section>

      <section className="card">
        <h2 className="text-sm font-semibold">Histórico de ativações e segurança</h2>
        <ul className="mt-3 divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {(logs ?? []).length === 0 && <li className="py-2 text-slate-500">Sem eventos.</li>}
          {(logs ?? []).map((l) => <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2"><span><span className="font-medium">{EVENT[l.event] ?? l.event}</span>{one<{ full_name: string }>(l.employees) && ` · ${one<{ full_name: string }>(l.employees)!.full_name}`}{one<{ name: string }>(l.terminals) && ` · ${one<{ name: string }>(l.terminals)!.name}`}{typeof (l.data as { aparelho?: string })?.aparelho === "string" && ` · ${(l.data as { aparelho: string }).aparelho}`}</span><span className="text-xs text-slate-500">{dt(l.at)}{l.ip ? ` · IP ${l.ip}` : ""}</span></li>)}
        </ul>
      </section>
    </div>
  );
}
