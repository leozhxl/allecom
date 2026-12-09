import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readDeviceSession } from "@/lib/device-session";
import { enrollmentStatus } from "@/lib/checkin";
import { Enrollment } from "@/components/enrollment";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ativar celular · ALL.ECOMM Time" };

export default async function Ativar({ searchParams }: { searchParams: Promise<{ qr?: string; de?: string }> }) {
  if (await readDeviceSession()) redirect("/app");
  const [st, sp] = await Promise.all([enrollmentStatus(), searchParams]);
  return (
    <main className="grain relative mx-auto min-h-dvh max-w-md overflow-hidden bg-ink px-8 py-10 text-cream">
      <img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="h-10 w-auto" />
      {(sp.de === "terminal" || sp.qr) && <p className="mt-8 border-l-2 border-amber-400 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">Este celular ainda não está ativado. Ative uma única vez para registrar pelo QR do terminal. Enquanto isso, use matrícula e PIN no terminal.</p>}
      <Enrollment initial={st} />
      <p className="mt-10 text-xs text-white/40"><a href="/ajuda#funcionario" className="underline underline-offset-4">Como funciona a ativação?</a></p>
    </main>
  );
}
