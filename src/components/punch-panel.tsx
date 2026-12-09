"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { CheckCircle2, Clock, MapPin, WifiOff } from "lucide-react";
import { registerPunch, logout } from "@/lib/actions";
import { computeDay, fmtMin, suggestNext } from "@/lib/engine/journey";

type Rec = { id: string; nsr: number; recorded_at: string; punch: string; location_flag: string | null; time_receipts: { hash: string } | null };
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

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 p-5 pb-24">
      <header className="flex items-center justify-between">
        <div><p className="muted">{now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p><h1 className="text-xl font-semibold">Olá, {name}</h1></div>
        <nav className="flex gap-4"><a href="/notificacoes" className="muted hover:text-navy">Avisos</a><a href="/extras" className="muted hover:text-navy">Extras</a><a href="/meu-espelho" className="muted hover:text-navy">Espelho</a><a href="/solicitacoes" className="muted hover:text-navy">Solicitar ajuste</a><form action={logout}><button className="muted hover:text-navy">Sair</button></form></nav>
      </header>

      <section className="card text-center">
        <p className="font-mono text-6xl font-semibold tabular-nums tracking-tight" aria-live="off">{now.toLocaleTimeString("pt-BR")}</p>
        <div className="mt-4 grid grid-cols-2 gap-3 text-left text-sm">
          <div><p className="muted">Situação</p><p className="font-medium">{status}</p></div>
          <div><p className="muted">Trabalhado / previsto</p><p className="font-medium tabular-nums">{fmtMin(day.workedMinutes)} / {fmtMin(expectedMinutes)}</p></div>
        </div>
      </section>

      <section className="space-y-2">
        <label className="label" htmlFor="tipo">Tipo de marcação (sugerido: {LABEL[suggested]})</label>
        <select id="tipo" className="input" value={punch} onChange={(e) => setChoice(e.target.value)}>
          {Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button onClick={submit} disabled={pending} className="btn h-16 w-full text-base"><Clock size={20} />{pending ? "Confirmando com o servidor…" : "Registrar ponto"}</button>
        {msg && <p role="status" className={`flex items-start gap-2 rounded-md px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-ok dark:bg-green-950/40" : "bg-red-50 text-bad dark:bg-red-950/40"}`}>{msg.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <WifiOff size={16} className="mt-0.5 shrink-0" />}{msg.text}</p>}
      </section>

      <section className="card">
        <h2 className="mb-3 text-sm font-semibold">Registros de hoje</h2>
        {records.length === 0 ? <p className="muted">Nenhuma marcação ainda.</p> : (
          <ol className="space-y-3 border-l border-slate-200 pl-4 dark:border-slate-700">
            {records.map((r) => (
              <li key={r.id} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand" />
                <p className="text-sm font-medium">{LABEL[r.punch]} · <span className="tabular-nums">{new Date(r.recorded_at).toLocaleTimeString("pt-BR")}</span></p>
                <p className="text-xs text-slate-500">NSR {r.nsr} · {r.time_receipts?.hash.slice(0, 16)}{r.location_flag === "fora_da_area" && <span className="ml-2 inline-flex items-center gap-1 text-warn"><MapPin size={12} />fora da área</span>}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
