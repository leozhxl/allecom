import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { PunchPanel } from "@/components/punch-panel";
import { expectedFor, groupJornadas, localDate, versionAt, type ScheduleRules } from "@/lib/engine/schedule";

export const dynamic = "force-dynamic";
const OFFSET = -180;

export default async function PontoPage() {
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  const now = new Date();
  // Só os registros DA PRÓPRIA pessoa (admin/RH enxergam todos pelo RLS, por isso filtramos aqui)
  const { data: emp } = await ctx.sb.from("employees").select("id, schedule_id").eq("user_id", ctx.profile.id).maybeSingle();
  if (!emp) return (
    <div className="card max-w-lg space-y-2">
      <h1 className="text-lg font-semibold">Sua conta não está ligada a um cadastro de funcionário</h1>
      <p className="muted text-sm">Para bater ponto, o seu usuário precisa estar vinculado ao seu cadastro em Funcionários. Peça ao administrador para fazer o vínculo.</p>
    </div>
  );
  const { data: records } = await ctx.sb.from("time_records").select("id, nsr, recorded_at, punch, location_flag, time_receipts(hash)").eq("employee_id", emp.id).gte("recorded_at", new Date(now.getTime() - 30 * 3600_000).toISOString()).order("recorded_at");
  // Jornada atual = mesmo agrupamento do motor (intervalo > 6h inicia nova jornada); considera turnos que viram o dia
  const all = records ?? [];
  const groups = groupJornadas(all.map((r) => new Date(r.recorded_at)), OFFSET);
  const lastKey = [...groups.keys()].at(-1);
  const lastAt = lastKey ? groups.get(lastKey)!.at(-1)! : null;
  const active = lastAt && now.getTime() - lastAt.getTime() <= 6 * 3600_000;
  const workDate = active ? lastKey! : localDate(now, OFFSET);
  const current = active ? all.filter((r) => groups.get(lastKey!)!.some((t) => t.getTime() === new Date(r.recorded_at).getTime())) : [];

  let expected = 0;
  if (emp?.schedule_id) {
    const { data: vers } = await ctx.sb.from("schedule_versions").select("valid_from, rules").eq("schedule_id", emp.schedule_id);
    const v = versionAt((vers ?? []) as { valid_from: string; rules: ScheduleRules }[], workDate);
    if (v) expected = expectedFor(v.rules, workDate, OFFSET).expectedMinutes;
  }
  return <PunchPanel name={ctx.profile.full_name.split(" ")[0]!} serverNow={now.toISOString()} records={current as never} expectedMinutes={expected} />;
}
