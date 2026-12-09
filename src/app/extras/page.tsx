import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { validMonth } from "@/lib/mirror";
import { ExtrasView } from "@/components/extras-view";

export const dynamic = "force-dynamic";

export default async function Extras({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  const month = validMonth((await searchParams).m);
  const { data: emp } = await ctx.sb.from("employees").select("id").eq("user_id", ctx.profile.id).maybeSingle();
  return (
    <main className="mx-auto max-w-md space-y-5 p-5 pb-24">
      <Link href="/ponto" className="muted">← Voltar</Link>
      <h1 className="text-xl font-semibold">Carretas e horas extras</h1>
      {!emp ? <p className="muted">Cadastro de funcionário não encontrado.</p> : <ExtrasView sb={ctx.sb} employeeId={emp.id} companyId={ctx.profile.company_id} month={month} />}
    </main>
  );
}
