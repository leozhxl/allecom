"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, supabaseService } from "./supabase/server";
import { employeeSchema } from "./validation";


async function admin() {
  const ctx = await requireUser();
  if (!ctx || !["superadmin", "rh"].includes(ctx.profile.role)) throw new Error("Sem permissão.");
  return ctx;
}

const friendly = (msg: string) => msg.includes("registration") ? "Já existe um funcionário com essa matrícula/CPF." : msg.includes("cpf") ? "Já existe um funcionário com esse CPF." : "Não foi possível salvar. Verifique os dados.";

export async function saveEmployee(prev: unknown, form: FormData) {
  const r = await saveEmployeeInner(form);
  // Devolve o que foi digitado para o formulário não ser apagado em caso de erro
  return r && "error" in r ? { ...r, values: Object.fromEntries([...form.entries()].filter(([k]) => k !== "pin").map(([k, v]) => [k, String(v)])) } : r;
}

async function saveEmployeeInner(form: FormData) {
  const ctx = await admin();
  const parsed = employeeSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const id = form.get("id")?.toString();
  const pin = form.get("pin")?.toString().trim();
  if (pin && !/^\d{4,8}$/.test(pin)) return { error: "PIN deve ter de 4 a 8 dígitos." };
  if (id && parsed.data.manager_id === id) return { error: "O funcionário não pode ser gestor de si mesmo." };

  const v = { ...parsed.data };
  if (!id) {
    // Cadastro simples: preenche o que não foi informado
    v.registration ??= v.cpf!;
    v.admission_date ??= new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    if (!v.schedule_id) {
      const { data: sc } = await ctx.sb.from("work_schedules").select("id,name").eq("company_id", ctx.profile.company_id).order("created_at", { ascending: false });
      v.schedule_id = (sc?.find((s) => /44h/i.test(s.name)) ?? sc?.[0])?.id ?? null;
    }
  }
  const q = id
    ? ctx.sb.from("employees").update(v).eq("id", id).select("id").single()
    : ctx.sb.from("employees").insert({ ...v, company_id: ctx.profile.company_id }).select("id").single();
  const { data, error } = await q;
  if (error || !data) { console.error("saveEmployee:", error?.code, error?.message); return { error: friendly(error?.message ?? "") }; }

  if (pin) {
    const { error: e } = await ctx.sb.rpc("set_employee_pin", { p_employee: data.id, p_pin: pin });
    if (e) return { error: "Dados salvos, mas o PIN não foi definido." };
  }
  if (form.get("invite") === "on" && parsed.data.email) {
    const r = await inviteUser(data.id, parsed.data.email, parsed.data.full_name, ctx.profile.company_id, form.get("role")?.toString() ?? "funcionario", ctx.profile.role);
    if (r) return { error: r };
  }
  revalidatePath("/admin/funcionarios");
  redirect(`/admin/funcionarios/${data.id}`);
}

async function inviteUser(employeeId: string, email: string, name: string, company: string, role: string, actorRole: string) {
  if (!["funcionario", "gestor", "rh", "superadmin"].includes(role)) return "Perfil inválido.";
  if (actorRole !== "superadmin" && (role === "rh" || role === "superadmin")) return "Somente o superadministrador concede perfis administrativos.";
  const svc = supabaseService();
  const { data, error } = await svc.auth.admin.inviteUserByEmail(email);
  if (error || !data.user) return "Funcionário salvo, mas o convite de acesso falhou (e-mail já cadastrado?).";
  await svc.from("users").insert({ id: data.user.id, company_id: company, role, full_name: name, email });
  await svc.from("employees").update({ user_id: data.user.id }).eq("id", employeeId);
  return null;
}

export async function toggleActive(form: FormData) {
  const ctx = await admin();
  const id = z.string().uuid().parse(form.get("id"));
  const active = form.get("active") === "true";
  await ctx.sb.from("employees").update({ active }).eq("id", id); // desativação nunca apaga registros
  revalidatePath(`/admin/funcionarios/${id}`);
  revalidatePath("/admin/funcionarios");
}

/** Importação CSV: cabeçalho com nome;matricula;email;cpf;cargo;admissao (AAAA-MM-DD) */
export async function importCsv(_: unknown, form: FormData) {
  const ctx = await admin();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Selecione um arquivo CSV." };
  if (file.size > 2_000_000) return { error: "Arquivo acima de 2 MB." };
  const lines = (await file.text()).replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const sep = lines[0]?.includes(";") ? ";" : ",";
  const head = lines.shift()?.toLowerCase().split(sep).map((h) => h.trim()) ?? [];
  const col = (row: string[], name: string) => row[head.indexOf(name)]?.trim() ?? "";
  const rows = [], errors: string[] = [];
  for (const [i, l] of lines.entries()) {
    const r = l.split(sep);
    const p = employeeSchema.safeParse({ full_name: col(r, "nome"), registration: col(r, "matricula"), email: col(r, "email"), cpf: col(r, "cpf"), job_title: col(r, "cargo"), admission_date: col(r, "admissao"), phone: "", department_id: "", manager_id: "", unit_id: "", schedule_id: "" });
    if (p.success) rows.push({ ...p.data, company_id: ctx.profile.company_id }); else errors.push(`Linha ${i + 2}: ${p.error.issues[0]!.message}`);
  }
  if (errors.length) return { error: errors.slice(0, 5).join(" · ") + (errors.length > 5 ? ` (+${errors.length - 5})` : "") };
  const { error } = await ctx.sb.from("employees").insert(rows); // transação única: tudo ou nada
  if (error) return { error: friendly(error.message) };
  revalidatePath("/admin/funcionarios");
  return { ok: `${rows.length} funcionários importados.` };
}
