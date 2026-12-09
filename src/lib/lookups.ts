import type { SupabaseClient } from "@supabase/supabase-js";

/** Opções dos selects do cadastro (já filtradas pelo RLS da empresa). */
export async function lookups(sb: SupabaseClient) {
  const [d, u, s, m] = await Promise.all([
    sb.from("departments").select("id, name").order("name"),
    sb.from("units").select("id, name").order("name"),
    sb.from("work_schedules").select("id, name").order("name"),
    sb.from("employees").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  return {
    departments: d.data ?? [],
    units: u.data ?? [],
    schedules: s.data ?? [],
    managers: (m.data ?? []).map((x) => ({ id: x.id, name: x.full_name })),
  };
}
