import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { saveSettings } from "@/lib/system";
import { ActionForm } from "@/components/action-form";

export const dynamic = "force-dynamic";

export default async function Configuracoes() {
  const { sb, profile } = (await requireUser())!;
  if (profile.role !== "superadmin") redirect("/admin");
  const [{ data: s }, { data: c }] = await Promise.all([
    sb.from("company_settings").select("*").eq("company_id", profile.company_id).maybeSingle(),
    sb.from("companies").select("name, cnpj").eq("id", profile.company_id).single(),
  ]);
  const integrations = [["E-mail (Resend)", !!process.env.RESEND_API_KEY], ["WhatsApp (webhook)", !!process.env.WHATSAPP_WEBHOOK_URL], ["Agendamentos (cron)", !!process.env.CRON_SECRET], ["Terminal", !!process.env.TERMINAL_SECRET]] as const;
  return (
    <div className="space-y-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Configurações</h1><p className="muted">{c?.name}{c?.cnpj && ` · CNPJ ${c.cnpj}`} · fuso {s?.timezone ?? "America/Sao_Paulo"}</p></header>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          {!s ? <p className="muted">Configurações da empresa não inicializadas (tabela company_settings).</p> : (
            <ActionForm action={saveSettings}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="label" htmlFor="tol">Tolerância por marcação (min)</label><input id="tol" name="tolerance_minutes" type="number" min={0} max={10} defaultValue={s.tolerance_minutes} className="input" /></div>
                <div><label className="label" htmlFor="dtol">Tolerância diária (min)</label><input id="dtol" name="daily_tolerance_minutes" type="number" min={0} max={10} defaultValue={s.daily_tolerance_minutes} className="input" /></div>
                <div><label className="label" htmlFor="ret">Retenção de dados (anos)</label><input id="ret" name="retention_years" type="number" min={5} max={30} defaultValue={s.retention_years} className="input" /></div>
                <div><label className="label" htmlFor="cv">Valor por carreta descarregada (R$)</label><input id="cv" name="carreta_value" type="number" min={0} step="0.01" defaultValue={s.carreta_value ?? 100} className="input" /></div>
                <div><label className="label" htmlFor="color">Cor principal</label><input id="color" name="primary_color" type="color" defaultValue={s.primary_color ?? "#2563EB"} className="input h-10 p-1" /></div>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="geofence_enabled" defaultChecked={s.geofence_enabled} />Verificação de localização (sinaliza, nunca bloqueia)</label>
              <p className="text-xs text-slate-500">Alterações ficam registradas na auditoria. Confirme os parâmetros com a legislação e os instrumentos coletivos aplicáveis.</p>
            </ActionForm>
          )}
        </section>
        <section className="card space-y-3">
          <h2 className="text-sm font-semibold">Integrações</h2>
          <ul className="space-y-2 text-sm">{integrations.map(([n, ok]) => <li key={n} className="flex justify-between"><span>{n}</span><span className={`text-xs font-medium ${ok ? "text-ok" : "text-slate-400"}`}>● {ok ? "configurada" : "não configurada"}</span></li>)}</ul>
          <p className="text-xs text-slate-500">As chaves ficam em variáveis de ambiente do servidor (ver .env.example). Folha de pagamento: use a exportação mensal XLSX/CSV como ponto de integração.</p>
        </section>
      </div>
    </div>
  );
}
