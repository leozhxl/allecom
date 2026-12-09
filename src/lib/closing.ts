"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "./supabase/server";
import { buildDays, closingStatus, mirrorHash, monthRange } from "./mirror";
import { summaryReport } from "./reports";

type State = { error?: string; ok?: string } | null;
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido.");

/** Pendências que impedem um fechamento limpo. */
export async function closingPendencies(m: string) {
  const ctx = await requireUser();
  if (!ctx) throw new Error("Sessão expirada.");
  const { from, to } = monthRange(m);
  const [inc, reqs, loc] = await Promise.all([
    ctx.sb.from("attendance_summaries").select("work_date, employees(full_name)").eq("incomplete", true).gte("work_date", from).lte("work_date", to).order("work_date"),
    ctx.sb.from("employee_requests").select("id, kind, created_at, employees(full_name)").in("status", ["enviada", "em_analise"]).lte("created_at", `${to}T23:59:59-03:00`),
    ctx.sb.from("time_records").select("id", { count: "exact", head: true }).eq("location_flag", "fora_da_area").gte("recorded_at", `${from}T00:00:00-03:00`).lte("recorded_at", `${to}T23:59:59-03:00`),
  ]);
  const name = (x: unknown) => (x as { full_name: string } | null)?.full_name ?? "—";
  return {
    incomplete: (inc.data ?? []).map((x) => ({ date: x.work_date, name: name(x.employees) })),
    requests: (reqs.data ?? []).map((x) => ({ id: x.id, kind: x.kind, name: name(x.employees) })),
    locationFlags: loc.count ?? 0,
  };
}

export async function closeMonth(_: State, form: FormData): Promise<State> {
  const ctx = await requireUser();
  if (!ctx || !["superadmin", "rh"].includes(ctx.profile.role)) return { error: "Sem permissão." };
  const p = z.object({ m: month, justification: z.string().trim() }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]!.message };
  const period = `${p.data.m}-01`;
  if (p.data.m >= new Date().toISOString().slice(0, 7)) return { error: "Só é possível fechar meses encerrados." };
  const { current } = await closingStatus(ctx.sb, period);
  if (current?.status === "fechado") return { error: "Este mês já está fechado." };
  const pend = await closingPendencies(p.data.m);
  const hasPend = pend.incomplete.length + pend.requests.length > 0;
  if (hasPend && p.data.justification.length < 10) return { error: "Há pendências. Resolva-as ou informe uma justificativa (mín. 10 caracteres) para fechar mesmo assim." };

  // Snapshot imutável dos totais na versão do fechamento
  const rows = await summaryReport(ctx.sb, p.data.m);
  const { error } = await ctx.sb.from("monthly_closings").insert({
    company_id: ctx.profile.company_id, period, version: (current?.version ?? 0) + 1, status: "fechado",
    justification: p.data.justification || null, decided_by: ctx.profile.id, decided_at: new Date().toISOString(),
    snapshot: { rows, pendencies: { incomplete: pend.incomplete.length, requests: pend.requests.length } },
  });
  if (error) return { error: "Não foi possível fechar. Tente novamente." };
  revalidatePath("/admin/fechamento");
  return { ok: `Mês ${p.data.m} fechado (versão ${(current?.version ?? 0) + 1}).` };
}

export async function reopenMonth(_: State, form: FormData): Promise<State> {
  const ctx = await requireUser();
  if (!ctx || !["superadmin", "rh"].includes(ctx.profile.role)) return { error: "Sem permissão." };
  const p = z.object({ m: month, justification: z.string().trim().min(10, "Justifique a reabertura (mín. 10 caracteres).") }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]!.message };
  const period = `${p.data.m}-01`;
  const { current } = await closingStatus(ctx.sb, period);
  if (current?.status !== "fechado") return { error: "O mês não está fechado." };
  const { error } = await ctx.sb.from("monthly_closings").insert({ company_id: ctx.profile.company_id, period, version: current.version + 1, status: "reaberto", justification: p.data.justification, decided_by: ctx.profile.id, decided_at: new Date().toISOString() });
  if (error) return { error: "Não foi possível reabrir." };
  revalidatePath("/admin/fechamento");
  return { ok: "Mês reaberto. Recalcule e feche novamente após os ajustes." };
}

/** Ciência do funcionário sobre o espelho exibido (hash do conteúdo). */
export async function acknowledgeMirror(_: State, form: FormData): Promise<State> {
  const ctx = await requireUser();
  if (!ctx) return { error: "Sessão expirada." };
  const p = month.safeParse(form.get("m"));
  if (!p.success) return { error: "Mês inválido." };
  const { data: emp } = await ctx.sb.from("employees").select("id").eq("user_id", ctx.profile.id).single();
  if (!emp) return { error: "Cadastro não encontrado." };
  const { from, to } = monthRange(p.data);
  const { days } = await buildDays(ctx.sb, emp.id, from, to);
  const hash = mirrorHash(days);
  if (hash !== form.get("hash")) return { error: "O espelho mudou desde que você abriu a página. Recarregue e confira novamente." };
  const { error } = await ctx.sb.from("mirror_acknowledgements").insert({ employee_id: emp.id, period: from, mirror_hash: hash });
  if (error && error.code !== "23505") return { error: "Não foi possível registrar a ciência." };
  revalidatePath("/meu-espelho");
  return { ok: "Ciência registrada." };
}
