"use client";
import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Registra o service worker e oferece instalar como aplicativo (Android/desktop via prompt; iOS com instrução). */
export function PwaInstall() {
  const [evt, setEvt] = useState<BIP | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true);
  useEffect(() => {
    navigator.serviceWorker?.register("/sw.js").catch(() => null);
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent));
    const h = (e: Event) => { e.preventDefault(); setEvt(e as BIP); };
    window.addEventListener("beforeinstallprompt", h);
    window.addEventListener("appinstalled", () => setInstalled(true));
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  if (installed || (!evt && !ios)) return null;
  return (
    <div className="border border-white/10 p-4">
      <p className="flex items-center gap-2 text-sm text-cream"><Download className="h-4 w-4 text-lime" strokeWidth={1.5} />Instale o app na tela inicial</p>
      {evt ? (
        <button onClick={async () => { await evt.prompt(); const c = await evt.userChoice; if (c.outcome === "accepted") setInstalled(true); }} className="mt-3 h-10 w-full border border-lime/40 text-sm text-lime hover:bg-lime/10">Instalar ALL.ECOMM Time</button>
      ) : (
        <p className="mt-2 flex items-center gap-1 text-xs text-white/50">No Safari, toque em <Share className="inline h-3.5 w-3.5" /> Compartilhar e depois em “Adicionar à Tela de Início”.</p>
      )}
    </div>
  );
}
