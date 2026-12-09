import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { PanelShell } from "@/components/panel-shell";
import { ADMIN_NAV, EMPLOYEE_NAV } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/roles";

/** Telas do próprio funcionário dentro do painel. Quem é gestor/RH/admin vê o menu completo. */
export default async function FuncLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  const nav = ctx.profile.role === "funcionario" ? EMPLOYEE_NAV : ADMIN_NAV;
  return <PanelShell nav={nav} name={ctx.profile.full_name} role={ROLE_LABEL[ctx.profile.role] ?? ""}>{children}</PanelShell>;
}
