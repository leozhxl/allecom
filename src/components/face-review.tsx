import { supabaseService } from "@/lib/supabase/server";
import { signedPhoto } from "@/lib/face";

const WHY: Record<string, string> = { nao_confere: "Rosto não conferiu", sem_rosto: "Sem câmera", sem_cadastro: "Sem rosto cadastrado" };

/** Batidas dos últimos 7 dias que precisam de conferência do rosto (com a foto tirada na hora). */
export async function FaceReview({ companyId }: { companyId: string }) {
  const svc = supabaseService();
  const { data } = await svc.from("security_audit_logs").select("id, at, data, employees(full_name)").eq("company_id", companyId).eq("event", "ponto_facial").gte("at", new Date(Date.now() - 7 * 86400e3).toISOString()).order("at", { ascending: false }).limit(200);
  const rows = (data ?? []).filter((r) => (r.data as { resultado: string }).resultado !== "ok").slice(0, 30);
  const items = await Promise.all(rows.map(async (r) => ({ ...r, url: await signedPhoto(svc, (r.data as { foto: string | null }).foto) })));
  return (
    <section className="card">
      <h2 className="text-sm font-semibold">Rostos para conferir · 7 dias</h2>
      <p className="muted mb-4 text-xs">Batidas que entraram sem o rosto confirmar. Veja a foto tirada na hora; se algo estiver errado, trate pelo espelho/solicitações.</p>
      {!items.length ? <p className="muted text-sm">Nada para conferir. Todas as batidas com rosto confirmado.</p> : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((r) => { const d = r.data as { resultado: string; distancia: number | null; prova_de_vida: boolean; forcado: boolean }; return (
          <li key={r.id} className="flex items-center gap-3 rounded-md border border-slate-200 p-3 dark:border-slate-800">
            {r.url ? <a href={r.url} target="_blank" rel="noreferrer"><img src={r.url} alt="Foto da batida" className="size-14 rounded-md object-cover" /></a> : <span className="flex size-14 items-center justify-center rounded-md bg-slate-100 text-[10px] text-slate-400 dark:bg-slate-800">sem foto</span>}
            <div className="min-w-0 text-sm">
              <p className="truncate font-medium">{(r.employees as unknown as { full_name: string } | null)?.full_name ?? "—"}</p>
              <p className="text-xs text-slate-500">{new Date(r.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}</p>
              <p className="text-xs text-amber-600 dark:text-amber-400">{WHY[d.resultado] ?? d.resultado}{d.forcado ? " · registrou mesmo assim" : ""}{!d.prova_de_vida && r.url ? " · sem piscada" : ""}</p>
            </div>
          </li>); })}</ul>
      )}
    </section>
  );
}
