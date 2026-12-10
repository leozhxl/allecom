import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { securityAudit } from "./secure";

/**
 * Reconhecimento facial do ponto.
 * - O rosto vira, no aparelho, um vetor de 128 números (descritor). A COMPARAÇÃO é feita aqui no servidor,
 *   contra o cadastro, que nunca é enviado ao aparelho.
 * - Biometria é dado sensível (LGPD art. 11): bucket privado, acesso só pelo servidor, consentimento registrado.
 */
export const FACE_BUCKET = "biometria";
export const FACE_THRESHOLD = 0.5; // distância euclidiana máxima para considerar a mesma pessoa

export const descriptorSchema = z.array(z.number().finite()).length(128);
export const photoSchema = z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(400_000);
export const faceInput = z.object({ descriptor: descriptorSchema, photo: photoSchema, live: z.boolean(), force: z.boolean().optional() });
export type FaceInput = z.infer<typeof faceInput>;
export type FaceTemplate = { descriptors: number[][]; enrolledAt: string; by: string | null; consent: true };
export type FaceStatus = "ok" | "nao_confere" | "sem_cadastro";

const dist = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]!) ** 2, 0));
const toBytes = (dataUrl: string) => Buffer.from(dataUrl.split(",")[1]!, "base64");

async function ensureBucket(svc: SupabaseClient) {
  const { data } = await svc.storage.getBucket(FACE_BUCKET);
  if (!data) await svc.storage.createBucket(FACE_BUCKET, { public: false, fileSizeLimit: 500_000 });
}

export async function getTemplate(svc: SupabaseClient, employeeId: string): Promise<FaceTemplate | null> {
  const { data } = await svc.storage.from(FACE_BUCKET).download(`cadastro/${employeeId}.json`);
  if (!data) return null;
  try { return JSON.parse(await data.text()) as FaceTemplate; } catch { return null; }
}

export async function saveTemplate(svc: SupabaseClient, employeeId: string, descriptors: number[][], photo: string, by: string | null) {
  await ensureBucket(svc);
  const t: FaceTemplate = { descriptors, enrolledAt: new Date().toISOString(), by, consent: true };
  const a = await svc.storage.from(FACE_BUCKET).upload(`cadastro/${employeeId}.json`, JSON.stringify(t), { upsert: true, contentType: "application/json" });
  const b = await svc.storage.from(FACE_BUCKET).upload(`cadastro/${employeeId}.jpg`, toBytes(photo), { upsert: true, contentType: "image/jpeg" });
  if (a.error || b.error) throw new Error("Falha ao salvar o cadastro facial.");
}

export async function removeTemplate(svc: SupabaseClient, employeeId: string) {
  await svc.storage.from(FACE_BUCKET).remove([`cadastro/${employeeId}.json`, `cadastro/${employeeId}.jpg`]);
}

/** Menor distância entre o rosto da batida e as amostras do cadastro. */
export async function checkFace(svc: SupabaseClient, employeeId: string, descriptor: number[]): Promise<{ status: FaceStatus; distance: number | null }> {
  const t = await getTemplate(svc, employeeId);
  if (!t?.descriptors.length) return { status: "sem_cadastro", distance: null };
  const d = Math.min(...t.descriptors.map((x) => dist(x, descriptor)));
  return { status: d <= FACE_THRESHOLD ? "ok" : "nao_confere", distance: Math.round(d * 1000) / 1000 };
}

/** Guarda a foto da batida e registra o resultado no histórico de segurança (imutável). */
export async function logPunchFace(svc: SupabaseClient, row: { companyId: string; employeeId: string; recordId: string; deviceId?: string | null; actor?: string | null }, face: FaceInput | undefined, result: { status: FaceStatus | "sem_rosto"; distance: number | null }) {
  let photo: string | null = null;
  if (face) {
    await ensureBucket(svc);
    photo = `pontos/${new Date().toISOString().slice(0, 7)}/${row.recordId}.jpg`;
    const { error } = await svc.storage.from(FACE_BUCKET).upload(photo, toBytes(face.photo), { upsert: true, contentType: "image/jpeg" });
    if (error) photo = null;
  }
  await securityAudit(svc, {
    company_id: row.companyId, employee_id: row.employeeId, device_id: row.deviceId ?? null, actor: row.actor ?? null, event: "ponto_facial",
    data: { registro: row.recordId, resultado: result.status, distancia: result.distance, prova_de_vida: face?.live ?? false, forcado: !!face?.force, foto: photo },
  });
}

/**
 * Regra da batida: com cadastro facial, o rosto é obrigatório e precisa conferir.
 * Se não conferir, a pessoa pode tentar de novo ou "registrar mesmo assim" (force): o ponto entra e vai para conferência do RH.
 * Nunca impede um ponto legítimo — só exige a confirmação explícita e deixa tudo registrado.
 */
export async function gateFace(svc: SupabaseClient, employeeId: string, face: FaceInput | undefined, noFace = false): Promise<{ allow: true; result: { status: FaceStatus | "sem_rosto"; distance: number | null } } | { allow: false; error: string; face: "obrigatorio" | "nao_confere" }> {
  const has = !!(await getTemplate(svc, employeeId));
  if (!face && noFace) return { allow: true, result: { status: "sem_rosto", distance: null } }; // câmera indisponível: entra e vai para conferência
  if (!face) return has ? { allow: false, error: "Mostre o rosto para a câmera para registrar o ponto.", face: "obrigatorio" } : { allow: true, result: { status: "sem_cadastro", distance: null } };
  const r = await checkFace(svc, employeeId, face.descriptor);
  if (r.status === "nao_confere" && !face.force) return { allow: false, error: "O rosto não conferiu com o cadastro. Tente de novo, de frente e com boa luz.", face: "nao_confere" };
  return { allow: true, result: r };
}

export async function signedPhoto(svc: SupabaseClient, path: string | null | undefined) {
  if (!path) return null;
  const { data } = await svc.storage.from(FACE_BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
