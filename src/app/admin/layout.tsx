import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { PanelShell } from "@/components/panel-shell";
import { ADMIN_NAV } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/roles";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  if (ctx.profile.role === "funcionario") redirect("/ponto"); // funcionário só vê as telas dele
  return <PanelShell nav={ADMIN_NAV} name={ctx.profile.full_name} role={ROLE_LABEL[ctx.profile.role] ?? ""}>{children}</PanelShell>;
}
