import type { Metadata } from "next";
import { supabaseService } from "@/lib/supabase/server";
import { sha } from "@/lib/secure";
import { ConfirmActivation } from "@/components/confirm-activation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirmar ativação · ALL.ECOMM Time", robots: { index: false } };

export default async function ConfirmarAtivacao({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: t } = /^[\w-]{40,60}$/.test(token)
    ? await supabaseService().from("activation_tokens").select("expires_at, used_at, attempts, purpose, employees!inner(full_name, cpf, active)").eq("token_hash", sha(token)).maybeSingle()
    : { data: null };
  const emp = t?.employees as unknown as { full_name: string; cpf: string | null; active: boolean } | undefined;
  const valid = !!t && !t.used_at && new Date(t.expires_at) > new Date() && t.attempts < 5 && emp?.active;
  const [first, ...rest] = (emp?.full_name ?? "").split(" ");
  return (
    <main className="grain relative mx-auto min-h-dvh max-w-md overflow-hidden bg-ink px-8 py-10 text-cream">
      <img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="h-10 w-auto" />
      {valid ? (
        <ConfirmActivation token={token} name={`${first} ${rest.at(-1)?.[0] ?? ""}.`} proof={emp!.cpf ? "cpf" : "matricula"} swap={t!.purpose === "troca"} expiresAt={t!.expires_at} />
      ) : (
        <section className="mt-16">
          <h1 className="font-display text-4xl font-light">QR Code inválido<br />ou expirado.</h1>
          <p className="mt-4 text-sm text-white/50">Os códigos de ativação valem por 5 minutos e só podem ser usados uma vez. Peça um novo ao RH ou volte à tela de aprovação.</p>
          <a href="/ativar" className="mt-10 flex h-12 items-center justify-center border border-white/15 text-sm">Voltar</a>
        </section>
      )}
    </main>
  );
}
