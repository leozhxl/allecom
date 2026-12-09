"use client";
import { useEffect, useRef, useState } from "react";

const OFFSET = -3 * 3600e3; // America/Sao_Paulo (sem horário de verão desde 2019)
const WEEK = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MONTH = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Mostrador analógico com ponteiro de segundos em varredura contínua (rAF). */
export function LuxClock() {
  const hRef = useRef<SVGGElement>(null), mRef = useRef<SVGGElement>(null), sRef = useRef<SVGGElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let raf = 0;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = () => {
      const t = Date.now() + OFFSET, day = ((t % 86400e3) + 86400e3) % 86400e3;
      const s = reduce ? Math.floor(day / 1000) % 60 : (day / 1000) % 60, m = (day / 60e3) % 60, h = (day / 3600e3) % 12;
      hRef.current?.setAttribute("transform", `rotate(${h * 30} 200 200)`);
      mRef.current?.setAttribute("transform", `rotate(${m * 6} 200 200)`);
      sRef.current?.setAttribute("transform", `rotate(${s * 6} 200 200)`);
      raf = requestAnimationFrame(tick);
    };
    tick(); setShown(true);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <svg viewBox="0 0 400 400" className={`h-full w-full transition-opacity duration-1000 ${shown ? "opacity-100" : "opacity-0"}`} aria-hidden>
      <defs>
        <linearGradient id="lc-brand" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8cf43f" /><stop offset=".5" stopColor="#13d6c3" /><stop offset="1" stopColor="#2b44c9" /></linearGradient>
        <radialGradient id="lc-dial" cx=".5" cy=".42" r=".6"><stop offset="0" stopColor="#1a1a1a" /><stop offset=".7" stopColor="#101010" /><stop offset="1" stopColor="#0b0b0b" /></radialGradient>
        <filter id="lc-shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000" floodOpacity=".6" /></filter>
      </defs>
      <circle cx="200" cy="200" r="196" fill="none" stroke="#f5f1ea" strokeOpacity=".06" />
      <circle cx="200" cy="200" r="186" fill="none" stroke="url(#lc-brand)" strokeWidth=".8" strokeOpacity=".7" />
      <circle cx="200" cy="200" r="178" fill="url(#lc-dial)" stroke="#f5f1ea" strokeOpacity=".08" />
      {Array.from({ length: 60 }, (_, i) => i % 5 ? <line key={i} x1="200" y1="30" x2="200" y2="36" stroke="#f5f1ea" strokeOpacity=".28" strokeWidth=".8" transform={`rotate(${i * 6} 200 200)`} />
        : <rect key={i} x="198" y="30" width="4" height={i % 15 ? 16 : 24} rx="1" fill="#f5f1ea" fillOpacity=".92" transform={`rotate(${i * 6} 200 200)`} />)}
      {([["12", 200, 82], ["3", 324, 210], ["6", 200, 336], ["9", 76, 210]] as const).map(([n, x, y]) => <text key={n} x={x} y={y} textAnchor="middle" fill="#f5f1ea" fillOpacity=".85" fontSize="26" style={{ fontFamily: "var(--font-display)" }}>{n}</text>)}
      <text x="200" y="128" textAnchor="middle" fill="#f5f1ea" fillOpacity=".9" fontSize="11" letterSpacing="4" fontWeight="600">ALL.ECOMM</text>
      <text x="200" y="142" textAnchor="middle" fill="url(#lc-brand)" fontSize="7" letterSpacing="3">TIME</text>
      <text x="200" y="280" textAnchor="middle" fill="#f5f1ea" fillOpacity=".35" fontSize="7" letterSpacing="3">SÃO PAULO · UTC−3</text>
      <g filter="url(#lc-shadow)">
        <g ref={hRef}><path d="M196 214 L197.5 112 Q200 104 202.5 112 L204 214 Z" fill="#f5f1ea" /></g>
        <g ref={mRef}><path d="M197.5 218 L198.6 62 Q200 56 201.4 62 L202.5 218 Z" fill="#f5f1ea" /></g>
        <g ref={sRef}><line x1="200" y1="236" x2="200" y2="50" stroke="#8cf43f" strokeWidth="1.2" /><circle cx="200" cy="236" r="4" fill="#8cf43f" /></g>
      </g>
      <circle cx="200" cy="200" r="6" fill="#8cf43f" /><circle cx="200" cy="200" r="2.2" fill="#0a0a0a" />
    </svg>
  );
}

/** Hora e data em texto, atualizadas a cada segundo. */
export function ClockText() {
  const [t, setT] = useState<number | null>(null);
  useEffect(() => { setT(Date.now()); const i = setInterval(() => setT(Date.now()), 1000); return () => clearInterval(i); }, []);
  if (t === null) return <span className="invisible">00:00:00</span>;
  const d = new Date(t + OFFSET);
  return (
    <span className="tabular-nums">
      {pad(d.getUTCHours())}:{pad(d.getUTCMinutes())}<span className="text-white/35">:{pad(d.getUTCSeconds())}</span>
      <span className="mt-1 block text-white/40">{WEEK[d.getUTCDay()]}, {d.getUTCDate()} de {MONTH[d.getUTCMonth()]}</span>
    </span>
  );
}
