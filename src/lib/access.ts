"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, supabaseServer, supabaseService } from "./supabase/server";
import { newToken, onlyDigits, reqMeta, securityAudit, sign } from "./secure";
import { readInvite } from "./access-core";

const ROLES = ["funcionario", "gestor", "rh", "superadmin"] as const;

/** Telefone em formato internacional para o wa.me (assume Brasil quando vier sem DDI). */
const waPhone = (p: string) => { const d = onlyDigits(p); return d.length <= 11 ? `55${d}` : d; };

/**
 * Gera o link de acesso ao painel para mandar pelo WhatsApp.
 * Não usa e-mail: se o funcionário não tiver, a conta recebe um e-mail interno que nunca recebe mensagens.
 * O link vale 72h e uma única vez (fica inválido assim que a senha é criada).
 */
export async function createAccessInvite(_: unknown, form: FormData) {
  const ctx = await requireUser();
  if (!ctx || !["superadmin", "rh"].includes(ctx.profile.role)) return { error: "Sem permissão." };
  const p = z.object({ id: z.string().uuid(), role: z.enum(ROLES), phone: z.string().trim() }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Dados inválidos." };
  const { id, role } = p.data;
  if (ctx.profile.role !== "superadmin" && (role === "rh" || role === "superadmin")) return { error: "Somente o superadministrador concede perfis administrativos." };
  const phone = onlyDigits(p.data.phone);
  if (phone.length < 10) return { error: "Informe o celular com DDD (WhatsApp)." };

  const svc = supabaseService();
  const { data: e } = await ctx.sb.from("employees").select("id, company_id, full_name, email, user_id").eq("id", id).maybeSingle();
  if (!e) return { error: "Funcionário não encontrado." };
  await ctx.sb.from("employees").update({ phone: p.data.phone }).eq("id", id);

  let uid = e.user_id as string | null;
  if (!uid) {
    const email = e.email || `acesso-${e.id}@sem-email.allecom.app`;
    const { data, error } = await svc.auth.admin.createUser({ email, password: newToken(24), email_confirm: true });
    if (error || !data.user) return { error: error?.message.includes("registered") ? "Esse e-mail já tem uma conta. Remova o e-mail do cadastro ou use outro." : "Não foi possível criar o acesso." };
    uid = data.user.id;
    await svc.from("users").insert({ id: uid, company_id: e.company_id, role, full_name: e.full_name, email });
    await svc.from("employees").update({ user_id: uid }).eq("id", e.id);
  } else {
    await svc.from("users").update({ role }).eq("id", uid).eq("company_id", ctx.profile.company_id);
  }
  const { data: au } = await svc.auth.admin.getUserById(uid);
  if (!au.user) return { error: "Não foi possível criar o acesso." };

  const token = sign({ k: "acesso", uid, u: au.user.updated_at, exp: Date.now() + 72 * 3600e3 });
  const { origin } = await reqMeta();
  const link = `${origin}/convite/${token}`;
  const nome = e.full_name.split(" ")[0];
  const text = `Olá, ${nome}! Seu acesso ao ALL.ECOMM Time está pronto.\n\nToque no link para criar sua senha (vale por 72 horas e só uma vez):\n${link}\n\nDepois, entre em ${origin}/login com seu celular e a senha.`;
  await securityAudit(svc, { company_id: e.company_id, employee_id: e.id, actor: ctx.profile.id, event: "convite_acesso_whatsapp", data: { role } });
  revalidatePath(`/admin/funcionarios/${id}`);
  return { ok: true as const, link, wa: `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}` };
}

export async function acceptInvite(_: unknown, form: FormData) {
  const pass = form.get("password")?.toString() ?? "";
  if (pass.length < 8) return { error: "A senha precisa ter ao menos 8 caracteres." };
  if (pass !== form.get("confirm")?.toString()) return { error: "As senhas não são iguais." };
  const inv = await readInvite(form.get("token")?.toString() ?? "");
  if (!inv) return { error: "Este link expirou ou já foi usado. Peça um novo ao administrador." };
  const svc = supabaseService();
  const { error } = await svc.auth.admin.updateUserById(inv.uid, { password: pass });
  if (error) return { error: "Não foi possível salvar a senha. Tente outra." };
  await securityAudit(svc, { actor: inv.uid, event: "convite_acesso_aceito" });
  const sb = await supabaseServer();
  await sb.auth.signInWithPassword({ email: inv.email, password: pass });
  redirect("/");
}
