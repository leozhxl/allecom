import type { SupabaseClient } from "@supabase/supabase-js";

type Msg = { user_id: string; kind: string; title: string; body: string; dedupe_key?: string };

/**
 * Entrega de notificações: interna (sempre que in_app), e-mail (Resend, se RESEND_API_KEY) e
 * WhatsApp (webhook do provedor, se WHATSAPP_WEBHOOK_URL), conforme as preferências do usuário.
 * Usa o cliente de serviço; chamado somente pelo cron no servidor.
 */
export async function deliver(svc: SupabaseClient, msgs: Msg[]) {
  if (!msgs.length) return 0;
  const ids = [...new Set(msgs.map((m) => m.user_id))];
  const [{ data: prefs }, { data: users }] = await Promise.all([
    svc.from("notification_preferences").select("user_id, email, whatsapp, in_app, whatsapp_phone").in("user_id", ids),
    svc.from("users").select("id, email").in("id", ids),
  ]);
  let sent = 0;
  for (const m of msgs) {
    const p = prefs?.find((x) => x.user_id === m.user_id) ?? { email: true, whatsapp: false, in_app: true, whatsapp_phone: null };
    // Inserção com dedupe: se já existe a mesma chave, não reenviamos por nenhum canal
    const { error } = await svc.from("notifications").insert({ user_id: m.user_id, kind: m.kind, title: m.title, body: m.body, dedupe_key: m.dedupe_key ?? null, read_at: p.in_app ? null : new Date().toISOString() });
    if (error) continue;
    sent++;
    const email = users?.find((u) => u.id === m.user_id)?.email;
    if (p.email && email && process.env.RESEND_API_KEY) {
      await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "ALL.ECOMM Time <no-reply@allecom.com.br>", to: email, subject: m.title, text: `${m.body}\n\nALL.ECOMM Time` }) }).catch(() => null);
    }
    if (p.whatsapp && p.whatsapp_phone && process.env.WHATSAPP_WEBHOOK_URL) {
      await fetch(process.env.WHATSAPP_WEBHOOK_URL, { method: "POST", headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN ?? ""}`, "Content-Type": "application/json" }, body: JSON.stringify({ to: p.whatsapp_phone, text: `*${m.title}*\n${m.body}` }) }).catch(() => null);
    }
  }
  return sent;
}
