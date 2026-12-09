"use server";
import { cookies } from "next/headers";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { supabaseService } from "./supabase/server";
import { reqMeta, secureCookie, securityAudit, sign, verify } from "./secure";
import { readDeviceSession, startDeviceSession } from "./device-session";

// Passkeys (WebAuthn): o aparelho guarda a chave privada e faz a verificação biométrica/PIN localmente.
// O servidor recebe e guarda somente a chave pública — nenhum dado biométrico.
const WA_COOKIE = "allecom_wa";
const RP_NAME = "ALL.ECOMM Time";
const b64u = (b: Uint8Array) => Buffer.from(b).toString("base64url");

async function rp() {
  const m = await reqMeta();
  return { rpID: process.env.WEBAUTHN_RP_ID ?? m.host.split(":")[0]!, origin: m.origin };
}
async function setChallenge(kind: "reg" | "auth", challenge: string, session?: string) {
  (await cookies()).set(WA_COOKIE, sign({ kind, c: challenge, s: session, exp: Date.now() + 5 * 60e3 }), secureCookie("/", 300));
}
async function takeChallenge(kind: "reg" | "auth") {
  const store = await cookies();
  const v = verify<{ kind: string; c: string; s?: string }>(store.get(WA_COOKIE)?.value);
  store.delete({ name: WA_COOKIE, path: "/" });
  return v && v.kind === kind ? v : null;
}

export async function passkeyRegisterOptions() {
  const ctx = await readDeviceSession();
  if (!ctx) return { ok: false as const, error: "Ative o aparelho antes de criar a passkey." };
  const { rpID } = await rp();
  const { data: existing } = await ctx.svc.from("passkey_credentials").select("credential_id, transports").eq("employee_id", ctx.employee.id).is("revoked_at", null);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME, rpID, userName: ctx.employee.full_name, userDisplayName: ctx.employee.full_name,
    userID: new TextEncoder().encode(ctx.employee.id), attestationType: "none",
    excludeCredentials: (existing ?? []).map((c) => ({ id: c.credential_id, transports: c.transports as never })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await setChallenge("reg", options.challenge, ctx.session.id);
  return { ok: true as const, options };
}

export async function passkeyRegisterVerify(response: RegistrationResponseJSON) {
  const ctx = await readDeviceSession();
  const ch = await takeChallenge("reg");
  if (!ctx || !ch || ch.s !== ctx.session.id) return { ok: false as const, error: "Tempo esgotado. Tente novamente." };
  const { rpID, origin } = await rp();
  try {
    const v = await verifyRegistrationResponse({ response, expectedChallenge: ch.c, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
    if (!v.verified) return { ok: false as const, error: "Passkey não verificada." };
    const { credential, credentialDeviceType, credentialBackedUp } = v.registrationInfo;
    const { error } = await ctx.svc.from("passkey_credentials").insert({ employee_id: ctx.employee.id, device_id: ctx.device.id, credential_id: credential.id, public_key: b64u(credential.publicKey), counter: credential.counter, transports: credential.transports ?? [], device_type: credentialDeviceType, backed_up: credentialBackedUp });
    if (error) return { ok: false as const, error: "Esta passkey já está cadastrada." };
    await securityAudit(ctx.svc, { company_id: ctx.employee.company_id, employee_id: ctx.employee.id, device_id: ctx.device.id, event: "passkey_criada" });
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "Não foi possível validar a passkey." };
  }
}

export async function passkeyLoginOptions() {
  const { rpID } = await rp();
  const options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
  await setChallenge("auth", options.challenge);
  return options;
}

/** Restaura a sessão do aparelho com a passkey (ex.: cookies apagados). Exige aparelho ainda autorizado. */
export async function passkeyLoginVerify(response: AuthenticationResponseJSON) {
  const ch = await takeChallenge("auth");
  if (!ch) return { ok: false as const, error: "Tempo esgotado. Tente novamente." };
  const svc = supabaseService();
  const { data: cred } = await svc.from("passkey_credentials").select("id, employee_id, device_id, credential_id, public_key, counter, transports, revoked_at, employees!inner(company_id, active), employee_devices(status)").eq("credential_id", response.id).maybeSingle();
  const emp = cred?.employees as unknown as { company_id: string; active: boolean } | undefined;
  const dev = cred?.employee_devices as unknown as { status: string } | null | undefined;
  if (!cred || cred.revoked_at || !emp?.active || !cred.device_id || dev?.status !== "ativo") return { ok: false as const, error: "Passkey não reconhecida ou aparelho revogado. Peça uma nova ativação ao RH." };
  const { rpID, origin } = await rp();
  try {
    const v = await verifyAuthenticationResponse({ response, expectedChallenge: ch.c, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: cred.credential_id, publicKey: new Uint8Array(Buffer.from(cred.public_key, "base64url")), counter: Number(cred.counter), transports: cred.transports as never } });
    if (!v.verified) return { ok: false as const, error: "Passkey não verificada." };
    await svc.from("passkey_credentials").update({ counter: v.authenticationInfo.newCounter, last_used_at: new Date().toISOString() }).eq("id", cred.id);
    await startDeviceSession(svc, cred.device_id, cred.employee_id);
    await securityAudit(svc, { company_id: emp.company_id, employee_id: cred.employee_id, device_id: cred.device_id, event: "login_passkey" });
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "Não foi possível validar a passkey." };
  }
}
