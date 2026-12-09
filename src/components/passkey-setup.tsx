"use client";
import { useEffect, useState } from "react";
import { startRegistration, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { KeyRound } from "lucide-react";
import { passkeyRegisterOptions, passkeyRegisterVerify } from "@/lib/passkeys";

/** Cria passkey neste aparelho (Face ID, digital ou PIN do celular). Permite voltar sem senha se a sessão for perdida. */
export function PasskeySetup({ onDone }: { onDone?: () => void }) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "ok" | string>("idle");
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);
  if (!supported) return null;
  if (state === "ok") return <p className="border-l-2 border-teal bg-teal/10 px-3 py-2 text-xs text-teal">Passkey criada. Você poderá entrar com a biometria ou o PIN deste aparelho.</p>;

  async function create() {
    setState("busy");
    try {
      const o = await passkeyRegisterOptions();
      if (!o.ok) return setState(o.error);
      const att = await startRegistration({ optionsJSON: o.options });
      const v = await passkeyRegisterVerify(att);
      setState(v.ok ? "ok" : v.error);
      if (v.ok) onDone?.();
    } catch (e) {
      setState((e as Error).name === "NotAllowedError" ? "Operação cancelada." : "Não foi possível criar a passkey neste aparelho.");
    }
  }
  return (
    <div className="border border-white/10 p-4">
      <p className="flex items-center gap-2 text-sm text-cream"><KeyRound className="h-4 w-4 text-teal" strokeWidth={1.5} />Proteja o acesso com passkey</p>
      <p className="mt-1 text-xs text-white/45">Use a biometria ou o PIN do celular. Nenhum dado biométrico é enviado ao sistema.</p>
      <button onClick={create} disabled={state === "busy"} className="mt-3 h-10 w-full border border-teal/50 text-sm text-teal hover:bg-teal/10 disabled:opacity-50">{state === "busy" ? "Aguardando o aparelho…" : "Criar passkey"}</button>
      {state !== "idle" && state !== "busy" && <p role="alert" className="mt-2 text-xs text-red-300">{state}</p>}
    </div>
  );
}
