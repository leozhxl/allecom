"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, KeyRound, Loader2, QrCode, ScanFace, XCircle } from "lucide-react";
import { terminalFacePunch, type FaceTerminalResult } from "@/lib/face-terminal";
import { ear, loadApi } from "./face-capture";

const hm = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/**
 * Modo rosto do terminal: câmera sempre ligada. A pessoa olha, pisca e pronto —
 * o servidor identifica quem é e registra a próxima marcação. Nada é marcado sem rosto presente e piscada.
 */
export function TerminalFace({ clock, onPin, onQr }: { clock: React.ReactNode; onPin: () => void; onQr: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"carregando" | "aguardando" | "rosto" | "enviando">("carregando");
  const [result, setResult] = useState<FaceTerminalResult | null>(null);
  const [camError, setCamError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null, stop = false;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
        const v = video.current!; v.srcObject = stream; await v.play();
        const f = await loadApi();
        const opts = new f.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.55 });
        let open = 0, closed = false, best: { desc: number[]; score: number } | null = null, miss = 0;
        setState("aguardando");
        while (!stop) {
          const r = await f.detectSingleFace(v, opts).withFaceLandmarks().withFaceDescriptor();
          if (stop) break;
          if (!r || r.detection.box.width < v.videoWidth * 0.2) {
            if (++miss > 4) { open = 0; closed = false; best = null; setState("aguardando"); }
            await sleep(150); continue;
          }
          miss = 0; setState("rosto");
          const e = (ear(r.landmarks.getLeftEye()) + ear(r.landmarks.getRightEye())) / 2;
          open = Math.max(open * 0.98, e);
          if (!closed && (!best || r.detection.score > best.score)) best = { desc: Array.from(r.descriptor), score: r.detection.score };
          if (e < open * 0.72) closed = true;
          else if (closed && e > open * 0.88 && best) {
            setState("enviando");
            const c = document.createElement("canvas"); c.width = 320; c.height = Math.round((v.videoHeight / v.videoWidth) * 320);
            const g = c.getContext("2d")!; g.translate(320, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, c.width, c.height);
            const res = await terminalFacePunch({ descriptor: best.desc, photo: c.toDataURL("image/jpeg", 0.72), live: true, idem: crypto.randomUUID() }).catch(() => ({ ok: false, reason: "erro", error: "Sem conexão. Use o PIN ou tente de novo." }) as FaceTerminalResult);
            if (res.ok) navigator.vibrate?.(60);
            setResult(res);
            await sleep(res.ok ? 4000 : 3000);
            setResult(null); open = 0; closed = false; best = null;
            // espera a pessoa sair da frente antes de ler o próximo rosto
            for (let i = 0; i < 20 && !stop; i++) { const s = await f.detectSingleFace(v, opts); if (!s) break; await sleep(200); }
            setState("aguardando");
          }
        }
      } catch { setCamError("Não foi possível abrir a câmera deste terminal. Use matrícula e PIN."); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const ok = result?.ok === true;
  return (
    <main className="grain relative grid min-h-dvh overflow-hidden bg-ink text-cream lg:grid-cols-[1fr_1.1fr]">
      <section className="relative flex flex-col justify-between p-10 xl:p-16">
        {clock}
        <div className="flex flex-wrap gap-3">
          <button onClick={onPin} className="flex items-center gap-2 border border-white/15 px-5 py-3 text-sm text-white/80 hover:border-teal"><KeyRound className="h-4 w-4" />Matrícula e PIN</button>
          <button onClick={onQr} className="flex items-center gap-2 border border-white/15 px-5 py-3 text-sm text-white/80 hover:border-teal"><QrCode className="h-4 w-4" />QR Code do celular</button>
        </div>
      </section>
      <section className="relative flex flex-col items-center justify-center gap-8 bg-[#0d0d0d]/80 p-10 lg:border-l lg:border-white/[0.06]">
        <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.32em] text-white/45"><ScanFace className="h-4 w-4" />Ponto por reconhecimento facial</p>
        <div className={`relative size-[min(60vh,40vw,460px)] min-h-[260px] min-w-[260px] rounded-full p-1.5 transition-colors duration-300 ${ok ? "bg-lime" : result ? "bg-red-400" : state === "rosto" || state === "enviando" ? "bg-gradient-to-br from-teal to-brand" : "bg-white/10"}`}>
          <video ref={video} playsInline muted className="size-full rounded-full object-cover [transform:scaleX(-1)]" />
          {result && (
            <div className={`absolute inset-1.5 flex flex-col items-center justify-center rounded-full text-center backdrop-blur-sm ${ok ? "bg-ink/80" : "bg-ink/85"}`}>
              {ok ? <CheckCircle2 className="h-16 w-16 text-lime" strokeWidth={1.5} /> : <XCircle className="h-16 w-16 text-red-300" strokeWidth={1.5} />}
              {result.ok ? (
                <>
                  <p className="mt-4 text-sm uppercase tracking-[0.3em] text-lime">{result.repeated ? "Já registrado" : "Acesso liberado"}</p>
                  <p className="mt-2 font-display text-5xl">{result.name}</p>
                  <p className="mt-3 text-lg text-white/75">{result.label} · <span className="tabular-nums">{hm(result.at)}</span></p>
                </>
              ) : <p className="mt-4 max-w-[75%] text-lg text-red-200">{result.error}</p>}
            </div>
          )}
        </div>
        <p className="h-8 text-center text-xl text-white/80">
          {camError ?? (result ? "" : state === "carregando" ? <span className="inline-flex items-center gap-2"><Loader2 className="h-5 w-5 animate-spin" />Preparando…</span> : state === "aguardando" ? "Olhe para a câmera" : state === "rosto" ? "Agora pisque os olhos" : "Reconhecendo…")}
        </p>
      </section>
    </main>
  );
}
