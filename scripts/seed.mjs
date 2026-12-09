// Inicializa a empresa e o superadministrador. Uso: node scripts/seed.mjs <email-do-admin> "<Nome completo>"
// Idempotente: pode rodar de novo sem duplicar dados.
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const [email, name = "Superadministrador"] = process.argv.slice(2);
if (!email) { console.error("Informe o e-mail do superadministrador."); process.exit(1); }
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = ({ data, error }, what) => { if (error) { console.error(`Falha em ${what}:`, error.message); process.exit(1); } return data; };

let company = must(await sb.from("companies").select("id").eq("name", "Allecom").maybeSingle(), "empresa");
company ??= must(await sb.from("companies").insert({ name: "Allecom" }).select("id").single(), "criar empresa");
must(await sb.from("company_settings").upsert({ company_id: company.id }, { onConflict: "company_id", ignoreDuplicates: true }), "configurações");

for (const n of ["Administrativo", "Operacional", "Comercial"]) must(await sb.from("departments").upsert({ company_id: company.id, name: n }, { onConflict: "company_id,name", ignoreDuplicates: true }), "departamentos");
if (!must(await sb.from("units").select("id").eq("company_id", company.id).limit(1), "unidades").length) must(await sb.from("units").insert({ company_id: company.id, name: "Matriz" }), "unidade");

if (!must(await sb.from("work_schedules").select("id").eq("company_id", company.id).limit(1), "jornadas").length) {
  const s = must(await sb.from("work_schedules").insert({ company_id: company.id, name: "Comercial 40h (seg–sex 08–17)", kind: "comercial", weekly_minutes: 2400 }).select("id").single(), "jornada");
  const day = { start: "08:00", end: "17:00", breakMin: 60 };
  must(await sb.from("schedule_versions").insert({ schedule_id: s.id, valid_from: "2026-01-01", rules: { mode: "weekly", days: [null, day, day, day, day, day, null] } }), "versão da jornada");
}

// Superadministrador
const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
let user = list?.users.find((u) => u.email === email);
let password = null;
if (!user) {
  password = randomBytes(9).toString("base64url") + "A1!";
  user = must(await sb.auth.admin.createUser({ email, password, email_confirm: true }), "criar usuário").user;
}
must(await sb.from("users").upsert({ id: user.id, company_id: company.id, role: "superadmin", full_name: name, email }), "perfil");
console.log("OK — empresa Allecom pronta.");
console.log(password ? `Superadministrador: ${email} / senha provisória: ${password}` : `Superadministrador já existia: ${email} (senha mantida).`);
