import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readTerminalSession } from "@/lib/terminal-session";
import { TerminalScreen } from "@/components/terminal-screen";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Terminal · ALL.ECOMM Time" };

export default async function TerminalPage() {
  const ctx = await readTerminalSession();
  if (!ctx) redirect("/terminal/ativar");
  return <TerminalScreen serverNow={new Date().toISOString()} name={ctx.terminal.name} unit={ctx.terminal.unit} />;
}
