"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2, ScanFace, X } from "lucide-react";

export type FaceShot = { descriptor: number[]; photo: string; live: boolean };
export type FaceEnroll = { descriptors: number[][]; photo: string };
type Point = { x: number; y: number };

// Modelos carregados uma vez por aba (≈7 MB, ficam no cache do navegador)
let api: Promise<typeof import("@vladmandic/face-api")> | null = null;
export function loadApi() {
  api ??= import("@vladmandic/face-api").then(async (f) => {
    // GPU (WebGL) é várias vezes mais rápida que a CPU no celular
    const tf = f.tf as unknown as { setBackend(b: string): Promise<boolean>; ready(): Promise<void> };
    try { await tf.setBackend("webgl"); } catch { /* usa o padrão */ }
    await tf.ready();
    await Promise.all([f.nets.tinyFaceDetector.loadFromUri("/models"), f.nets.faceLandmark68Net.loadFromUri("/models"), f.nets.faceRecognitionNet.loadFromUri("/models")]);
    // Aquecimento: a 1ª análise compila os programas da GPU (lenta); fazemos agora, em segundo plano
    const c = document.createElement("canvas"); c.width = c.height = 224;
    try { await f.detectSingleFace(c, new f.TinyFaceDetectorOptions({ inputSize: 224 })).withFaceLandmarks().withFaceDescriptor(); await f.computeFaceDescriptor(c); } catch { /* só aquecimento */ }
    return f;
  });
  return api;
}

const d = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** Abertura do olho (EAR): cai bruscamente quando a pessoa pisca. */
export const ear = (e: Point[]) => (d(e[1]!, e[5]!) + d(e[2]!, e[4]!)) / (2 * d(e[0]!, e[3]!));

/**
 * Câmera frontal + reconhecimento no aparelho. Prova de vida: a pessoa precisa PISCAR.
 * punch → devolve 1 descritor + foto. enroll → 3 amostras do rosto + foto de referência.
 */
export function FaceCapture({ mode, title, onDone, onCancel }: { mode: "punch" | "enroll"; title?: string; onDone: (r: FaceShot | FaceEnroll) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [hint, setHint] = useState("Preparando a câmera…");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const done = useRef(onDone); done.current = onDone;

  useEffect(() => {
    let stream: MediaStream | null = null, stop = false;
    (async () => {
      try {
        const apiP = loadApi(); // baixa os modelos enquanto a câmera abre
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
        if (stop) return;
        const v = video.current!; v.srcObject = stream; await v.play();
        setHint("Carregando reconhecimento…");
        const f = await apiP;
        const opts = new f.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });
        const samples: number[][] = [];
        let open = 0, closedSeen = false, live = false, best: { desc: number[]; score: number } | null = null, last = 0;
        const started = Date.now();
        while (!stop) {
          const r = await f.detectSingleFace(v, opts).withFaceLandmarks().withFaceDescriptor();
          if (stop) break;
          if (!r) { setHint("Posicione o rosto dentro do círculo"); await new Promise((x) => setTimeout(x, 100)); continue; }
          const box = r.detection.box;
          if (box.width < v.videoWidth * 0.2) { setHint("Aproxime o rosto da câmera"); continue; }
          const e = (ear(r.landmarks.getLeftEye()) + ear(r.landmarks.getRightEye())) / 2;
          open = Math.max(open * 0.98, e); // abertura de referência (olho aberto)
          const eyesClosed = e < open * 0.72, eyesOpen = e > open * 0.85;
          if (eyesClosed) closedSeen = true;
          else if (closedSeen && e > open * 0.88) live = true;
          const desc = Array.from(r.descriptor);
          // Amostras só com o olho aberto — a coleta continua antes e depois da piscada
          if (eyesOpen && (!best || r.detection.score > best.score)) best = { desc, score: r.detection.score };
          if (mode === "enroll" && eyesOpen && Date.now() - last > 350 && r.detection.score > 0.6) { samples.push(desc); last = Date.now(); }
          const got = mode === "enroll" ? Math.min(samples.length, 3) / 3 : best ? 1 : 0;
          setProgress(Math.min(1, got * 0.6 + (live ? 0.4 : 0)));
          setHint(live ? (got < 1 ? "Fique parado olhando para a câmera" : "Pronto!") : mode === "enroll" && got < 1 ? "Fique parado olhando para a câmera" : "Agora pisque os olhos devagar");
          const enough = mode === "enroll" ? samples.length >= 3 : !!best;
          if (enough && (live || Date.now() - started > (mode === "enroll" ? 8000 : 15000))) {
            const c = document.createElement("canvas"); const w = 320; c.width = w; c.height = Math.round((v.videoHeight / v.videoWidth) * w);
            const g = c.getContext("2d")!; g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, c.width, c.height);
            const photo = c.toDataURL("image/jpeg", 0.72);
            stop = true;
            done.current(mode === "enroll" ? { descriptors: samples.slice(0, 5), photo } : { descriptor: best!.desc, photo, live });
            break;
          }
        }
      } catch (e) {
        setError((e as Error)?.name === "NotAllowedError" ? "Permita o uso da câmera para registrar o ponto (toque no cadeado da barra de endereço)." : "Não foi possível abrir a câmera neste aparelho.");
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [mode]);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-ink/95 p-6 text-cream backdrop-blur" role="dialog" aria-modal="true" aria-label="Reconhecimento facial">
      <button onClick={onCancel} className="absolute right-5 top-5 flex size-10 items-center justify-center rounded-full bg-white/10" aria-label="Cancelar"><X size={18} /></button>
      <p className="mb-6 flex items-center gap-2 text-[11px] uppercase tracking-[0.25em] text-white/50"><ScanFace size={14} />{title ?? (mode === "enroll" ? "Cadastro do rosto" : "Reconhecimento facial")}</p>
      <div className="relative size-72 max-w-[80vw] max-h-[80vw]">
        <video ref={video} playsInline muted className="size-full rounded-full object-cover [transform:scaleX(-1)]" />
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 -rotate-90"><circle cx="50" cy="50" r="48" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="2" /><circle cx="50" cy="50" r="48" fill="none" stroke="url(#fg)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${progress * 301.6} 301.6`} className="transition-all duration-300" /><defs><linearGradient id="fg"><stop offset="0" stopColor="#13d6c3" /><stop offset="1" stopColor="#2b44c9" /></linearGradient></defs></svg>
      </div>
      {error ? <p className="mt-8 max-w-xs text-center text-sm text-red-300">{error}</p> : <p className="mt-8 flex items-center gap-2 text-center text-base">{hint !== "Pronto!" && progress === 0 && <Loader2 size={16} className="animate-spin" />}{hint}</p>}
      <p className="mt-3 max-w-xs text-center text-xs text-white/40">{mode === "enroll" ? "Rosto de frente, boa luz, sem óculos escuros ou boné." : "De frente para a câmera, com boa luz."}</p>
    </div>
  );
}
