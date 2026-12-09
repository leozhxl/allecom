"use client";
import { useActionState } from "react";
import { MessageCircle } from "lucide-react";
import { createAccessInvite } from "@/lib/access";

const ROLE: Record<string, string> = { funcionario: "Funcionário", gestor: "Gestor", rh: "RH", superadmin: "Superadministrador" };

export function AccessInvite({ id, phone, role, canGrantAdmin }: { id: string; phone: string | null; role: string | null; canGrantAdmin: boolean }) {
  const [state, action, pending] = useActionState(createAccessInvite, null);
  const roles = canGrantAdmin ? Object.keys(ROLE) : ["funcionario", "gestor"];
  return (
    <section className="card space-y-4">
      <div>
        <h2 className="text-sm font-semibold">Acesso ao painel (pelo WhatsApp)</h2>
        <p className="muted mt-1 text-sm">{role ? <>Perfil atual: <b>{ROLE[role]}</b>. Gere um novo link se a pessoa esqueceu a senha ou para mudar o perfil.</> : "Esta pessoa ainda não entra no painel. Gere o link e envie pelo WhatsApp: ela toca, cria a senha e depois entra com o celular."}</p>
      </div>
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={id} />
        <div><label className="label" htmlFor="inv-phone">Celular (WhatsApp)</label><input id="inv-phone" name="phone" type="tel" inputMode="tel" required defaultValue={phone ?? ""} placeholder="(41) 99999-9999" className="input" /></div>
        <div><label className="label" htmlFor="inv-role">Perfil</label><select id="inv-role" name="role" defaultValue={role ?? "funcionario"} className="input w-auto">{roles.map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}</select></div>
        <button className="btn" disabled={pending}>{pending ? "Gerando…" : "Gerar link de acesso"}</button>
      </form>
      {state && "error" in state && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-bad dark:bg-red-950/40">{state.error}</p>}
      {state && "ok" in state && (
        <div className="space-y-2 rounded-md bg-emerald-50 p-3 text-sm dark:bg-emerald-950/30">
          <p>Link pronto. Vale por 72 horas e só uma vez.</p>
          <a href={state.wa} target="_blank" rel="noopener noreferrer" className="btn inline-flex items-center gap-2 bg-[#1f9d55] hover:bg-[#178a49]"><MessageCircle className="size-4" />Enviar pelo WhatsApp</a>
          <p className="break-all text-xs text-slate-500">{state.link}</p>
        </div>
      )}
    </section>
  );
}
