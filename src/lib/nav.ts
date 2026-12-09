export type NavItem = { href: string; label: string; icon: string };
export type NavGroup = { group: string; items: NavItem[] };

/** Menu do funcionário: só o que é dele. */
export const EMPLOYEE_NAV: NavGroup[] = [
  { group: "Meu ponto", items: [{ href: "/ponto", label: "Registrar ponto", icon: "clock" }, { href: "/meu-espelho", label: "Meu espelho", icon: "file" }] },
  { group: "Meu trabalho", items: [{ href: "/extras", label: "Carretas e horas extras", icon: "truck" }, { href: "/solicitacoes", label: "Solicitar ajuste", icon: "check" }] },
  { group: "Geral", items: [{ href: "/notificacoes", label: "Avisos", icon: "bell" }, { href: "/ajuda#funcionario", label: "Ajuda / como usar", icon: "help" }] },
];

export const ADMIN_NAV: NavGroup[] = [
  { group: "Visão geral", items: [{ href: "/admin", label: "Dashboard", icon: "chart" }, { href: "/ajuda#rh", label: "Ajuda / como usar", icon: "help" }] },
  { group: "Meu ponto", items: [{ href: "/ponto", label: "Registrar meu ponto", icon: "clock" }, { href: "/extras", label: "Minhas carretas e extras", icon: "truck" }] },
  { group: "Gestão de pessoas", items: [{ href: "/admin/funcionarios", label: "Funcionários", icon: "users" }, { href: "/admin/estrutura", label: "Departamentos e unidades", icon: "building" }] },
  { group: "Planejamento", items: [{ href: "/admin/escalas", label: "Escalas e jornadas", icon: "calendarClock" }, { href: "/admin/calendario", label: "Calendário", icon: "calendar" }, { href: "/admin/ferias", label: "Férias e afastamentos", icon: "plane" }] },
  { group: "Controle de ponto", items: [{ href: "/admin/espelho", label: "Espelho de ponto", icon: "file" }] },
  { group: "Operacional", items: [{ href: "/admin/solicitacoes", label: "Solicitações", icon: "check" }, { href: "/admin/extras", label: "Extras e descargas", icon: "truck" }, { href: "/admin/relatorios", label: "Relatórios", icon: "report" }, { href: "/admin/fechamento", label: "Fechamento mensal", icon: "lock" }, { href: "/admin/intelligence", label: "Intelligence", icon: "sparkles" }] },
  { group: "Sistema", items: [{ href: "/notificacoes", label: "Notificações", icon: "bell" }, { href: "/admin/auditoria", label: "Auditoria", icon: "shield" }, { href: "/admin/configuracoes", label: "Configurações", icon: "settings" }, { href: "/admin/terminais", label: "Terminais", icon: "monitor" }, { href: "/admin/dispositivos", label: "Dispositivos autorizados", icon: "phone" }] },
];
