"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser, supabaseService } from "./supabase/server";
import { descriptorSchema, photoSchema, removeTemplate, saveTemplate } from "./face";
import { securityAudit } from "./secure";

async function admin() {
  const ctx = await requireUser();
  if (!ctx || !["superadmin", "rh"].includes(ctx.profile.role)) throw new Error("Sem permissão.");
  return ctx;
}
const dist = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]!) ** 2, 0));

/** Cadastro facial feito pelo RH/admin com o funcionário presente. Exige o consentimento (LGPD art. 11). */
export async function enrollFace(input: { employeeId: string; descriptors: number[][]; photo: string; consent: boolean }) {
  const ctx = await admin();
  const p = z.object({ employeeId: z.string().uuid(), descriptors: z.array(descriptorSchema).min(3).max(5), photo: photoSchema, consent: z.literal(true) }).safeParse(input);
  if (!p.success) return { error: input.consent ? "Captura inválida. Tente de novo." : "Marque que o funcionário autorizou o uso da biometria." };
  const { employeeId, descriptors, photo } = p.data;
  // As amostras precisam ser da mesma pessoa (evita cadastro com troca de rosto no meio)
  for (let i = 0; i < descriptors.length; i++) for (let j = i + 1; j < descriptors.length; j++) if (dist(descriptors[i]!, descriptors[j]!) > 0.55) return { error: "As capturas ficaram muito diferentes. Fique parado, de frente, e tente de novo." };
  const { data: e } = await ctx.sb.from("employees").select("id, company_id").eq("id", employeeId).maybeSingle();
  if (!e) return { error: "Funcionário não encontrado." };
  const svc = supabaseService();
  await saveTemplate(svc, e.id, descriptors, photo, ctx.profile.id);
  await securityAudit(svc, { company_id: e.company_id, employee_id: e.id, actor: ctx.profile.id, event: "rosto_cadastrado", data: { amostras: descriptors.length, consentimento: true } });
  revalidatePath(`/admin/funcionarios/${e.id}`);
  return { ok: true as const };
}

export async function removeFace(form: FormData) {
  const ctx = await admin();
  const id = z.string().uuid().parse(form.get("id"));
  const { data: e } = await ctx.sb.from("employees").select("id, company_id").eq("id", id).maybeSingle();
  if (!e) return;
  const svc = supabaseService();
  await removeTemplate(svc, e.id);
  await securityAudit(svc, { company_id: e.company_id, employee_id: e.id, actor: ctx.profile.id, event: "rosto_removido" });
  revalidatePath(`/admin/funcionarios/${e.id}`);
}
