"use client";
import { useState } from "react";
import { createInvite } from "@/lib/checkin";
import { ActivationQr } from "./activation-qr";

export function InviteForm({ employees, preset }: { employees: { id: string; name: string }[]; preset?: string }) {
  const [emp, setEmp] = useState(preset && employees.some((e) => e.id === preset) ? preset : "");
  const [purpose, setPurpose] = useState<"ativacao" | "troca">(preset ? "troca" : "ativacao");
  const [key, setKey] = useState(0);
  return (
    <div className="grid gap-6 md:grid-cols-[1fr_300px]">
      <div className="space-y-3">
        <div><label className="label" htmlFor="inv-emp">Funcionário</label><select id="inv-emp" className="input" value={emp} onChange={(e) => { setEmp(e.target.value); setKey((k) => k + 1); }}><option value="">Selecione…</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></div>
        <fieldset className="flex gap-4 text-sm"><label className="flex items-center gap-2"><input type="radio" checked={purpose === "ativacao"} onChange={() => { setPurpose("ativacao"); setKey((k) => k + 1); }} />Nova ativação</label><label className="flex items-center gap-2"><input type="radio" checked={purpose === "troca"} onChange={() => { setPurpose("troca"); setKey((k) => k + 1); }} />Troca de celular</label></fieldset>
      </div>
      <div className="rounded-md bg-ink p-4 text-cream">
        {emp ? <ActivationQr key={key} allowSelf={false} generate={() => createInvite(emp, purpose)} /> : <p className="py-10 text-center text-xs text-white/50">Selecione o funcionário para gerar o QR.</p>}
      </div>
    </div>
  );
}
