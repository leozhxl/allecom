import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { toCsv } from "@/lib/reports";
import { monthRange } from "@/lib/mirror";

/** Exportação bruta do registrador (somente superadmin). Não substitui o AFD oficial. */
export async function GET(req: NextRequest) {
  const ctx = await requireUser();
  if (!ctx || ctx.profile.role !== "superadmin") return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  const m = req.nextUrl.searchParams.get("m") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return NextResponse.json({ error: "Mês inválido." }, { status: 400 });
  const { from, to } = monthRange(m);
  const { data, error } = await ctx.sb.from("time_records").select("nsr, recorded_at, timezone, punch, origin, location_flag, employees(registration, cpf, full_name), time_receipts(hash, prev_hash)").gte("recorded_at", `${from}T00:00:00-03:00`).lte("recorded_at", `${to}T23:59:59-03:00`).order("nsr");
  if (error) return NextResponse.json({ error: "Falha na exportação." }, { status: 500 });
  const rows = (data ?? []).map((r) => {
    const e = r.employees as unknown as { registration: string; cpf: string | null; full_name: string } | null;
    const h = r.time_receipts as unknown as { hash: string; prev_hash: string | null } | null;
    const local = new Date(new Date(r.recorded_at).getTime() - 3 * 3600_000).toISOString().slice(0, 19) + "-03:00";
    return [r.nsr, local, r.timezone, e?.cpf ?? "", e?.registration ?? "", e?.full_name ?? "", r.punch, r.origin, r.location_flag ?? "", h?.hash ?? "", h?.prev_hash ?? ""];
  });
  return new NextResponse(toCsv(["NSR", "Data/hora", "Fuso", "CPF", "Matrícula", "Nome", "Tipo", "Origem", "Localização", "Hash", "Hash anterior"], rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="registros_originais_${m}.csv"`, "Cache-Control": "no-store" } });
}
