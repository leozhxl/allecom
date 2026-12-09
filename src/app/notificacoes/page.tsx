import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { markRead, savePreferences } from "@/lib/system";
import { ActionForm } from "@/components/action-form";

export const dynamic = "force-dynamic";

export default async function Notificacoes() {
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  const [{ data: items }, { data: pref }] = await Promise.all([
    ctx.sb.from("notifications").select("id, title, body, read_at, created_at").order("created_at", { ascending: false }).limit(50),
    ctx.sb.from("notification_preferences").select("in_app, email, whatsapp, whatsapp_phone").maybeSingle(),
  ]);
  const unread = items?.filter((i) => !i.read_at).length ?? 0;
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-5 pb-24">
      <Link href="/" className="muted">← Voltar</Link>
      <header className="flex items-center justify-between"><h1 className="text-xl font-semibold">Notificações {unread > 0 && <span className="ml-1 rounded-md bg-brand px-1.5 text-xs text-white">{unread}</span>}</h1>
        {unread > 0 && <form action={markRead}><button className="text-sm text-brand">Marcar todas como lidas</button></form>}</header>
      <ul className="card divide-y divide-slate-100 p-0 dark:divide-slate-800">
        {!items?.length && <li className="muted p-5">Nenhuma notificação.</li>}
        {items?.map((n) => (
          <li key={n.id} className={`flex gap-3 p-4 ${n.read_at ? "opacity-60" : ""}`}>
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-brand"}`} />
            <div className="flex-1"><p className="text-sm font-medium">{n.title}</p>{n.body && <p className="text-sm text-slate-600 dark:text-slate-400">{n.body}</p>}<p className="mt-1 text-xs text-slate-400">{new Date(n.created_at).toLocaleString("pt-BR")}</p></div>
            {!n.read_at && <form action={markRead}><input type="hidden" name="id" value={n.id} /><button className="text-xs text-slate-500 hover:text-brand">lida</button></form>}
          </li>
        ))}
      </ul>
      <section className="card space-y-3">
        <h2 className="text-sm font-semibold">Preferências de recebimento</h2>
        <p className="text-xs text-slate-500">Lembretes apenas avisam: nenhuma notificação registra ponto.</p>
        <ActionForm action={savePreferences}>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="in_app" defaultChecked={pref?.in_app ?? true} />No aplicativo</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="email" defaultChecked={pref?.email ?? true} />Por e-mail</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="whatsapp" defaultChecked={pref?.whatsapp ?? false} />Por WhatsApp</label>
          <input name="whatsapp_phone" defaultValue={pref?.whatsapp_phone ?? ""} inputMode="tel" placeholder="WhatsApp com DDI e DDD (5511999998888)" className="input" aria-label="WhatsApp" />
        </ActionForm>
      </section>
    </main>
  );
}
