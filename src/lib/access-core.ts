import "server-only";
import { supabaseService } from "./supabase/server";
import { onlyDigits, verify } from "./secure";

type Invite = { k: "acesso"; uid: string; u: string };

/** Valida o link: assinatura, validade e uso único (a conta não pode ter mudado desde a emissão). */
export async function readInvite(token: string) {
  const v = verify<Invite>(token);
  if (!v || v.k !== "acesso") return null;
  const svc = supabaseService();
  const { data } = await svc.auth.admin.getUserById(v.uid);
  if (!data.user || data.user.updated_at !== v.u) return null;
  const { data: prof } = await svc.from("users").select("full_name").eq("id", v.uid).maybeSingle();
  return { uid: v.uid, email: data.user.email!, name: prof?.full_name ?? "" };
}

/** Login aceita e-mail, celular, CPF ou matrícula: resolve para o e-mail da conta. */
/** Nome sem acento, minúsculo e com espaços simples: "Lucas  Storer" → "lucas storer". */
export const normName = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Login aceita NOME (primeiro nome ou completo), e-mail, celular, CPF ou matrícula: resolve para o e-mail da conta. */
export async function resolveLoginId(id: string) {
  if (id.includes("@")) return id.trim().toLowerCase();
  const { data } = await supabaseService().from("employees").select("full_name, phone, cpf, registration, users!employees_user_id_fkey(email)").not("user_id", "is", null).eq("active", true);
  const rows = data ?? [];
  const email = (r: (typeof rows)[number]) => (r.users as unknown as { email: string } | null)?.email ?? null;
  const n = normName(id);
  if (/[a-z]/.test(n)) {
    const full = rows.filter((r) => normName(r.full_name) === n);
    if (full.length === 1) return email(full[0]!);
    const first = rows.filter((r) => normName(r.full_name).split(" ")[0] === n);
    return first.length === 1 ? email(first[0]!) : null; // nome repetido: precisa digitar o nome completo
  }
  const d = onlyDigits(id);
  if (d.length < 3) return null;
  const hit = rows.filter((r) => {
    const ph = onlyDigits(r.phone ?? "");
    return (ph && (ph === d || ph.endsWith(d) && d.length >= 10)) || onlyDigits(r.cpf ?? "") === d || r.registration === id.trim();
  });
  return hit.length === 1 ? email(hit[0]!) : null;
}
