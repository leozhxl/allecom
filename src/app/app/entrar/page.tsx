import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readDeviceSession } from "@/lib/device-session";
import { PasskeyLogin } from "@/components/passkey-login";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Entrar · ALL.ECOMM Time" };

export default async function Entrar() {
  if (await readDeviceSession()) redirect("/app");
  return (
    <main className="grain relative mx-auto flex min-h-dvh max-w-md flex-col justify-between overflow-hidden bg-ink px-8 py-10 text-cream">
      <img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="h-10 w-auto self-start" />
      <section>
        <p className="text-[10px] uppercase tracking-[0.32em] text-white/45">Smart Check-in</p>
        <h1 className="mt-4 font-display text-[2.6rem] font-light leading-[1.05]">Seu ponto,<br />em segundos.</h1>
        <p className="mt-4 text-sm text-white/50">Entre com a passkey deste celular. Se ainda não ativou, faça a ativação uma única vez.</p>
        <div className="mt-10 space-y-3">
          <PasskeyLogin />
          <a href="/ativar" className="flex h-14 items-center justify-center border border-white/15 text-sm text-white/85">Ativar este celular</a>
        </div>
      </section>
      <footer className="space-y-2 text-xs text-white/40">
        <p>Sem celular? Use o terminal da empresa com matrícula e PIN.</p>
        <p><a href="/login" className="underline underline-offset-4">Entrar com matrícula e senha</a> · <a href="/ajuda#funcionario" className="underline underline-offset-4">Como funciona?</a></p>
      </footer>
    </main>
  );
}
