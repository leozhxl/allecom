import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";

export default async function Home() {
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  redirect(ctx.profile.role === "funcionario" ? "/ponto" : "/admin");
}
