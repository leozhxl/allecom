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
export async function resolveLoginId(id: string) {
  if (id.includes("@")) return id.trim().toLowerCase();
  const d = onlyDigits(id);
  if (d.length < 3) return null;
  const { data } = await supabaseService().from("employees").select("phone, cpf, registration, users!employees_user_id_fkey(email)").not("user_id", "is", null).eq("active", true);
  const hit = (data ?? []).filter((r) => {
    const ph = onlyDigits(r.phone ?? "");
    return (ph && (ph === d || ph.endsWith(d) && d.length >= 10)) || onlyDigits(r.cpf ?? "") === d || r.registration === id.trim();
  });
  return hit.length === 1 ? ((hit[0]!.users as unknown as { email: string } | null)?.email ?? null) : null;
}
