import Link from "next/link";
import { redirect } from "next/navigation";
import { LifeBuoy, Menu, Smartphone, BarChart3, Bell, Settings, ShieldCheck, Building2, CalendarClock, CalendarDays, ClipboardCheck, FileBarChart, FileText, Lock, MonitorSmartphone, Plane, Sparkles, Truck, Users } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { logout } from "@/lib/actions";

const NAV = [
  { group: "Visão geral", items: [{ href: "/admin", label: "Dashboard", icon: BarChart3 }, { href: "/ajuda#rh", label: "Ajuda / como usar", icon: LifeBuoy }] },
  { group: "Gestão de pessoas", items: [{ href: "/admin/funcionarios", label: "Funcionários", icon: Users }, { href: "/admin/estrutura", label: "Departamentos e unidades", icon: Building2 }] },
  { group: "Planejamento", items: [{ href: "/admin/escalas", label: "Escalas e jornadas", icon: CalendarClock }, { href: "/admin/calendario", label: "Calendário", icon: CalendarDays }, { href: "/admin/ferias", label: "Férias e afastamentos", icon: Plane }] },
  { group: "Controle de ponto", items: [{ href: "/admin/espelho", label: "Espelho de ponto", icon: FileText }] },
  { group: "Operacional", items: [{ href: "/admin/solicitacoes", label: "Solicitações", icon: ClipboardCheck }, { href: "/admin/extras", label: "Extras e descargas", icon: Truck }, { href: "/admin/relatorios", label: "Relatórios", icon: FileBarChart }, { href: "/admin/fechamento", label: "Fechamento mensal", icon: Lock }, { href: "/admin/intelligence", label: "Intelligence", icon: Sparkles }] },
  { group: "Sistema", items: [{ href: "/notificacoes", label: "Notificações", icon: Bell }, { href: "/admin/auditoria", label: "Auditoria", icon: ShieldCheck }, { href: "/admin/configuracoes", label: "Configurações", icon: Settings }, { href: "/admin/terminais", label: "Terminais", icon: MonitorSmartphone }, { href: "/admin/dispositivos", label: "Dispositivos autorizados", icon: Smartphone }] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireUser();
  if (!ctx) redirect("/login");
  if (ctx.profile.role === "funcionario") redirect("/ponto");
  return (
    <div className="flex min-h-dvh">
      <aside className="group sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex dark:border-slate-800 dark:bg-slate-950">
        <p className="mb-6 px-2 text-sm font-semibold tracking-widest"><span className="brand-text">ALL.ECOMM</span> <span className="text-slate-400">TIME</span></p>
        <nav className="flex-1 space-y-5 overflow-y-auto">
          {NAV.map((g) => (
            <div key={g.group}>
              <p className="mb-1 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">{g.group}</p>
              {g.items.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><Icon size={16} />{label}</Link>
              ))}
            </div>
          ))}
        </nav>
        <form action={logout} className="border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="truncate px-2 text-sm font-medium">{ctx.profile.full_name}</p>
          <button className="px-2 text-xs text-slate-500 hover:text-navy">Sair</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-6 lg:p-8">
        {/* Celular: menu recolhível (a barra lateral só aparece em telas maiores) */}
        <details className="group relative mb-6 md:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between rounded-md border border-slate-200 px-4 py-3 dark:border-slate-800"><span className="text-sm font-semibold tracking-widest"><span className="brand-text">ALL.ECOMM</span> <span className="text-slate-400">TIME</span></span><span className="flex items-center gap-2 text-sm text-slate-500"><Menu size={18} />Menu</span></summary>
          <nav className="absolute inset-x-0 z-40 mt-2 max-h-[70vh] space-y-4 overflow-y-auto rounded-md border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-800 dark:bg-slate-950">
            {NAV.map((g) => (
              <div key={g.group}>
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">{g.group}</p>
                {g.items.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><Icon size={16} />{label}</Link>)}
              </div>
            ))}
            <form action={logout} className="border-t border-slate-200 pt-3 dark:border-slate-800"><button className="text-sm text-slate-500">Sair ({ctx.profile.full_name.split(" ")[0]})</button></form>
          </nav>
        </details>
        {children}
      </main>
    </div>
  );
}
