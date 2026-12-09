"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Bell, Building2, CalendarClock, CalendarDays, ClipboardCheck, Clock, FileBarChart, FileText, LifeBuoy, Lock, Menu, MonitorSmartphone, Plane, Settings, ShieldCheck, Smartphone, Sparkles, Truck, Users } from "lucide-react";
import { logout } from "@/lib/actions";
import type { NavGroup } from "@/lib/nav";

const ICONS = { chart: BarChart3, bell: Bell, building: Building2, calendarClock: CalendarClock, calendar: CalendarDays, check: ClipboardCheck, clock: Clock, report: FileBarChart, file: FileText, help: LifeBuoy, lock: Lock, monitor: MonitorSmartphone, plane: Plane, settings: Settings, shield: ShieldCheck, phone: Smartphone, sparkles: Sparkles, truck: Truck, users: Users } as Record<string, typeof Clock>;

/** Moldura do painel (menu lateral + menu do celular). O menu muda conforme o perfil. */
export function PanelShell({ nav, name, role, children }: { nav: NavGroup[]; name: string; role: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = (href: string) => { const h = href.split("#")[0]!; return h === "/admin" ? path === h : path === h || path.startsWith(h + "/"); };
  const links = (mobile = false) => nav.map((g) => (
    <div key={g.group}>
      <p className="mb-1 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">{g.group}</p>
      {g.items.map(({ href, label, icon }) => { const Icon = ICONS[icon] ?? Clock; const on = active(href); return (
        <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex items-center gap-2 rounded-md px-2 ${mobile ? "py-2" : "py-1.5"} text-sm transition ${on ? "bg-brand/10 font-medium text-brand dark:bg-brand/20 dark:text-white" : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}><Icon size={16} />{label}</Link>); })}
    </div>
  ));
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex dark:border-slate-800 dark:bg-slate-950">
        <p className="mb-6 px-2 text-sm font-semibold tracking-widest"><span className="brand-text">ALL.ECOMM</span> <span className="text-slate-400">TIME</span></p>
        <nav className="panel-scroll flex-1 space-y-5 overflow-y-auto">{links()}</nav>
        <form action={logout} className="border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="truncate px-2 text-sm font-medium">{name}</p>
          <p className="px-2 text-[11px] text-slate-400">{role}</p>
          <button className="mt-1 px-2 text-xs text-slate-500 hover:text-brand">Sair</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-5 lg:p-8">
        <details className="relative mb-6 md:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between rounded-md border border-slate-200 px-4 py-3 dark:border-slate-800"><span className="text-sm font-semibold tracking-widest"><span className="brand-text">ALL.ECOMM</span> <span className="text-slate-400">TIME</span></span><span className="flex items-center gap-2 text-sm text-slate-500"><Menu size={18} />Menu</span></summary>
          <nav className="absolute inset-x-0 z-40 mt-2 max-h-[70vh] space-y-4 overflow-y-auto rounded-md border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-800 dark:bg-slate-950">
            {links(true)}
            <form action={logout} className="border-t border-slate-200 pt-3 dark:border-slate-800"><button className="text-sm text-slate-500">Sair ({name.split(" ")[0]})</button></form>
          </nav>
        </details>
        {children}
      </main>
    </div>
  );
}
