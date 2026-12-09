import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { ScheduleEditor } from "@/components/schedule-editor";
import { shiftMinutes, versionAt, type ScheduleRules } from "@/lib/engine/schedule";
import { fmtMin } from "@/lib/engine/journey";

export const dynamic = "force-dynamic";
const WEEK = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default async function Escala({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, profile } = (await requireUser())!;
  const { data: s } = await sb.from("work_schedules").select("id, name, kind, schedule_versions(id, valid_from, rules, created_at)").eq("id", id).maybeSingle();
  if (!s) notFound();
  const versions = (s.schedule_versions as { id: string; valid_from: string; rules: ScheduleRules; created_at: string }[]).sort((a, b) => b.valid_from.localeCompare(a.valid_from));
  const current = versionAt(versions, new Date().toISOString().slice(0, 10)) ?? versions.at(-1);

  return (
    <div className="space-y-6">
      <Link href="/admin/escalas" className="muted">← Escalas</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{s.name}</h1>
      <section className="card">
        <h2 className="mb-3 text-sm font-semibold">Versões</h2>
        <ol className="space-y-3 text-sm">
          {versions.map((v) => (
            <li key={v.id} className={v === current ? "" : "text-slate-500"}>
              <p className="font-medium">Vigente desde {new Date(v.valid_from + "T12:00").toLocaleDateString("pt-BR")}{v === current && <span className="ml-2 text-xs text-ok">● atual</span>}{v.valid_from > new Date().toISOString().slice(0, 10) && <span className="ml-2 text-xs text-brand">programada</span>}</p>
              <p className="text-xs">{v.rules.days.map((d, i) => `${v.rules.mode === "weekly" ? WEEK[i] : `D${i + 1}`} ${d ? `${d.start}–${d.end} (${fmtMin(shiftMinutes(d))})` : "folga"}`).join(" · ")}</p>
            </li>
          ))}
        </ol>
      </section>
      {["superadmin", "rh"].includes(profile.role) && current && (
        <section className="space-y-3"><h2 className="text-sm font-semibold">Alterar a partir de uma data (nova versão)</h2><ScheduleEditor id={s.id} name={s.name} kind={s.kind} rules={current.rules} /></section>
      )}
    </div>
  );
}
