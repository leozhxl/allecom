import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { readDeviceSession } from "@/lib/device-session";
import { PrintButton } from "@/components/print-button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Comprovante · ALL.ECOMM Time" };
const LABEL: Record<string, string> = { entrada: "Entrada", inicio_intervalo: "Início do intervalo", fim_intervalo: "Retorno do intervalo", saida: "Saída", extra: "Registro adicional" };

export default async function Comprovante({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await readDeviceSession();
  if (!ctx) redirect("/app/entrar");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  // Somente comprovantes do funcionário da sessão
  const { data: r } = await ctx.svc.from("time_records").select("id, nsr, recorded_at, timezone, punch, origin, location_flag, inconsistencies, terminals(name), time_receipts(hash, prev_hash, issued_at), companies(name, cnpj)").eq("id", id).eq("employee_id", ctx.employee.id).maybeSingle();
  if (!r) notFound();
  const rc = r.time_receipts as unknown as { hash: string; prev_hash: string | null; issued_at: string } | null;
  const co = r.companies as unknown as { name: string; cnpj: string | null } | null;
  const term = r.terminals as unknown as { name: string } | null;
  const at = new Date(r.recorded_at);
  const row = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-4 border-b border-white/[0.06] py-3 text-sm"><dt className="text-white/45">{k}</dt><dd className="text-right text-white/90">{v}</dd></div>;
  return (
    <main className="mx-auto min-h-dvh max-w-md bg-ink px-6 py-8 text-cream print:bg-white print:text-black">
      <a href="/app" className="text-xs text-white/45 print:hidden">← Voltar</a>
      <img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="mt-6 h-10 w-auto" />
      <p className="mt-8 text-[10px] uppercase tracking-[0.32em] text-white/45">Comprovante de registro de ponto</p>
      <h1 className="mt-2 font-display text-3xl font-light">{LABEL[r.punch]}</h1>
      <p className="mt-2 text-5xl font-extralight tabular-nums">{at.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
      <dl className="mt-8">
        {row("Empregador", `${co?.name ?? ""}${co?.cnpj ? ` · CNPJ ${co.cnpj}` : ""}`)}
        {row("Trabalhador", ctx.employee.full_name)}
        {row("Data", at.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }))}
        {row("Fuso", r.timezone)}
        {row("NSR", r.nsr)}
        {row("Origem", `${r.origin === "mobile" ? "Celular" : r.origin === "terminal" ? "Terminal" : "Web"}${term ? ` · presença no terminal ${term.name}` : ""}`)}
        {row("Localização", r.location_flag === "ok" ? "Dentro da área" : r.location_flag === "fora_da_area" ? "Fora da área (sinalizado)" : "Não informada")}
        {r.inconsistencies.length > 0 && row("Em análise", r.inconsistencies.join(", "))}
      </dl>
      <p className="mt-6 text-[10px] uppercase tracking-[0.24em] text-white/40">Assinatura (SHA-256)</p>
      <p className="mt-1 break-all font-mono text-[11px] text-white/70">{rc?.hash}</p>
      <p className="mt-3 text-[10px] uppercase tracking-[0.24em] text-white/40">Registro anterior na cadeia</p>
      <p className="mt-1 break-all font-mono text-[11px] text-white/40">{rc?.prev_hash ?? "—"}</p>
      <p className="mt-8 text-[11px] text-white/35">Horário definido pelo servidor no momento da confirmação. Registros originais são imutáveis; ajustes geram novos registros auditáveis.</p>
      <div className="mt-6 print:hidden"><PrintButton /></div>
    </main>
  );
}
