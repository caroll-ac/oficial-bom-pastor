import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarNav, type SidebarNavItem } from "@/components/layout/SidebarNav";
import { SidebarUser } from "@/components/layout/SidebarUser";
import { navItemsPorPerfil } from "@/lib/sidebarNavItems";
import { useAuth } from "@/contexts/AuthContext";
import { Cross, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";

type DashboardShellProps = {
  /** Ignorado quando há perfil autenticado: o menu vem sempre de navItemsPorPerfil(role). */
  items?: SidebarNavItem[];
  title: string;
  description: string;
  children: ReactNode;
};

const COLLAPSED_KEY = "sidebar-collapsed";
const DESKTOP_QUERY = "(min-width: 1024px)";

/** true em telas >= 1024px (menu fixo); abaixo disso o menu é uma gaveta deslizante. */
function useIsDesktop() {
  const [desktop, setDesktop] = useState(() => typeof window !== "undefined" && window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setDesktop(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return desktop;
}

function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

export function DashboardShell({ items: itensDaPagina, title, description, children }: DashboardShellProps) {
  const location = useLocation();
  const { logout, role } = useAuth();
  const items = navItemsPorPerfil(role) ?? itensDaPagina ?? [];
  const isDesktop = useIsDesktop();
  // Desktop: menu fixo, recolhível (preferência salva). Tablet/celular: gaveta que abre sob demanda.
  const [collapsedPref, setCollapsed] = useState<boolean>(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  // O modo compacto só existe no desktop; na gaveta os rótulos sempre aparecem.
  const compact = isDesktop && collapsedPref;
  const ToggleIcon = collapsedPref ? PanelLeftOpen : PanelLeftClose;

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSED_KEY, String(collapsedPref));
    } catch {
      /* armazenamento indisponível: a preferência só vale nesta sessão */
    }
  }, [collapsedPref]);

  useEffect(() => setMobileOpen(false), [location.pathname]);
  useEffect(() => { if (isDesktop) setMobileOpen(false); }, [isDesktop]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const fechar = () => setMobileOpen(false);

  return (
    <div className={`flex min-h-screen bg-background transition-[padding] duration-200 ${compact ? "lg:pl-16" : "lg:pl-72"}`}>
      {/* Menu: altura = tela (dvh, para não esconder o Sair atrás da barra do navegador); só a lista rola. */}
      <aside
        aria-label="Navegação lateral"
        className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-72 max-w-[85vw] flex-col border-r bg-card transition-all duration-200 lg:visible lg:translate-x-0 lg:max-w-none ${mobileOpen ? "visible translate-x-0" : "invisible -translate-x-full"} ${compact ? "lg:w-16" : "lg:w-72"}`}
      >
        <div className={`flex h-16 shrink-0 items-center border-b px-4 ${compact ? "justify-center px-0" : "justify-between"}`}>
          <Link to="/" className="flex items-center gap-2" aria-label="Catequese - página inicial">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary">
              <Cross className="h-5 w-5 text-primary-foreground" aria-hidden="true" />
            </div>
            {!compact && <span className="font-display text-lg font-semibold">Catequese</span>}
          </Link>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={fechar} aria-label="Fechar menu">
            <X className="h-5 w-5" />
          </Button>
        </div>
        <div className="shrink-0"><SidebarUser collapsed={compact} /></div>
        <SidebarNav items={items} pathname={location.pathname} collapsed={compact} onNavigate={fechar} />
        <div className="shrink-0 border-t p-3">
          {compact ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="nav" size="icon" className="mx-auto flex text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={logout} aria-label="Sair">
                  <LogOut className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Sair</TooltipContent>
            </Tooltip>
          ) : (
            <Button variant="nav" className="w-full justify-start text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={logout}>
              <LogOut className="mr-3 h-4 w-4" /> Sair
            </Button>
          )}
        </div>
      </aside>

      {mobileOpen && <div className="fixed inset-0 z-40 bg-foreground/50 lg:hidden" aria-hidden="true" onClick={fechar} />}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b bg-card">
          <div className="flex min-h-16 items-center gap-3 px-4 py-2 pr-16">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Abrir menu" aria-expanded={mobileOpen}>
              <Menu className="h-5 w-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden lg:inline-flex"
              onClick={() => setCollapsed((previous) => !previous)}
              aria-label={collapsedPref ? "Expandir menu" : "Recolher menu"}
              aria-expanded={!collapsedPref}
            >
              <ToggleIcon className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold leading-tight">{title}</h1>
              <p className="hidden text-sm text-muted-foreground sm:block">{description}</p>
            </div>
          </div>
        </header>
        <main className="p-4 md:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
