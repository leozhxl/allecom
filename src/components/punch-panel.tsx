"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Bell, CheckCircle2, Clock, FileText, Fingerprint, LogOut, MapPin, PencilLine, Truck, WifiOff } from "lucide-react";
import { registerPunch, logout } from "@/lib/actions";
import { computeDay, fmtMin, suggestNext } from "@/lib/engine/journey";

type Rec = { id: string; nsr: number; recorded_at: string; punch: string; location_flag: string | null; time_receipts: { hash: string } | null };
const SHORT: Record<string, string> = { entrada: "Entrada", inicio_intervalo: "Intervalo", fim_intervalo: "Retorno", saida: "Saída" };
const LABEL: Record<string, string> = { entrada: "Entrada", inicio_intervalo: "Início do intervalo", fim_intervalo: "Retorno do intervalo", saida: "Saída", extra: "Registro adicional" };

export function PunchPanel({ name, serverNow, records, expectedMinutes }: { name: string; serverNow: string; records: Rec[]; expectedMinutes: number }) {
  // Relógio exibido = horário do servidor + tempo decorrido local (apenas exibição; o registro usa now() do banco)
  const offset = useRef(new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(serverNow));
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const idem = useRef<string | null>(null);

  useEffect(() => { const t = setInterval(() => setNow(new Date(Date.now() + offset.current)), 1000); return () => clearInterval(t); }, []);

  const suggested = suggestNext(records.length);
  const punch = choice ?? suggested;
  const day = useMemo(() => computeDay([...records.map((r) => ({ at: new Date(r.recorded_at) })), ...(records.length % 2 ? [{ at: now }] : [])], { expectedMinutes, perPunchTolerance: 5, dailyTolerance: 10, utcOffsetMinutes: -180 }), [records, now, expectedMinutes]);
  const status = records.length === 0 ? "Jornada não iniciada" : records.length % 2 ? "Trabalhando" : records.at(-1)!.punch === "saida" ? "Jornada encerrada" : "Em intervalo";

  async function position(): Promise<GeolocationPosition | null> {
    if (!("geolocation" in navigator)) return null;
    return new Promise((res) => navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 5000, maximumAge: 60000 }));
  }

  function submit() {
    // Mesma chave reaproveitada em novas tentativas até a confirmação → sem duplicidade
    idem.current ??= crypto.randomUUID();
    start(async () => {
      setMsg(null);
      const pos = await position(); // opcional; nunca bloqueia
      try {
        const r = await registerPunch({ punch: punch as never, idem: idem.current!, lat: pos?.coords.latitude, lng: pos?.coords.longitude, acc: pos?.coords.accuracy });
        if (r.ok) {
          idem.current = null; setChoice(null);
          setMsg({ ok: true, text: `${LABEL[punch]} registrada às ${new Date(r.at).toLocaleTimeString("pt-BR")} · NSR ${r.nsr} · comprovante ${r.hash.slice(0, 12)}…` });
        } else setMsg({ ok: false, text: r.error });
      } catch {
        setMsg({ ok: false, text: "Sem conexão. O ponto NÃO foi confirmado. Toque novamente quando a internet voltar." });
      }
    });
  }

  const steps = ["entrada", "inicio_intervalo", "fim_intervalo", "saida"] as const;
  const at = (k: string) => records.find((r) => r.punch === k);
  const pct = expectedMinutes ? Math.min(100, Math.round((day.workedMinutes / expectedMinutes) * 100)) : 0;
  const tone = status === "Trabalhando" ? "bg-lime" : status === "Em intervalo" ? "bg-amber-400" : status === "Jornada encerrada" ? "bg-teal" : "bg-white/40";
  const NAV = [["/ponto", "Ponto", Clock], ["/extras", "Extras", Truck], ["/meu-espelho", "Espelho", FileText], ["/solicitacoes", "Ajustes", PencilLine], ["/notificacoes", "Avisos", Bell]] as const;

  return (
    <div className="dark min-h-dvh bg-ink text-cream">
      <main className="mx-auto flex max-w-md flex-col gap-6 px-5 pb-32 pt-6">
        <header className="flex items-center justify-between">
          <img src="/brand/allecomm.png" alt="ALL.ECOMM" className="h-7 w-auto" />
          <form action={logout}><button className="flex items-center gap-1.5 text-xs text-white/50 transition hover:text-white"><LogOut size={14} />Sair</button></form>
        </header>

        <section>
          <p className="text-[11px] uppercase tracking-[0.25em] text-white/40">{now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="mt-2 font-display text-4xl leading-tight">Olá, <span className="italic">{name}</span>.</h1>
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1 text-xs text-white/80"><span className={`size-1.5 rounded-full ${tone}`} />{status}</span>
            <span className="text-[11px] text-white/40">Horário oficial</span>
          </div>
          <p className="mt-5 text-center text-6xl font-light tabular-nums tracking-tight" aria-live="off">{now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}<span className="text-2xl text-white/35">:{String(now.getSeconds()).padStart(2, "0")}</span></p>
          <div className="mt-6">
            <div className="flex justify-between text-xs"><span className="text-white/50">Trabalhado hoje</span><span className="tabular-nums text-white/80">{fmtMin(day.workedMinutes)} <span className="text-white/35">/ {fmtMin(expectedMinutes)}</span></span></div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-teal to-brand transition-all duration-700" style={{ width: `${pct}%` }} /></div>
          </div>
        </section>

        <section className="space-y-3">
          <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-white/[0.04] p-1" role="radiogroup" aria-label="Tipo de marcação">
            {steps.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={punch === k} onClick={() => setChoice(k)} className={`rounded-lg px-1 py-2 text-[11px] font-medium leading-tight transition ${punch === k ? "bg-cream text-ink" : "text-white/55 hover:text-white"}`}>
                {SHORT[k]}{k === suggested && <span className="block text-[9px] font-normal opacity-60">sugerido</span>}
              </button>
            ))}
          </div>
          <button onClick={submit} disabled={pending} className="flex h-16 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-teal to-brand text-base font-semibold text-white shadow-[0_10px_40px_-10px_rgba(43,68,201,0.7)] transition active:scale-[0.99] disabled:opacity-70"><Fingerprint size={22} />{pending ? "Confirmando com o servidor…" : (SHORT[punch] ? `Registrar ${LABEL[punch]!.toLowerCase()}` : "Registrar ponto")}</button>
          {msg && <p role="status" className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm ${msg.ok ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300"}`}>{msg.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <WifiOff size={16} className="mt-0.5 shrink-0" />}{msg.text}</p>}
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <h2 className="text-[11px] uppercase tracking-[0.25em] text-white/40">Jornada de hoje</h2>
          <ol className="mt-4 grid grid-cols-4 gap-2">
            {steps.map((k) => { const r = at(k); return (
              <li key={k} className="text-center">
                <span className={`mx-auto flex size-8 items-center justify-center rounded-full border ${r ? "border-teal bg-teal/15 text-teal" : "border-white/15 text-white/25"}`}>{r ? <CheckCircle2 size={15} /> : <Clock size={14} />}</span>
                <p className="mt-2 text-[10px] text-white/45">{SHORT[k]}</p>
                <p className={`text-sm tabular-nums ${r ? "text-white" : "text-white/25"}`}>{r ? new Date(r.recorded_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "--:--"}</p>
              </li>); })}
          </ol>
          {records.length > 0 && (
            <ul className="mt-5 space-y-2 border-t border-white/10 pt-4">
              {records.map((r) => (
                <li key={r.id} className="flex items-center justify-between text-xs">
                  <span className="text-white/70">{LABEL[r.punch]} · <span className="tabular-nums">{new Date(r.recorded_at).toLocaleTimeString("pt-BR")}</span>{r.location_flag === "fora_da_area" && <span className="ml-2 inline-flex items-center gap-1 text-amber-300"><MapPin size={11} />fora da área</span>}</span>
                  <span className="font-mono text-white/30">NSR {r.nsr}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <nav className="fixed inset-x-0 bottom-0 border-t border-white/10 bg-ink/90 backdrop-blur" aria-label="Menu">
        <div className="mx-auto grid max-w-md grid-cols-5 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2">
          {NAV.map(([href, label, Icon]) => (
            <a key={href} href={href} aria-current={href === "/ponto" ? "page" : undefined} className={`flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] transition ${href === "/ponto" ? "text-cream" : "text-white/45 hover:text-white"}`}><Icon size={19} strokeWidth={1.75} />{label}</a>
          ))}
        </div>
      </nav>
    </div>
  );
}
