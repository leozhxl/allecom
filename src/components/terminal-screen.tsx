"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Wifi, WifiOff, KeyRound, ScanFace } from "lucide-react";
import { Kiosk } from "./kiosk";
import { TerminalFace } from "./terminal-face";

const OFFSET = -3 * 3600e3;
const pad = (n: number) => String(n).padStart(2, "0");
const WEEK = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MONTH = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
type Qr = { svg: string; exp: number };

export function TerminalScreen({ serverNow, name, unit }: { serverNow: string; name: string; unit: string | null }) {
  const offset = useRef(new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset.current);
  const [qr, setQr] = useState<Qr | null>(null);
  const [online, setOnline] = useState(true);
  const [mode, setMode] = useState<"face" | "qr" | "pin">("face"); // padrão: reconhecimento facial
  const [full, setFull] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);

  const refresh = useCallback(async () => {
    clearTimeout(timer.current);
    try {
      const r = await fetch("/terminal/qr", { cache: "no-store" });
      if (r.status === 401) { location.href = "/terminal/ativar"; return; }
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { svg: string; expiresAt: string; serverNow: string };
      offset.current = new Date(j.serverNow).getTime() - Date.now();
      const exp = new Date(j.expiresAt).getTime();
      setQr({ svg: j.svg, exp }); setOnline(true);
      timer.current = setTimeout(refresh, Math.max(1000, exp - (Date.now() + offset.current)));   // renova ao expirar (30s)
    } catch {
      setOnline(false);
      timer.current = setTimeout(refresh, 5000);
    }
  }, []);

  useEffect(() => { refresh(); return () => clearTimeout(timer.current); }, [refresh]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() + offset.current), 250); return () => clearInterval(t); }, []);
  useEffect(() => {
    const off = () => setOnline(false), on = () => refresh();
    const fs = () => setFull(!!document.fullscreenElement);
    addEventListener("offline", off); addEventListener("online", on); document.addEventListener("fullscreenchange", fs);
    return () => { removeEventListener("offline", off); removeEventListener("online", on); document.removeEventListener("fullscreenchange", fs); };
  }, [refresh]);
  // Modo PIN/QR volta sozinho para o rosto após 90s sem toque
  useEffect(() => {
    if (mode === "face") return;
    const reset = () => { clearTimeout(idle.current); idle.current = setTimeout(() => setMode("face"), 90000); };
    reset(); addEventListener("pointerdown", reset);
    return () => { clearTimeout(idle.current); removeEventListener("pointerdown", reset); };
  }, [mode]);

  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => null);
  const d = new Date(now + OFFSET);
  const left = qr ? Math.max(0, qr.exp - now) : 0;
  const stale = !qr || left === 0;

  const clock = (
    <>
      <header className="flex items-center justify-between">
        <img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="h-12 w-auto" />
        <div className="flex items-center gap-4 text-[11px] uppercase tracking-[0.24em]">
          <span className={`flex items-center gap-2 ${online ? "text-lime" : "text-red-300"}`}>{online ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}{online ? "Conectado" : "Sem conexão"}</span>
          <button onClick={toggleFull} aria-label={full ? "Sair da tela cheia" : "Tela cheia"} className="text-white/50 hover:text-cream">{full ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}</button>
        </div>
      </header>
      <div>
        <p className="text-[11px] uppercase tracking-[0.32em] text-white/45">{unit ? `${unit} · ` : ""}{name}</p>
        <p className="mt-6 text-[clamp(5rem,10vw,9rem)] font-extralight leading-none tracking-[-0.05em] tabular-nums">{pad(d.getUTCHours())}:{pad(d.getUTCMinutes())}<span className="text-[0.4em] text-white/30">:{pad(d.getUTCSeconds())}</span></p>
        <p className="mt-4 text-lg text-white/50 first-letter:uppercase">{WEEK[d.getUTCDay()]}, {d.getUTCDate()} de {MONTH[d.getUTCMonth()]}</p>
      </div>
    </>
  );
  if (mode === "face") return <TerminalFace clock={clock} onPin={() => setMode("pin")} onQr={() => setMode("qr")} />;

  if (mode === "pin") return (
    <div className="relative">
      <Kiosk serverNow={new Date(now).toISOString()} />
      <button onClick={() => setMode("face")} className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 border border-white/20 bg-ink/90 px-5 py-3 text-sm text-cream backdrop-blur"><ScanFace className="h-4 w-4" />Voltar ao reconhecimento facial</button>
    </div>
  );

  return (
    <main className="grain relative grid min-h-dvh overflow-hidden bg-ink text-cream lg:grid-cols-[1.1fr_1fr]">
      <span aria-hidden className="pointer-events-none absolute left-[-10%] top-[-20%] h-[80vh] w-[80vh] rounded-full bg-[radial-gradient(closest-side,rgba(19,214,195,0.10),transparent)]" />
      <section className="relative flex flex-col justify-between p-10 xl:p-16">
        <header className="flex items-center justify-between">
          <img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="h-12 w-auto" />
          <div className="flex items-center gap-4 text-[11px] uppercase tracking-[0.24em]">
            <span className={`flex items-center gap-2 ${online ? "text-lime" : "text-red-300"}`}>{online ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}{online ? "Conectado" : "Sem conexão"}</span>
            <button onClick={toggleFull} aria-label={full ? "Sair da tela cheia" : "Tela cheia"} className="text-white/50 hover:text-cream">{full ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}</button>
          </div>
        </header>
        <div>
          <p className="text-[11px] uppercase tracking-[0.32em] text-white/45">{unit ? `${unit} · ` : ""}{name}</p>
          <p className="mt-6 text-[clamp(5rem,11vw,10rem)] font-extralight leading-none tracking-[-0.05em] tabular-nums">{pad(d.getUTCHours())}:{pad(d.getUTCMinutes())}<span className="text-[0.4em] text-white/30">:{pad(d.getUTCSeconds())}</span></p>
          <p className="mt-4 text-lg text-white/50 first-letter:uppercase">{WEEK[d.getUTCDay()]}, {d.getUTCDate()} de {MONTH[d.getUTCMonth()]}</p>
        </div>
        <ol className="grid max-w-2xl grid-cols-3 gap-8 border-t border-white/10 pt-6 text-sm text-white/70">
          {["Abra a câmera do seu celular ativado", "Aponte para o QR Code ao lado", "Toque em “Registrar ponto”"].map((t, i) => <li key={t}><span className="block font-display text-3xl font-light text-teal">{i + 1}</span><span className="mt-2 block">{t}</span></li>)}
        </ol>
      </section>

      <section className="relative flex flex-col items-center justify-center gap-8 border-white/[0.06] bg-[#0d0d0d]/80 p-10 lg:border-l">
        <p className="text-[11px] uppercase tracking-[0.32em] text-white/45">Registro de ponto</p>
        <div className={`relative w-[min(56vh,34vw,440px)] min-w-[240px] bg-cream p-6 transition-opacity duration-300 [&_svg]:h-auto [&_svg]:w-full ${stale ? "opacity-20" : "opacity-100"}`}>
          {qr && <div aria-label="QR Code de registro de ponto" role="img" dangerouslySetInnerHTML={{ __html: qr.svg }} />}
          {!qr && <div className="aspect-square" />}
        </div>
        <div className="w-[min(56vh,34vw,440px)] min-w-[240px]">
          <div className="h-[3px] w-full bg-white/10"><div className="brand-line h-full" style={{ width: `${Math.min(100, (left / 30000) * 100)}%` }} /></div>
          <p className="mt-3 text-center text-xs tabular-nums text-white/45">{online ? (stale ? "Gerando novo código…" : `Novo código em ${Math.ceil(left / 1000)}s`) : "Sem conexão — use matrícula e PIN"}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-3"><button onClick={() => setMode("face")} className="flex items-center gap-2 border border-white/15 px-6 py-4 text-sm text-white/85 hover:border-teal"><ScanFace className="h-4 w-4" />Reconhecimento facial</button><button onClick={() => setMode("pin")} className="flex items-center gap-2 border border-white/15 px-6 py-4 text-sm text-white/85 hover:border-teal"><KeyRound className="h-4 w-4" />Matrícula e PIN</button></div>
      </section>
    </main>
  );
}
