import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { exportTable, toCsv } from "@/lib/reports";

const q = z.object({ type: z.enum(["espelho", "mensal", "extras"]), f: z.enum(["csv", "xlsx"]), m: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), e: z.string().uuid().optional(), d: z.string().uuid().optional() });

export async function GET(req: NextRequest) {
  const ctx = await requireUser();
  if (!ctx) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const p = q.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!p.success) return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  // Funcionário só exporta o próprio espelho; RLS garante o escopo dos demais perfis
  if (ctx.profile.role === "funcionario" && p.data.type !== "espelho") return NextResponse.json({ error: "Sem permissão." }, { status: 403 });

  let t;
  try { t = await exportTable(ctx.sb, p.data.type, p.data.m, { employee: p.data.e, department: p.data.d }); }
  catch { return NextResponse.json({ error: "Não foi possível gerar o arquivo." }, { status: 404 }); }
  const name = t.title.normalize("NFD").replace(/[^\w\s-]/g, "").replace(/\s+/g, "_");
  const issued = `Emitido em ${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`;

  if (p.data.f === "csv") {
    return new NextResponse(toCsv(t.head, t.rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" } });
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = "ALL.ECOMM Time";
  const ws = wb.addWorksheet(p.data.type === "espelho" ? "Espelho" : p.data.type === "extras" ? "Extras" : "Mensal");
  ws.addRow(["ALL.ECOMM TIME"]).font = { bold: true, size: 14, color: { argb: "FF2B44C9" } };
  for (const line of [...t.meta, issued]) ws.addRow([line]).font = { color: { argb: "FF64748B" } };
  ws.addRow([]);
  const h = ws.addRow(t.head);
  h.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2B44C9" } }; });
  for (const r of t.rows) ws.addRow(r.map((v) => v ?? ""));
  ws.columns.forEach((c, i) => { c.width = Math.min(48, Math.max(10, ...t.rows.map((r) => String(r[i] ?? "").length + 2), t.head[i]!.length + 2)); });
  ws.views = [{ state: "frozen", ySplit: t.meta.length + 3 }];
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } });
}
