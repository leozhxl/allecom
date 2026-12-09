import Link from "next/link";
import { readInvite } from "@/lib/access-core";
import { AcceptInviteForm } from "@/components/accept-invite";

export const dynamic = "force-dynamic";
export const metadata = { title: "Criar senha · ALL.ECOMM Time", robots: { index: false } };

export default async function Convite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await readInvite(decodeURIComponent(token));
  return (
    <main className="dark grain flex min-h-dvh items-center justify-center bg-ink px-6 text-cream">
      <div className="w-full max-w-sm space-y-8">
        <img src="/brand/allecomm.png" alt="ALL.ECOMM" className="h-10 w-auto" />
        {inv ? (
          <>
            <div><p className="text-[10px] uppercase tracking-[0.28em] text-white/45">Primeiro acesso</p><h1 className="mt-3 font-display text-4xl leading-tight">Olá, {inv.name.split(" ")[0]}.<br /><span className="italic text-white/70">Crie sua senha.</span></h1></div>
            <AcceptInviteForm token={token} />
          </>
        ) : (
          <div className="space-y-4"><h1 className="font-display text-3xl">Link expirado ou já usado.</h1><p className="text-sm text-white/60">Peça um novo link ao administrador. Se você já criou sua senha, é só entrar.</p><Link href="/login" className="inline-block text-sm underline">Ir para o login</Link></div>
        )}
      </div>
    </main>
  );
}
