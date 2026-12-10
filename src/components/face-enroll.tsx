"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ScanFace } from "lucide-react";
import { enrollFace, removeFace } from "@/lib/face-actions";
import { FaceCapture, loadApi, type FaceEnroll } from "./face-capture";

export function FaceEnrollCard({ id, name, enrolledAt, photo }: { id: string; name: string; enrolledAt: string | null; photo: string | null }) {
  const router = useRouter();
  const [consent, setConsent] = useState(false);
  const [cam, setCam] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => { const t = setTimeout(() => loadApi().catch(() => null), 1500); return () => clearTimeout(t); }, []); // baixa o reconhecimento em segundo plano
  return (
    <section className="card space-y-4">
      <div className="flex items-start gap-4">
        {photo ? <img src={photo} alt={`Rosto cadastrado de ${name}`} className="size-16 rounded-full object-cover" /> : <span className="flex size-16 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800"><ScanFace size={26} /></span>}
        <div>
          <h2 className="text-sm font-semibold">Reconhecimento facial</h2>
          <p className="muted mt-1 text-sm">{enrolledAt ? <>Rosto cadastrado em {new Date(enrolledAt).toLocaleString("pt-BR")}. A cada batida, o sistema confere se é {name.split(" ")[0]}.</> : "Rosto ainda não cadastrado. Até cadastrar, as batidas entram sem conferência do rosto."}</p>
        </div>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" /><span>{name.split(" ")[0]} está presente e <b>autorizou por escrito</b> o uso da biometria facial para o registro de ponto (LGPD).</span></label>
      <div className="flex flex-wrap gap-2">
        <button className="btn" disabled={!consent || pending} onClick={() => { setMsg(null); setCam(true); }}><ScanFace size={16} />{enrolledAt ? "Cadastrar de novo" : "Cadastrar rosto"}</button>
        {enrolledAt && <form action={removeFace}><input type="hidden" name="id" value={id} /><button className="btn bg-transparent text-bad ring-1 ring-red-200 hover:bg-red-50">Apagar biometria</button></form>}
      </div>
      {msg && <p role="status" className={`rounded-md px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-ok dark:bg-emerald-950/30" : "bg-red-50 text-bad dark:bg-red-950/40"}`}>{msg.t}</p>}
      {cam && <FaceCapture mode="enroll" title={`Cadastro do rosto · ${name.split(" ")[0]}`} onCancel={() => setCam(false)} onDone={(r) => {
        setCam(false);
        const f = r as FaceEnroll;
        start(async () => {
          const res = await enrollFace({ employeeId: id, descriptors: f.descriptors, photo: f.photo, consent });
          setMsg("ok" in res ? { ok: true, t: "Rosto cadastrado. A partir de agora, a batida confere o rosto." } : { ok: false, t: res.error });
          router.refresh();
        });
      }} />}
    </section>
  );
}
