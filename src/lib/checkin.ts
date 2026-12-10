"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import QRCode from "qrcode";
import { requireUser, supabaseService } from "./supabase/server";
import { isValidCpf } from "./validation";
import { deviceLabel, newToken, onlyDigits, reqMeta, secureCookie, securityAudit, sha } from "./secure";
import { faceInput, gateFace, logPunchFace } from "./face";
import { DEVICE_COOKIE, PRESENCE_COOKIE, notifyEmployee, readDeviceSession, readPresence, revokeDeviceCascade, rotateIfNeeded, startDeviceSession } from "./device-session";

const PAIRING_COOKIE = "allecom_pairing";
const TOKEN_TTL_MS = 5 * 60e3;
const fail = (error: string) => ({ ok: false as const, error });

async function admin() {
  const ctx = await requireUser();
  if (!ctx || !["superadmin", "rh"].includes(ctx.profile.role)) throw new Error("Sem permissão.");
  return ctx;
}

async function issueToken(employeeId: string, companyId: string, opts: { purpose?: "ativacao" | "troca"; enrollment?: string; actor?: string | null }) {
  const svc = supabaseService();
  const token = newToken();
  const expires = new Date(Date.now() + TOKEN_TTL_MS);
  const { error } = await svc.from("activation_tokens").insert({ company_id: companyId, employee_id: employeeId, enrollment_id: opts.enrollment ?? null, token_hash: sha(token), purpose: opts.purpose ?? "ativacao", created_by: opts.actor ?? null, expires_at: expires.toISOString() });
  if (error) throw new Error("Falha ao gerar token.");
  const { origin } = await reqMeta();
  const url = `${origin}/ativar/${token}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0a0a0a", light: "#f5f1ea" } });
  await securityAudit(svc, { company_id: companyId, employee_id: employeeId, actor: opts.actor ?? null, event: "token_ativacao_gerado", data: { finalidade: opts.purpose ?? "ativacao", via: opts.enrollment ? "cadastro" : "convite" } });
  return { url, svg, expiresAt: expires.toISOString() };
}

// ── Cadastro pelo próprio funcionário (público) ───────────────────────────────
const enrollSchema = z.object({
  full_name: z.string().trim().min(3, "Informe seu nome completo.").max(120),
  cpf: z.string().transform(onlyDigits).refine(isValidCpf, "CPF inválido."),
  email: z.string().trim().email("E-mail inválido.").or(z.literal("")).transform((v) => v || null),
  job_title: z.string().trim().max(80).transform((v) => v || null),
});

export async function requestEnrollment(_: unknown, form: FormData) {
  const p = enrollSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]!.message };
  const svc = supabaseService();
  const m = await reqMeta();
  // Limite simples por IP: 5 pedidos por hora
  if (m.ip) {
    const { count } = await svc.from("security_audit_logs").select("id", { count: "exact", head: true }).eq("event", "cadastro_solicitado").eq("ip", m.ip).gte("at", new Date(Date.now() - 3600e3).toISOString());
    if ((count ?? 0) >= 5) return { error: "Muitas solicitações. Tente novamente mais tarde." };
  }
  const { data: company } = await svc.from("companies").select("id").order("created_at").limit(1).single();
  if (!company) return { error: "Empresa não configurada." };
  const { data: emp } = await svc.from("employees").select("id, active").eq("company_id", company.id).eq("cpf", p.data.cpf).maybeSingle();
  if (emp && !emp.active) return { error: "Cadastro inativo. Procure o RH." };
  const pairing = newToken();
  const { data: enr, error } = await svc.from("device_enrollments").insert({ company_id: company.id, employee_id: emp?.id ?? null, ...p.data, pairing_hash: sha(pairing), user_agent: m.ua }).select("id").single();
  if (error || !enr) return { error: "Não foi possível enviar. Tente novamente." };
  (await cookies()).set(PAIRING_COOKIE, pairing, secureCookie("/ativar", 7 * 86400));
  await securityAudit(svc, { company_id: company.id, employee_id: emp?.id ?? null, event: "cadastro_solicitado", data: { enrollment: enr.id } });
  const { data: admins } = await svc.from("users").select("id").eq("company_id", company.id).in("role", ["rh", "superadmin"]);
  if (admins?.length) await svc.from("notifications").insert(admins.map((a) => ({ user_id: a.id, kind: "dispositivo_pendente", title: "Novo pedido de ativação de celular", body: `${p.data.full_name.split(" ")[0]} pediu acesso ao Smart Check-in.` })));
  revalidatePath("/ativar");
  return { ok: true };
}

/** Situação do pedido deste aparelho (lida pelo cookie de pareamento). */
export async function enrollmentStatus(): Promise<{ status: "nenhum" | "pendente" | "aprovado" | "recusado" | "concluido"; name?: string; note?: string | null }> {
  const pairing = (await cookies()).get(PAIRING_COOKIE)?.value;
  if (!pairing) return { status: "nenhum" };
  const { data } = await supabaseService().from("device_enrollments").select("status, full_name, decision_note").eq("pairing_hash", sha(pairing)).maybeSingle();
  if (!data) return { status: "nenhum" };
  return { status: data.status, name: data.full_name.split(" ")[0], note: data.decision_note };
}

/** Após aprovação: QR exclusivo (5 min, uso único) para ativar o celular. Só o aparelho que pediu consegue gerar. */
export async function enrollmentActivation() {
  const pairing = (await cookies()).get(PAIRING_COOKIE)?.value;
  if (!pairing) return fail("Pedido não encontrado neste aparelho.");
  const { data: enr } = await supabaseService().from("device_enrollments").select("id, status, employee_id, company_id").eq("pairing_hash", sha(pairing)).maybeSingle();
  if (!enr || enr.status !== "aprovado" || !enr.employee_id) return fail("Pedido ainda não aprovado.");
  return { ok: true as const, ...(await issueToken(enr.employee_id, enr.company_id, { enrollment: enr.id })) };
}

export async function cancelEnrollmentCookie() {
  (await cookies()).delete({ name: PAIRING_COOKIE, path: "/ativar" });
  revalidatePath("/ativar");
}

// ── Ativação do aparelho (público, exige token + confirmação de identidade) ────
export async function activateEmployeeDevice(_: unknown, form: FormData) {
  const token = String(form.get("token") ?? "");
  const proof = String(form.get("proof") ?? "").trim();
  if (token.length < 40 || !proof) return { error: "Informe os dados solicitados." };
  const svc = supabaseService();
  const { data: t } = await svc.from("activation_tokens").select("id, employee_id, company_id, enrollment_id, purpose, expires_at, used_at, attempts, employees!inner(id, cpf, registration, active, user_id, email, full_name)").eq("token_hash", sha(token)).maybeSingle();
  if (!t || t.used_at || new Date(t.expires_at) < new Date() || t.attempts >= 5) return { error: "QR Code expirado ou já utilizado. Gere um novo." };
  const emp = t.employees as unknown as { id: string; cpf: string | null; registration: string; active: boolean; user_id: string | null; email: string | null; full_name: string };
  const matches = (emp.cpf && onlyDigits(proof) === emp.cpf) || (!emp.cpf && proof === emp.registration);
  if (!emp.active || !matches) {
    await svc.from("activation_tokens").update({ attempts: t.attempts + 1 }).eq("id", t.id);
    await securityAudit(svc, { company_id: t.company_id, employee_id: t.employee_id, event: "ativacao_falhou", data: { tentativa: t.attempts + 1 } });
    return { error: t.attempts + 1 >= 5 ? "Tentativas esgotadas. Peça um novo QR ao RH." : "Os dados não conferem com o cadastro." };
  }
  // Consumo atômico: só uma requisição consegue marcar o token como usado
  const { data: claimed } = await svc.from("activation_tokens").update({ used_at: new Date().toISOString() }).eq("id", t.id).is("used_at", null).select("id").maybeSingle();
  if (!claimed) return { error: "QR Code já utilizado." };

  const m = await reqMeta();
  const label = deviceLabel(m.ua);
  const { data: dev, error } = await svc.from("employee_devices").insert({ company_id: t.company_id, employee_id: emp.id, label, user_agent: m.ua, enrollment_id: t.enrollment_id, last_seen_at: new Date().toISOString() }).select("id").single();
  if (error || !dev) return { error: "Não foi possível vincular. Tente novamente." };
  await svc.from("activation_tokens").update({ used_device_id: dev.id }).eq("id", t.id);
  if (t.purpose === "troca") {
    const { data: old } = await svc.from("employee_devices").select("id").eq("employee_id", emp.id).eq("status", "ativo").neq("id", dev.id);
    for (const o of old ?? []) await revokeDeviceCascade(svc, o.id, "troca_de_celular", null);
  }
  if (t.enrollment_id) await svc.from("device_enrollments").update({ status: "concluido" }).eq("id", t.enrollment_id);
  await startDeviceSession(svc, dev.id, emp.id);
  (await cookies()).delete({ name: PAIRING_COOKIE, path: "/ativar" });
  await securityAudit(svc, { company_id: t.company_id, employee_id: emp.id, device_id: dev.id, event: t.purpose === "troca" ? "celular_trocado" : "dispositivo_ativado", data: { aparelho: label } });
  const when = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  await notifyEmployee(svc, emp, "Novo dispositivo vinculado ao seu ponto", `${label} foi vinculado ao seu Smart Check-in em ${when}.`);
  return { ok: true };
}

// ── Registro de ponto pelo aparelho ─────────────────────────────────────────
const punchSchema = z.object({
  punch: z.enum(["entrada", "inicio_intervalo", "fim_intervalo", "saida", "extra"]),
  idem: z.string().uuid(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  acc: z.number().nonnegative().optional(),
  clientAt: z.string().datetime().optional(),
  face: faceInput.optional(),
  noFace: z.boolean().optional(),
});
export type DevicePunchResult = { ok: true; id: string; nsr: number; at: string; hash: string; duplicate: boolean; terminal: string | null; face: string } | { ok: false; error: string; relogin?: boolean; face?: "obrigatorio" | "nao_confere" };

export async function devicePunch(input: z.infer<typeof punchSchema>): Promise<DevicePunchResult> {
  const p = punchSchema.safeParse(input);
  if (!p.success) return fail("Dados de marcação inválidos.");
  const ctx = await readDeviceSession();
  if (!ctx) return { ok: false, error: "Sessão do aparelho expirada. Entre novamente.", relogin: true };
  const presence = await readPresence(ctx.session.id);
  const d = p.data;
  const gate = await gateFace(ctx.svc, ctx.employee.id, d.face, d.noFace);
  if (!gate.allow) return { ok: false, error: gate.error, face: gate.face };
  // Horário oficial = now() do banco. clientAt é só para sinalizar relógio do celular divergente.
  const { data, error } = await ctx.svc.rpc("register_punch", {
    p_punch: d.punch, p_origin: "mobile", p_idem: d.idem, p_employee: ctx.employee.id, p_device: ctx.device.id,
    p_terminal: presence?.term ?? null, p_challenge: presence?.ch ?? null,
    p_lat: d.lat ?? null, p_lng: d.lng ?? null, p_acc: d.acc ?? null, p_client_at: d.clientAt ?? null,
  }).single<{ record_id: string; nsr: number; recorded_at: string; receipt_hash: string; duplicate: boolean }>();
  if (error || !data) return fail("Registro NÃO confirmado. Toque novamente — a mesma tentativa não será duplicada.");
  if (presence) (await cookies()).delete({ name: PRESENCE_COOKIE, path: "/" });
  if (!data.duplicate) await logPunchFace(ctx.svc, { companyId: ctx.employee.company_id, employeeId: ctx.employee.id, recordId: data.record_id, deviceId: ctx.device.id }, d.face, gate.result).catch(() => null);
  await rotateIfNeeded(ctx);
  revalidatePath("/app");
  return { ok: true, id: data.record_id, nsr: data.nsr, at: data.recorded_at, hash: data.receipt_hash, duplicate: data.duplicate, terminal: presence?.termName ?? null, face: gate.result.status };
}

export async function deviceSignOut() {
  const ctx = await readDeviceSession();
  if (ctx) {
    await ctx.svc.from("employee_sessions").update({ revoked_at: new Date().toISOString(), revoke_reason: "saida_do_usuario" }).eq("id", ctx.session.id);
    await securityAudit(ctx.svc, { company_id: ctx.employee.company_id, employee_id: ctx.employee.id, device_id: ctx.device.id, event: "sessao_encerrada" });
  }
  (await cookies()).delete({ name: DEVICE_COOKIE, path: "/" });
}

// ── Administração: Dispositivos autorizados ─────────────────────────────────
export async function decideEnrollment(form: FormData) {
  const ctx = await admin();
  const s = z.object({ id: z.string().uuid(), decision: z.enum(["aprovado", "recusado"]), note: z.string().trim().max(300).optional() }).parse(Object.fromEntries(form));
  const svc = supabaseService();
  const { data: enr } = await svc.from("device_enrollments").select("*").eq("id", s.id).eq("company_id", ctx.profile.company_id).eq("status", "pendente").maybeSingle();
  if (!enr) return;
  let employeeId: string | null = enr.employee_id;
  if (s.decision === "aprovado" && !employeeId) {
    // Funcionário ainda não cadastrado: cria com o cadastro simples (matrícula = CPF, admissão = hoje, jornada 44h)
    const { data: sc } = await svc.from("work_schedules").select("id, name").eq("company_id", enr.company_id).order("created_at", { ascending: false });
    const schedule = (sc?.find((x) => /44h/i.test(x.name)) ?? sc?.[0])?.id ?? null;
    const { data: emp } = await svc.from("employees").insert({ company_id: enr.company_id, full_name: enr.full_name, cpf: enr.cpf, registration: enr.cpf, email: enr.email, job_title: enr.job_title, schedule_id: schedule, admission_date: new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) }).select("id").single();
    employeeId = emp?.id ?? null;
    if (!employeeId) return;
  }
  await svc.from("device_enrollments").update({ status: s.decision, employee_id: employeeId, decided_by: ctx.profile.id, decided_at: new Date().toISOString(), decision_note: s.note || null }).eq("id", s.id);
  await securityAudit(svc, { company_id: ctx.profile.company_id, employee_id: employeeId, actor: ctx.profile.id, event: s.decision === "aprovado" ? "cadastro_aprovado" : "cadastro_recusado" });
  revalidatePath("/admin/dispositivos");
}

export async function createInvite(employeeId: string, purpose: "ativacao" | "troca") {
  const ctx = await admin();
  if (!z.string().uuid().safeParse(employeeId).success) return fail("Funcionário inválido.");
  const { data: emp } = await supabaseService().from("employees").select("id, active").eq("id", employeeId).eq("company_id", ctx.profile.company_id).maybeSingle();
  if (!emp?.active) return fail("Funcionário não encontrado ou inativo.");
  return { ok: true as const, ...(await issueToken(emp.id, ctx.profile.company_id, { purpose, actor: ctx.profile.id })) };
}

export async function revokeDevice(form: FormData) {
  const ctx = await admin();
  const id = z.string().uuid().parse(form.get("id"));
  const svc = supabaseService();
  const { data: dev } = await svc.from("employee_devices").select("id, label, employee_id, employees!inner(user_id, email)").eq("id", id).eq("company_id", ctx.profile.company_id).maybeSingle();
  if (!dev) return;
  await revokeDeviceCascade(svc, id, "revogado_pelo_admin", ctx.profile.id);
  await securityAudit(svc, { company_id: ctx.profile.company_id, employee_id: dev.employee_id, device_id: id, actor: ctx.profile.id, event: "dispositivo_revogado" });
  await notifyEmployee(svc, dev.employees as unknown as { user_id: string | null; email: string | null }, "Acesso de dispositivo revogado", `O acesso de ${dev.label} ao seu ponto foi revogado pelo RH.`);
  revalidatePath("/admin/dispositivos");
}

export async function revokeTerminalSession(form: FormData) {
  const ctx = await admin();
  const id = z.string().uuid().parse(form.get("id"));
  const svc = supabaseService();
  const { data: s } = await svc.from("terminal_sessions").select("id, terminal_id, terminals!inner(company_id)").eq("id", id).maybeSingle();
  if (!s || (s.terminals as unknown as { company_id: string }).company_id !== ctx.profile.company_id) return;
  await svc.from("terminal_sessions").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  await securityAudit(svc, { company_id: ctx.profile.company_id, terminal_id: s.terminal_id, actor: ctx.profile.id, event: "terminal_revogado" });
  revalidatePath("/admin/dispositivos");
}
