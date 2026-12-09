import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readDeviceSession } from "@/lib/device-session";
import { createDeviceExtra } from "@/lib/extras";
import { validMonth } from "@/lib/mirror";
import { ExtrasView } from "@/components/extras-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Carretas e horas extras · ALL.ECOMM Time" };

export default async function AppExtras({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await readDeviceSession();
  if (!ctx) redirect("/app/entrar");
  const month = validMonth((await searchParams).m);
  return (
    // .dark força o tema escuro do app nos componentes compartilhados
    <div className="dark min-h-dvh bg-ink text-cream">
      <main className="mx-auto max-w-md space-y-5 px-5 pb-24 pt-6">
        <a href="/app" className="text-sm text-white/50">← Voltar ao ponto</a>
        <h1 className="font-display text-3xl font-light">Carretas e horas extras</h1>
        <ExtrasView sb={ctx.svc} employeeId={ctx.employee.id} companyId={ctx.employee.company_id} month={month} submit={createDeviceExtra} />
      </main>
    </div>
  );
}
