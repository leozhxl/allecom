"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "./supabase/server";

type State = { error?: string; ok?: string } | null;

export async function markRead(form: FormData) {
  const ctx = await requireUser();
  if (!ctx) return;
  const id = form.get("id");
  let q = ctx.sb.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null).eq("user_id", ctx.profile.id);
  if (id) q = q.eq("id", z.string().uuid().parse(id));
  await q;
  revalidatePath("/notificacoes");
}

export async function savePreferences(_: State, form: FormData): Promise<State> {
  const ctx = await requireUser();
  if (!ctx) return { error: "Sessão expirada." };
  const phone = String(form.get("whatsapp_phone") ?? "").replace(/\D/g, "");
  if (form.get("whatsapp") === "on" && !/^\d{12,13}$/.test(phone)) return { error: "Informe o WhatsApp com DDI e DDD (ex.: 5511999998888)." };
  const { error } = await ctx.sb.from("notification_preferences").upsert({ user_id: ctx.profile.id, in_app: form.get("in_app") === "on", email: form.get("email") === "on", whatsapp: form.get("whatsapp") === "on", whatsapp_phone: phone || null });
  if (error) return { error: "Não foi possível salvar." };
  revalidatePath("/notificacoes");
  return { ok: "Preferências salvas." };
}

export async function saveSettings(_: State, form: FormData): Promise<State> {
  const ctx = await requireUser();
  if (!ctx || ctx.profile.role !== "superadmin") return { error: "Somente o superadministrador altera configurações." };
  const p = z.object({
    primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida."),
    tolerance_minutes: z.coerce.number().int().min(0).max(10, "Tolerância por marcação: até 10 min."),
    daily_tolerance_minutes: z.coerce.number().int().min(0).max(10, "Tolerância diária: até 10 min (CLT art. 58 §1º)."),
    retention_years: z.coerce.number().int().min(5, "Retenção mínima de 5 anos.").max(30),
    carreta_value: z.coerce.number().min(0, "Valor inválido.").max(10000),
    geofence_enabled: z.preprocess((v) => v === "on", z.boolean()),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]!.message };
  const { error } = await ctx.sb.from("company_settings").update(p.data).eq("company_id", ctx.profile.company_id);
  if (error) return { error: "Não foi possível salvar." };
  revalidatePath("/admin/configuracoes");
  return { ok: "Configurações salvas. Recalcule os períodos abertos para aplicar novas tolerâncias." };
}

export async function verifyChain(_: State): Promise<State> {
  const ctx = await requireUser();
  if (!ctx || ctx.profile.role !== "superadmin") return { error: "Sem permissão." };
  const { data, error } = await ctx.sb.rpc("verify_receipt_chain").single<{ checked: number; broken: number; first_broken_nsr: number | null }>();
  if (error || !data) return { error: "Não foi possível verificar." };
  return data.broken ? { error: `${data.broken} comprovante(s) inconsistente(s) de ${data.checked}. Primeiro NSR afetado: ${data.first_broken_nsr}.` } : { ok: `Cadeia íntegra: ${data.checked} comprovante(s) verificados.` };
}
