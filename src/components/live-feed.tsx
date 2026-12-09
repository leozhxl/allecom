"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";

type Item = { name: string; punch: string; at: string };
const VERB: Record<string, string> = { entrada: "registrou entrada", inicio_intervalo: "iniciou o intervalo", fim_intervalo: "retornou do intervalo", saida: "encerrou a jornada", extra: "fez um registro adicional" };

export function LiveFeed({ initial }: { initial: Item[] }) {
  const [items, setItems] = useState(initial);
  useEffect(() => {
    const sb = supabaseBrowser();
    const ch = sb.channel("time_records").on("postgres_changes", { event: "INSERT", schema: "public", table: "time_records" }, async ({ new: r }) => {
      const { data } = await sb.from("employees").select("full_name").eq("id", r.employee_id).single(); // RLS filtra o que o gestor pode ver
      if (data) setItems((s) => [{ name: data.full_name, punch: r.punch, at: r.recorded_at }, ...s].slice(0, 15));
    }).subscribe();
    return () => { sb.removeChannel(ch); };
  }, []);
  if (!items.length) return <p className="muted">Nenhuma atividade recente.</p>;
  return (
    <ul className="space-y-2 text-sm">
      {items.map((i, k) => <li key={k} className="flex justify-between gap-2"><span><b className="font-medium">{i.name.split(" ")[0]}</b> {VERB[i.punch]}</span><span className="tabular-nums text-slate-500">{new Date(i.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span></li>)}
    </ul>
  );
}
