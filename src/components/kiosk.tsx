"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Delete, Maximize, XCircle } from "lucide-react";
import { identify, terminalPunch } from "@/lib/terminal";

const LABEL: Record<string, string> = { entrada: "Entrada", inicio_intervalo: "Início do intervalo", fim_intervalo: "Retorno do intervalo", saida: "Saída", extra: "Registro adicional" };
type Step = { s: "reg" } | { s: "pin"; reg: string } | { s: "type"; ticket: string; name: string; suggested: string } | { s: "done"; ok: boolean; text: string; sub?: string };

function beep(ok: boolean) {
  try {
    const ctx = new AudioContext(); const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = ok ? 880 : 220; g.gain.value = 0.15; o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + (ok ? 0.18 : 0.4));
  } catch { /* sem áudio */ }
}

export function Kiosk({ serverNow }: { serverNow: string }) {
  const offset = useRef(new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(serverNow));
  const [step, setStep] = useState<Step>({ s: "reg" });
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const idem = useRef<string | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reset = useCallback(() => { setStep({ s: "reg" }); setInput(""); idem.current = null; }, []);
  useEffect(() => { const t = setInterval(() => setNow(new Date(Date.now() + offset.current)), 1000); return () => clearInterval(t); }, []);
  // Retorno automático à tela inicial (protege dados do funcionário anterior)
  useEffect(() => { clearTimeout(idle.current); if (step.s !== "reg" || input) idle.current = setTimeout(reset, step.s === "done" ? 6000 : 30000); return () => clearTimeout(idle.current); }, [step, input, reset]);

  async function next() {
    if (busy || !input) return;
    if (step.s === "reg") { setStep({ s: "pin", reg: input }); setInput(""); return; }
    if (step.s === "pin") {
      setBusy(true);
      try {
        const r = await identify(step.reg, input);
        setInput("");
        if (r.ok) setStep({ s: "type", ticket: r.ticket, name: r.name, suggested: r.suggested });
        else { beep(false); setStep({ s: "done", ok: false, text: r.error }); }
      } catch { beep(false); setStep({ s: "done", ok: false, text: "Sem conexão. Nenhuma marcação foi registrada." }); }
      setBusy(false);
    }
  }

  async function punch(type: string) {
    if (step.s !== "type" || busy) return;
    setBusy(true);
    idem.current ??= crypto.randomUUID();
    try {
      const r = await terminalPunch(step.ticket, type, idem.current);
      beep(r.ok);
      setStep(r.ok ? { s: "done", ok: true, text: `${LABEL[type]} registrada, ${r.name}`, sub: `${new Date(r.at).toLocaleTimeString("pt-BR")} · NSR ${r.nsr} · comprovante ${r.hash.slice(0, 12)}… disponível no seu espelho` } : { s: "done", ok: false, text: r.error });
      if (r.ok) idem.current = null;
    } catch { beep(false); setStep({ s: "done", ok: false, text: "Sem conexão. O ponto NÃO foi confirmado. Tente novamente." }); }
    setBusy(false);
  }

  const key = (k: string) => { if (k === "⌫") setInput((v) => v.slice(0, -1)); else if (k === "OK") next(); else setInput((v) => (v.length < (step.s === "pin" ? 8 : 20) ? v + k : v)); };
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) key(e.key); else if (e.key === "Backspace") key("⌫"); else if (e.key === "Enter") key("OK"); else if (e.key === "Escape") reset(); };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  });

  return (
    <main className="flex min-h-dvh select-none flex-col bg-navy text-white">
      <header className="flex items-center justify-between px-8 py-5">
        <p className="text-sm font-semibold tracking-widest"><span className="brand-text">ALL.ECOMM</span> <span className="text-slate-400">TIME</span></p>
        <button onClick={() => document.documentElement.requestFullscreen?.()} aria-label="Tela cheia" className="text-slate-500 hover:text-white"><Maximize size={18} /></button>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-10 px-6 pb-10 lg:flex-row lg:gap-24">
        <div className="text-center lg:text-left">
          <p className="font-mono text-7xl font-semibold tabular-nums tracking-tight lg:text-9xl">{now.toLocaleTimeString("pt-BR")}</p>
          <p className="mt-2 text-lg capitalize text-slate-400">{now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
        </div>

        <section className="w-full max-w-sm" aria-live="polite">
          {step.s === "done" ? (
            <div className="space-y-4 text-center">
              {step.ok ? <CheckCircle2 className="mx-auto text-ok" size={72} /> : <XCircle className="mx-auto text-bad" size={72} />}
              <p className="text-2xl font-semibold">{step.text}</p>
              {step.sub && <p className="text-sm text-slate-400">{step.sub}</p>}
              <button onClick={reset} className="btn w-full">Concluir</button>
            </div>
          ) : step.s === "type" ? (
            <div className="space-y-3">
              <p className="text-xl">Olá, <b>{step.name}</b>. Confirme a marcação:</p>
              {Object.entries(LABEL).map(([k, v]) => (
                <button key={k} disabled={busy} onClick={() => punch(k)} className={`w-full rounded-md px-4 py-4 text-left text-lg font-medium transition ${k === step.suggested ? "bg-brand hover:bg-brand-dark" : "bg-slate-800 hover:bg-slate-700"}`}>{v}{k === step.suggested && <span className="float-right text-sm font-normal text-white/80">sugerida</span>}</button>
              ))}
              <button onClick={reset} className="w-full py-2 text-sm text-slate-400">Cancelar</button>
            </div>
          ) : (
            <div className="space-y-4">
              <label className="block text-center text-lg text-slate-300">{step.s === "reg" ? "Digite sua matrícula" : "Digite seu PIN"}</label>
              <p className="h-14 rounded-md bg-slate-900 text-center font-mono text-4xl leading-[3.5rem] tracking-[0.3em]">{step.s === "pin" ? "•".repeat(input.length) : input}</p>
              <div className="grid grid-cols-3 gap-2">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"].map((k) => (
                  <button key={k} onClick={() => key(k)} disabled={busy} aria-label={k === "⌫" ? "Apagar" : k === "OK" ? "Confirmar" : k} className={`h-16 rounded-md text-2xl font-medium ${k === "OK" ? "bg-brand hover:bg-brand-dark" : "bg-slate-800 hover:bg-slate-700"}`}>{k === "⌫" ? <Delete className="mx-auto" /> : busy && k === "OK" ? "…" : k}</button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
