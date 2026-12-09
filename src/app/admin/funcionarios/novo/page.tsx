import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { lookups } from "@/lib/lookups";
import { EmployeeForm } from "@/components/employee-form";

export default async function Novo() {
  const { sb, profile } = (await requireUser())!;
  if (!["superadmin", "rh"].includes(profile.role)) redirect("/admin/funcionarios");
  return (
    <div className="space-y-6">
      <Link href="/admin/funcionarios" className="muted">← Funcionários</Link>
      <h1 className="text-2xl font-semibold tracking-tight">Novo funcionário</h1>
      <EmployeeForm {...await lookups(sb)} canGrantAdmin={profile.role === "superadmin"} />
    </div>
  );
}
