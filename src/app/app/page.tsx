import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readDeviceSession, readPresence } from "@/lib/device-session";
import { loadCheckin } from "@/lib/checkin-data";
import { CheckinApp } from "@/components/checkin-app";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Registrar ponto · ALL.ECOMM Time" };

export default async function AppPage({ searchParams }: { searchParams: Promise<{ qr?: string }> }) {
  const ctx = await readDeviceSession();
  if (!ctx) redirect("/app/entrar");
  const [data, presence, sp] = await Promise.all([loadCheckin(ctx), readPresence(ctx.session.id), searchParams]);
  return <CheckinApp name={ctx.employee.full_name} device={ctx.device.label} presence={presence?.termName ?? null} qrNotice={sp.qr === "expirado" || sp.qr === "invalido"} {...data} />;
}
