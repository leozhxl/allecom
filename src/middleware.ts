import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await sb.auth.getUser();
  const p = req.nextUrl.pathname;
  // /app, /ativar e /c usam a sessão própria do aparelho (validada no servidor de cada rota)
  const isPublic = p === "/login" || p === "/ajuda" || p.startsWith("/terminal") || p === "/app" || p.startsWith("/app/") || p.startsWith("/ativar") || p.startsWith("/c/") || p.startsWith("/convite/");
  if (!data.user && !isPublic) return NextResponse.redirect(new URL("/login", req.url));
  return res;
}

export const config = { matcher: ["/((?!_next|favicon|manifest|icons|brand|models|icon\\.svg|sw\\.js|offline\\.html|manifest\\.webmanifest|api/cron).*)"] };
