"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Truck, AlertTriangle, ChevronRight, ScanFace, LogOut, MapPin, Radio, ReceiptText, Smartphone, WifiOff } from "lucide-react";
import { devicePunch, deviceSignOut } from "@/lib/checkin";
import { computeDay, fmtMin, suggestNext } from "@/lib/engine/journey";
import type { CheckinRecord } from "@/lib/checkin-data";
import { PasskeySetup } from "./passkey-setup";
import { PwaInstall } from "./pwa-install";
import { FaceCapture, loadApi, type FaceShot } from "./face-capture";

const LABEL: Record<string, string> = { entrada: "Entrada", inicio_intervalo: "Início do intervalo", fim_intervalo: "Retorno do intervalo", saida: "Saída", extra: "Registro adicional" };
const INC: Record<string, string> = { localizacao: "fora da área", relogio_dispositivo: "relógio do celular divergente", sequencia: "sequência a revisar" };
const OFFSET = -3 * 3600e3;
const pad = (n: number) => String(n).padStart(2, "0");
const hms = (d: Date) => { const x = new Date(d.getTime() + OFFSET); return `${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}:${pad(x.getUTCSeconds())}`; };
const hm = (iso: string) => hms(new Date(iso)).slice(0, 5);
const WEEK = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MONTH = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const dateLabel = (d: Date) => { const x = new Date(d.getTime() + OFFSET); return `${WEEK[x.getUTCDay()]}, ${x.getUTCDate()} de ${MONTH[x.getUTCMonth()]}`; };

type Receipt = { id: string; nsr: number; recorded_at: string; punch: string; time_receipts: { hash: string } | null };
type Props = { name: string; device: string; presence: string | null; qrNotice: boolean; serverNow: string; records: CheckinRecord[]; expected: number; bank: number; receipts: Receipt[]; devices: { id: string; label: string; activated_at: string; last_seen_at: string | null; status: string }[]; hasPasskey: boolean };
type Done = { id: string; punch: string; at: string; nsr: number; hash: string; duplicate: boolean; terminal: string | null };

export function CheckinApp(p: Props) {
  const router = useRouter();
  const offset = useRef(new Date(p.serverNow).getTime() - Date.now()); // relógio exibido = servidor
  const [now, setNow] = useState(() => new Date(p.serverNow));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [picker, setPicker] = useState(false);
  const idem = useRef<{ key: string; punch: string } | null>(null);
  const pos = useRef<GeolocationPosition | null>(null);
  const [cam, setCam] = useState<string | null>(null); // tipo de marcação aguardando o rosto
  const [fails, setFails] = useState(0);
  const [shot, setShot] = useState<{ punch: string; face: FaceShot } | null>(null);
  useEffect(() => { const t = setTimeout(() => loadApi().catch(() => null), 1500); return () => clearTimeout(t); }, []); // baixa o reconhecimento em segundo plano

  useEffect(() => { const t = setInterval(() => setNow(new Date(Date.now() + offset.current)), 1000); return () => clearInterval(t); }, []);
  // Localização obtida antes do toque: o registro não espera o GPS e nunca é bloqueado por ele
  useEffect(() => { navigator.geolocation?.getCurrentPosition((g) => (pos.current = g), () => null, { timeout: 8000, maximumAge: 120000, enableHighAccuracy: true }); }, []);

  const suggested = suggestNext(p.records.length);
  const working = p.records.length % 2 === 1;
  const day = useMemo(() => computeDay([...p.records.map((r) => ({ at: new Date(r.recorded_at) })), ...(working ? [{ at: now }] : [])], { expectedMinutes: p.expected, perPunchTolerance: 5, dailyTolerance: 10, utcOffsetMinutes: -180 }), [p.records, now, p.expected, working]);
  const last = p.records.at(-1);
  const status = !last ? { t: "Jornada não iniciada", c: "bg-white/30" } : working ? { t: `Em jornada desde ${hm(last.recorded_at)}`, c: "bg-lime shadow-[0_0_10px_#8cf43f]" } : last.punch === "saida" ? { t: "Jornada encerrada", c: "bg-white/30" } : { t: `Em intervalo desde ${hm(last.recorded_at)}`, c: "bg-amber-400" };
  const hour = Number(hms(now).slice(0, 2));
  const greet = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  function register(punch: string, opts: { face?: FaceShot & { force?: boolean }; noFace?: boolean } = {}) {
    setPicker(false);
    // Mesma chave reaproveitada em novas tentativas do mesmo tipo até a confirmação → sem duplicidade
    if (!idem.current || idem.current.punch !== punch) idem.current = { key: crypto.randomUUID(), punch };
    const g = pos.current?.coords;
    start(async () => {
      setError(null);
      try {
        const r = await devicePunch({ punch: punch as never, idem: idem.current!.key, lat: g?.latitude, lng: g?.longitude, acc: g?.accuracy, clientAt: new Date().toISOString(), face: opts.face, noFace: opts.noFace });
        if (!r.ok) { if (r.relogin) router.replace("/app/entrar"); if (r.face === "nao_confere") setFails((f) => f + 1); setError(r.error); return; }
        idem.current = null; setFails(0); setShot(null);
        navigator.vibrate?.([30, 40, 30]);
        setDone({ ...r, punch });
        router.refresh();
      } catch {
        setError("Sem conexão. O ponto NÃO foi confirmado. Toque novamente quando a internet voltar.");
      }
    });
  }

  return (
    <main className="grain relative mx-auto min-h-dvh max-w-md overflow-hidden bg-ink px-6 pb-16 pt-6 text-cream">
      <span aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-96 w-96 rounded-full bg-[radial-gradient(closest-side,rgba(19,214,195,0.14),transparent)]" />
      <header className="relative flex items-center justify-between">
        <img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="h-9 w-auto" />
        <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.24em] text-white/40"><Smartphone className="h-3 w-3" strokeWidth={1.5} />Aparelho autorizado</span>
      </header>

      <section className="relative mt-10">
        <p className="text-sm text-white/45">{greet},</p>
        <h1 className="font-display text-[2.4rem] font-light leading-[1.05] tracking-[-0.01em]">{p.name.split(" ")[0]}</h1>
        <p className="mt-8 font-sans text-[4.25rem] font-extralight leading-none tracking-[-0.04em] tabular-nums" aria-live="off">{hms(now).slice(0, 5)}<span className="text-[2rem] text-white/30">:{hms(now).slice(6)}</span></p>
        <p className="mt-2 text-sm text-white/45 first-letter:uppercase">{dateLabel(now)}</p>
        <p className="mt-5 inline-flex items-center gap-2 border border-white/10 px-3 py-1.5 text-xs text-white/75"><span className={`h-1.5 w-1.5 rounded-full ${status.c}`} />{status.t}</p>
      </section>

      {p.presence && <p className="relative mt-6 flex items-center gap-2 border-l-2 border-teal bg-teal/10 px-3 py-2 text-xs text-teal"><Radio className="h-3.5 w-3.5" />Presença confirmada no terminal {p.presence}</p>}
      {p.qrNotice && !p.presence && <p className="relative mt-6 flex items-start gap-2 border-l-2 border-amber-400 bg-amber-400/10 px-3 py-2 text-xs text-amber-200"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />O QR lido expirou. Você pode registrar normalmente; a marcação só não terá a comprovação de presença no terminal.</p>}

      <section className="relative mt-8">
        <button onClick={() => setCam(suggested)} disabled={pending} className="group relative flex h-24 w-full items-center justify-between overflow-hidden bg-cream px-7 text-ink transition active:scale-[0.99] disabled:opacity-70">
          <span className="text-left">
            <span className="block text-[10px] uppercase tracking-[0.28em] text-ink/50">{pending ? "Confirmando com o servidor" : `Próxima: ${LABEL[suggested]}`}</span>
            <span className="mt-1 block font-display text-[1.75rem] leading-none">{pending ? "Registrando…" : "Registrar ponto"}</span>
          </span>
          <span className={`flex h-12 w-12 items-center justify-center rounded-full bg-ink text-cream ${pending ? "animate-pulse" : ""}`}><ScanFace className="h-6 w-6" strokeWidth={1.4} /></span>
          <span aria-hidden className="brand-line absolute inset-x-0 bottom-0 h-[3px]" />
        </button>
        <a href="/app/extras" className="mt-3 flex h-14 items-center justify-between border border-white/15 px-5 text-sm text-cream hover:border-lime"><span className="flex items-center gap-3"><Truck className="h-4 w-4 text-lime" strokeWidth={1.5} />Lançar carreta ou hora extra</span><ChevronRight className="h-4 w-4 text-white/40" /></a>
        <p className="mt-3 text-xs leading-relaxed text-white/45">Só o almoço (11:30–13:00) é batido. As pausas de 15 minutos da manhã e da tarde não precisam de registro e contam como hora trabalhada.</p>
        <button onClick={() => setPicker((v) => !v)} className="mt-4 text-xs text-white/45 underline-offset-4 hover:underline" aria-expanded={picker}>Registrar outro tipo de marcação</button>
        {picker && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {Object.entries(LABEL).filter(([k]) => k !== suggested).map(([k, v]) => <button key={k} onClick={() => { setPicker(false); setCam(k); }} disabled={pending} className="border border-white/15 px-3 py-3 text-left text-sm text-white/85 hover:border-teal">{v}</button>)}
          </div>
        )}
        {error && <p role="alert" className="mt-4 flex items-start gap-2 border-l-2 border-red-400 bg-red-500/10 px-3 py-2 text-sm text-red-200"><WifiOff className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
        {error && fails > 0 && shot && (
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <button onClick={() => setCam(shot.punch)} className="border border-white/15 px-4 py-2.5 text-white/85">Tentar de novo</button>
            {fails >= 2 && <button onClick={() => register(shot.punch, { face: { ...shot.face, force: true } })} className="border border-amber-300/40 px-4 py-2.5 text-amber-200">Registrar mesmo assim (vai para conferência)</button>}
          </div>
        )}
        <button onClick={() => register(suggested, { noFace: true })} disabled={pending} className="mt-4 block text-xs text-white/30 underline-offset-4 hover:underline">Câmera não funciona? Registrar sem reconhecimento</button>
        {cam && <FaceCapture mode="punch" title={`Registrar ${LABEL[cam]!.toLowerCase()}`} onCancel={() => setCam(null)} onDone={(r) => { const f = r as FaceShot; const k = cam; setCam(null); setShot({ punch: k, face: f }); register(k, { face: f }); }} />}
      </section>

      <dl className="relative mt-10 grid grid-cols-2 border-y border-white/10">
        <div className="border-r border-white/10 py-5 pr-4"><dt className="text-[10px] uppercase tracking-[0.24em] text-white/40">Trabalhadas hoje</dt><dd className="mt-2 text-2xl font-light tabular-nums">{fmtMin(day.workedMinutes)}<span className="text-sm text-white/35"> / {fmtMin(p.expected)}</span></dd></div>
        <div className="py-5 pl-5"><dt className="text-[10px] uppercase tracking-[0.24em] text-white/40">Banco de horas</dt><dd className={`mt-2 text-2xl font-light tabular-nums ${p.bank < 0 ? "text-red-300" : "text-cream"}`}>{p.bank > 0 ? "+" : ""}{fmtMin(p.bank)}</dd></div>
      </dl>

      <section className="relative mt-10">
        <h2 className="text-[10px] uppercase tracking-[0.28em] text-white/40">Registros do dia</h2>
        {p.records.length === 0 ? <p className="mt-4 text-sm text-white/40">Nenhuma marcação nesta jornada.</p> : (
          <ol className="mt-4 space-y-4 border-l border-white/10 pl-5">
            {p.records.map((r) => (
              <li key={r.id} className="relative">
                <span className="absolute -left-[24.5px] top-1.5 h-2 w-2 rounded-full bg-teal" />
                <a href={`/app/comprovante/${r.id}`} className="flex items-baseline justify-between gap-3">
                  <span><span className="text-sm text-white/90">{LABEL[r.punch]}</span><span className="block text-[11px] text-white/35">NSR {r.nsr}{r.terminal_id ? " · via terminal" : ""}{r.location_flag === "fora_da_area" && <span className="ml-1 inline-flex items-center gap-0.5 text-amber-300"><MapPin className="h-3 w-3" />fora da área</span>}</span></span>
                  <span className="text-lg font-light tabular-nums">{hm(r.recorded_at)}</span>
                </a>
                {r.inconsistencies.length > 0 && <p className="mt-1 text-[11px] text-amber-300/90">Sinalizado para o RH: {r.inconsistencies.map((i) => INC[i] ?? i).join(", ")}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="relative mt-10">
        <h2 className="text-[10px] uppercase tracking-[0.28em] text-white/40">Comprovantes</h2>
        <ul className="mt-3 divide-y divide-white/[0.06]">
          {p.receipts.length === 0 && <li className="py-3 text-sm text-white/40">Nenhum comprovante ainda.</li>}
          {p.receipts.map((r) => (
            <li key={r.id}><a href={`/app/comprovante/${r.id}`} className="flex items-center gap-3 py-3 text-sm"><ReceiptText className="h-4 w-4 text-white/35" strokeWidth={1.5} /><span className="flex-1"><span className="text-white/85">{LABEL[r.punch]}</span><span className="block text-[11px] text-white/35">{new Date(r.recorded_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {hm(r.recorded_at)} · NSR {r.nsr}</span></span><ChevronRight className="h-4 w-4 text-white/25" /></a></li>
          ))}
        </ul>
      </section>

      <div className="relative mt-10 space-y-3">
        {!p.hasPasskey && <PasskeySetup />}
        <PwaInstall />
      </div>

      <section className="relative mt-10">
        <h2 className="text-[10px] uppercase tracking-[0.28em] text-white/40">Aparelhos vinculados</h2>
        <ul className="mt-3 space-y-2 text-xs text-white/55">
          {p.devices.map((d) => <li key={d.id} className="flex justify-between gap-3"><span>{d.label}{d.label === p.device && d.status === "ativo" ? " (este)" : ""}</span><span className="text-white/35">{d.status === "ativo" ? `ativado em ${new Date(d.activated_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : "revogado"}</span></li>)}
        </ul>
        <p className="mt-3 text-[11px] text-white/35">Não reconhece algum aparelho? Procure o RH imediatamente.</p>
        <a href="/ajuda#funcionario" className="mt-4 block text-xs text-teal underline underline-offset-4">Dúvidas? Veja como usar o app</a>
        <form action={async () => { await deviceSignOut(); router.replace("/app/entrar"); }} className="mt-6"><button className="flex items-center gap-2 text-xs text-white/40 hover:text-white/70"><LogOut className="h-3.5 w-3.5" />Sair deste aparelho</button></form>
      </section>

      {done && <SuccessOverlay d={done} onClose={() => setDone(null)} />}
    </main>
  );
}

function SuccessOverlay({ d, onClose }: { d: Done; onClose: () => void }) {
  useEffect(() => { const t = setTimeout(onClose, 12000); return () => clearTimeout(t); }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Ponto registrado" className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink/95 px-8 text-center text-cream backdrop-blur-md">
      <svg viewBox="0 0 120 120" className="h-36 w-36" aria-hidden>
        <defs><linearGradient id="ok-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8cf43f" /><stop offset=".5" stopColor="#13d6c3" /><stop offset="1" stopColor="#2b44c9" /></linearGradient></defs>
        <circle cx="60" cy="60" r="54" fill="none" stroke="#ffffff14" strokeWidth="1" />
        <circle cx="60" cy="60" r="54" fill="none" stroke="url(#ok-g)" strokeWidth="2.5" strokeLinecap="round" className="ok-ring" transform="rotate(-90 60 60)" />
        <path d="M38 61 L53 75 L83 45" fill="none" stroke="#f5f1ea" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="ok-check" />
      </svg>
      <p className="fade-in-late mt-8 text-[10px] uppercase tracking-[0.32em] text-white/45">{d.duplicate ? "Já registrado anteriormente" : "Ponto registrado"}</p>
      <p className="fade-in-late mt-2 font-display text-4xl font-light">{LABEL[d.punch]}</p>
      <p className="fade-in-late mt-3 text-5xl font-extralight tabular-nums tracking-[-0.03em]">{hms(new Date(d.at))}</p>
      <p className="fade-in-late mt-4 text-xs text-white/45">NSR {d.nsr} · {d.hash.slice(0, 16)}…{d.terminal ? ` · terminal ${d.terminal}` : ""}</p>
      <p className="fade-in-late mt-1 text-[11px] text-white/30">Horário oficial do servidor</p>
      <div className="fade-in-late mt-10 flex w-full max-w-xs flex-col gap-3">
        <a href={`/app/comprovante/${d.id}`} className="flex h-12 items-center justify-center bg-cream text-sm font-medium text-ink">Ver comprovante</a>
        <button onClick={onClose} className="h-12 border border-white/15 text-sm text-white/80">Concluir</button>
      </div>
    </div>
  );
}
