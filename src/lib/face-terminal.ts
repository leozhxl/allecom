"use server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readTerminalSession } from "./terminal-session";
import { descriptorSchema, getTemplate, logPunchFace, photoSchema } from "./face";
import { suggestNext } from "./engine/journey";

const MATCH = 0.45;   // 1:N exige mais rigor que a conferência 1:1
const MARGIN = 0.06;  // o melhor precisa ganhar do segundo com folga, senão não arrisca
const REPEAT_MS = 2 * 60e3;
const LABEL: Record<string, string> = { entrada: "Entrada", inicio_intervalo: "Saída para o almoço", fim_intervalo: "Volta do almoço", saida: "Saída" };

// Cadastros faciais da empresa em memória por 60s (evita baixar tudo a cada rosto)
const cache = new Map<string, { at: number; list: { id: string; name: string; descs: number[][] }[] }>();
async function templates(svc: SupabaseClient, companyId: string) {
  const c = cache.get(companyId);
  if (c && Date.now() - c.at < 60e3) return c.list;
  const { data: emps } = await svc.from("employees").select("id, full_name").eq("company_id", companyId).eq("active", true);
  const list = (await Promise.all((emps ?? []).map(async (e) => ({ id: e.id as string, name: e.full_name as string, descs: (await getTemplate(svc, e.id))?.descriptors ?? [] })))).filter((x) => x.descs.length);
  cache.set(companyId, { at: Date.now(), list });
  return list;
}
const dist = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]!) ** 2, 0));

export type FaceTerminalResult =
  | { ok: true; name: string; punch: string; label: string; at: string; repeated: boolean }
  | { ok: false; reason: "terminal" | "desconhecido" | "vida" | "erro"; error: string };

/** Terminal da entrada: a pessoa olha para a tela, o sistema identifica quem é e registra a próxima marcação. */
export async function terminalFacePunch(input: { descriptor: number[]; photo: string; live: boolean; idem: string }): Promise<FaceTerminalResult> {
  const t = await readTerminalSession();
  if (!t) return { ok: false, reason: "terminal", error: "Terminal não autorizado. Ative o terminal novamente." };
  const p = z.object({ descriptor: descriptorSchema, photo: photoSchema, live: z.boolean(), idem: z.string().uuid() }).safeParse(input);
  if (!p.success) return { ok: false, reason: "erro", error: "Leitura inválida. Olhe para a câmera de novo." };
  if (!p.data.live) return { ok: false, reason: "vida", error: "Pisque os olhos devagar para confirmar." };

  const list = await templates(t.svc, t.terminal.company_id);
  const scored = list.map((x) => ({ ...x, d: Math.min(...x.descs.map((v) => dist(v, p.data.descriptor))) })).sort((a, b) => a.d - b.d);
  const best = scored[0], second = scored[1];
  if (!best || best.d > MATCH || (second && second.d - best.d < MARGIN)) return { ok: false, reason: "desconhecido", error: "Rosto não reconhecido. Chegue mais perto, com boa luz, ou use o PIN." };

  // Próxima marcação do dia (horário de São Paulo); se acabou de bater, não duplica
  const midnight = new Date(new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) + "T03:00:00Z");
  const { data: today } = await t.svc.from("time_records").select("punch, recorded_at").eq("employee_id", best.id).gte("recorded_at", midnight.toISOString()).order("recorded_at");
  const last = today?.at(-1);
  const first = best.name.split(" ")[0]!;
  if (last && Date.now() - new Date(last.recorded_at).getTime() < REPEAT_MS) return { ok: true, name: first, punch: last.punch, label: LABEL[last.punch] ?? "Registro", at: last.recorded_at, repeated: true };

  const punch = suggestNext(today?.length ?? 0);
  const { data, error } = await t.svc.rpc("register_punch", { p_punch: punch, p_origin: "terminal", p_idem: p.data.idem, p_employee: best.id, p_terminal: t.terminal.id }).single<{ record_id: string; recorded_at: string }>();
  if (error || !data) return { ok: false, reason: "erro", error: "Registro NÃO confirmado. Tente de novo." };
  await logPunchFace(t.svc, { companyId: t.terminal.company_id, employeeId: best.id, recordId: data.record_id }, { descriptor: p.data.descriptor, photo: p.data.photo, live: true }, { status: "ok", distance: Math.round(best.d * 1000) / 1000 }).catch(() => null);
  return { ok: true, name: first, punch, label: LABEL[punch]!, at: data.recorded_at, repeated: false };
}
