import { useEffect, useRef, useState } from "react";
import {
  Archive,
  BarChart3,
  Boxes,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Factory,
  KeyRound,
  FilePlus2,
  LayoutDashboard,
  Layers,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  PackageSearch,
  ShoppingCart,
  Sun,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { AuthUser, useAuth } from "../auth/AuthContext";
import { Role } from "../domain/enums";
import { ROLE_LABELS } from "../domain/labels";
import { useIdleLogout } from "../hooks/useIdleLogout";
import { IdleWarningModal } from "../components/IdleWarningModal";
import { NotificacoesBell } from "../components/NotificacoesBell";
import { useTema } from "../lib/theme";
import { AlterarSenhaModal } from "../components/AlterarSenhaModal";

type BooleanFlagKey = { [K in keyof AuthUser]: AuthUser[K] extends boolean ? K : never }[keyof AuthUser];

interface NavItem {
  to: string;
  label: string;
  roles?: Role[];
  requiresFlag?: BooleanFlagKey;
  end?: boolean;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard", end: true },
  { to: "/solicitacoes/nova", icon: FilePlus2, label: "Nova solicitação", roles: [Role.OPERADOR, Role.SUPERVISOR] },
  { to: "/ordens", icon: ClipboardList, label: "Ordens de serviço" },
  { to: "/indicadores", icon: BarChart3, label: "Indicadores", roles: [Role.TECNICO, Role.SUPERVISOR] },
  { to: "/fila", icon: ListChecks, label: "Fila de triagem", roles: [Role.TECNICO, Role.SUPERVISOR] },
  { to: "/agenda", icon: CalendarDays, label: "Agenda", roles: [Role.SUPERVISOR] },
  { to: "/minhas-os", icon: Wrench, label: "Minhas OS", roles: [Role.TECNICO] },
  { to: "/preventivas", icon: CalendarClock, label: "Preventivas", roles: [Role.TECNICO] },
  { to: "/pedidos/montar", icon: PackageSearch, label: "Montar Pedido", requiresFlag: "canReceivePartRequests" },
  { to: "/pedidos/revisao", icon: ClipboardCheck, label: "Revisão de Pedidos", roles: [Role.SUPERVISOR] },
  { to: "/pedidos/compras", icon: ShoppingCart, label: "Compras", requiresFlag: "canPurchase" },
  { to: "/cadastros/ativos", icon: Factory, label: "Ativos", roles: [Role.SUPERVISOR] },
  { to: "/cadastros/setores", icon: Layers, label: "Setores", roles: [Role.SUPERVISOR] },
  { to: "/estoque", icon: Boxes, label: "Estoque", roles: [Role.SUPERVISOR, Role.TECNICO] },
  { to: "/cadastros/usuarios", icon: Users, label: "Usuários", roles: [Role.SUPERVISOR] },
  { to: "/bau", icon: Archive, label: "Baú", roles: [Role.SUPERVISOR] },
];

function iniciais(nome: string): string {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? (p[p.length - 1][0] ?? "") : "")).toUpperCase();
}

/** Logo no padrão do cabeçalho do CRM HOTEIS: fundo branco fixo cobrindo logo + nome do sistema (não some no escuro). */
function Marca() {
  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-white px-2.5 py-1.5 pr-3 shadow-sm ring-1 ring-border/50">
      <img src="/logo-alltak.png" alt="ALLTAK" draggable={false} className="h-7 w-auto select-none object-contain" />
      <div>
        <span className="block text-base font-bold leading-none tracking-tight text-slate-900">CMMS</span>
        <span className="mt-0.5 block text-[10px] font-medium leading-none text-slate-500">Gestão de OS</span>
      </div>
    </div>
  );
}

/** Menu do perfil no padrão do CRM HOTEIS: iniciais + nome + perfil; abre com tema e sair. */
function MenuPerfil({ nome, perfil, onSair }: { nome: string; perfil: string; onSair: () => void }) {
  const { tema, setTema } = useTema();
  const [aberto, setAberto] = useState(false);
  const [alterandoSenha, setAlterandoSenha] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const escuro = tema === "dark";

  useEffect(() => {
    function fora(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false);
    }
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  const item =
    "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Perfil de ${nome}: tema, senha e sair`}
        className="inline-flex h-9 items-center gap-2 rounded-md border border-input px-2.5 text-xs ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full border bg-muted text-[10px] font-bold">
          {iniciais(nome)}
        </span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block max-w-[9rem] truncate font-semibold">{nome}</span>
          <span className="block text-[10px] text-muted-foreground">{perfil}</span>
        </span>
      </button>
      {aberto && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-56 animate-fade-in rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          <div className="px-2 py-1.5 text-xs font-semibold">
            {nome}
            <span className="block font-normal text-muted-foreground">{perfil}</span>
          </div>
          <div className="-mx-1 my-1 h-px bg-border" />
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setTema(escuro ? "light" : "dark");
              setAberto(false);
            }}
          >
            {escuro ? <Sun /> : <Moon />}
            {escuro ? "Tema claro" : "Tema escuro"}
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setAlterandoSenha(true);
              setAberto(false);
            }}
          >
            <KeyRound />
            Alterar minha senha
          </button>
          <div className="-mx-1 my-1 h-px bg-border" />
          <button type="button" role="menuitem" className={item} onClick={onSair}>
            <LogOut />
            Sair
          </button>
        </div>
      )}
      {alterandoSenha && <AlterarSenhaModal onClose={() => setAlterandoSenha(false)} />}
    </div>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { warningVisible, secondsLeft, stayConnected } = useIdleLogout(logout);
  const isEloisaTheme = user?.email.trim().toLowerCase() === "eloisa.caldeira@alltak.com.br";

  const items = NAV_ITEMS.filter((item) => {
    if (item.roles && (!user || !item.roles.includes(user.role))) return false;
    if (item.requiresFlag && !user?.[item.requiresFlag]) return false;
    if (item.to === "/solicitacoes/nova" && user?.role === Role.OPERADOR && !user.sectorId) return false;
    return true;
  });

  useEffect(() => {
    if (open) {
      document.body.classList.add("overflow-hidden");
    } else {
      document.body.classList.remove("overflow-hidden");
    }
    return () => document.body.classList.remove("overflow-hidden");
  }, [open]);

  return (
    <>
      {isEloisaTheme && (
        <>
          <style>{`
            @keyframes capivaraEnter {
              0% { opacity: 0; transform: translateY(20px); }
              100% { opacity: 1; transform: translateY(0); }
            }
            @keyframes capivaraFloat {
              0%, 100% { transform: translateY(0); }
              50% { transform: translateY(-10px); }
            }
            .capivara-enter-float-1 {
              animation: capivaraEnter 0.6s ease-out both, capivaraFloat 4s ease-in-out infinite;
              animation-delay: 0s, 0.6s;
            }
            .capivara-enter-float-2 {
              animation: capivaraEnter 0.6s ease-out both, capivaraFloat 4s ease-in-out infinite;
              animation-delay: 0.15s, 1.9s;
            }
            .capivara-enter-float-3 {
              animation: capivaraEnter 0.6s ease-out both, capivaraFloat 4s ease-in-out infinite;
              animation-delay: 0.3s, 3.2s;
            }
            .eloisa-greeting-enter {
              animation: capivaraEnter 0.6s ease-out both;
            }
          `}</style>
          <img
            src="/capivara-1.png"
            alt=""
            aria-hidden="true"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
            className="capivara-enter-float-1 pointer-events-none fixed bottom-6 right-6 z-20 w-32 select-none md:w-40"
          />
          <img
            src="/capivara-2.png"
            alt=""
            aria-hidden="true"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
            className="capivara-enter-float-2 pointer-events-none fixed right-6 top-24 z-20 w-32 select-none md:w-40"
          />
          <img
            src="/capivara-3.png"
            alt=""
            aria-hidden="true"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
            className="capivara-enter-float-3 pointer-events-none fixed right-6 top-1/2 z-20 w-28 -translate-y-1/2 select-none md:w-36"
          />
          <div
            aria-hidden="true"
            className="eloisa-greeting-enter pointer-events-none fixed left-1/2 top-20 z-20 -translate-x-1/2 whitespace-nowrap rounded-xl bg-black/70 px-4 py-2 text-sm font-medium text-white shadow-lg backdrop-blur"
          >
            Bem-vinda, Eloisa! 🦫
          </div>
        </>
      )}

      <div className="flex min-h-screen bg-background">
        {warningVisible && <IdleWarningModal secondsLeft={secondsLeft} onStay={stayConnected} />}

        {open && (
          <div
            className="fixed inset-0 z-30 animate-fade-in bg-black/80 lg:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
        )}

        <aside
          role="navigation"
          aria-label="Menu principal"
          className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 ease-apple lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:translate-x-0 ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border px-3">
            <Marca />
            <button
              onClick={() => setOpen(false)}
              aria-label="Fechar menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
            {items.map((item) => {
              const Icone = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                        : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    }`
                  }
                >
                  <Icone className="h-4 w-4 shrink-0" aria-hidden />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
            <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setOpen(true)}
                  aria-label="Abrir menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-input text-muted-foreground hover:bg-accent hover:text-foreground lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="lg:hidden">
                  <Marca />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <NotificacoesBell />
                <MenuPerfil nome={user?.name ?? ""} perfil={user ? ROLE_LABELS[user.role] : ""} onSair={logout} />
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-6">
            <Outlet />
          </main>
        </div>
      </div>
    </>
  );
}
