"use client";
import { useEffect, useState } from "react";

/**
 * Abertura com a marca ALL.ECOMM. Exibida uma vez por sessão do navegador; nas navegações seguintes
 * um script no <head> esconde antes da pintura (sem piscar). Respeita "reduzir movimento".
 */
export function Splash() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (document.documentElement.classList.contains("no-splash")) { setGone(true); return; }
    sessionStorage.setItem("splash", "1");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setGone(true), reduce ? 600 : 2300);
    return () => clearTimeout(t);
  }, []);
  if (gone) return null;
  return (
    <div id="splash" aria-hidden className="splash fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black">
      <span className="splash-glow pointer-events-none absolute h-[min(520px,110vw)] w-[min(520px,110vw)]" />
      <div className="splash-logo relative overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/allecomm.jpg" alt="" width={320} height={320} className="h-[min(320px,70vw)] w-[min(320px,70vw)] object-cover" />
        <span className="splash-sweep absolute inset-0" />
      </div>
      <div className="relative -mt-14 h-[3px] w-40 overflow-hidden rounded-full bg-white/10">
        <div className="splash-bar h-full rounded-full" />
      </div>
    </div>
  );
}
