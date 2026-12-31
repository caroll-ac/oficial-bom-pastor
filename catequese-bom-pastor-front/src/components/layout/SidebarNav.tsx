import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export interface SidebarNavItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

interface SidebarNavProps {
  items: SidebarNavItem[];
  pathname: string;
  collapsible?: boolean;
  /** Menu compacto (só ícones, com tooltip). Por padrão os rótulos aparecem. */
  collapsed?: boolean;
  /** Chamado ao navegar (ex.: fechar o menu no celular). */
  onNavigate?: () => void;
}

function isActive(pathname: string, to: string, items: SidebarNavItem[]) {
  if (pathname === to) return true;
  if (!pathname.startsWith(`${to}/`)) return false;
  // Só destaca por prefixo se nenhum outro item casar melhor com a rota atual
  return !items.some((other) => other.to !== to && other.to.length > to.length && (pathname === other.to || pathname.startsWith(`${other.to}/`)));
}

export function SidebarNav({ items, pathname, collapsible = false, collapsed = false, onNavigate }: SidebarNavProps) {
  return (
    <nav aria-label="Menu principal" className={`min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain ${collapsed || collapsible ? "px-2 py-4" : "p-4"}`}>
      {items.map(({ label, to, icon: Icon }) => {
        const active = isActive(pathname, to, items);
        const link = (
          <Button
            variant={active ? "navActive" : "nav"}
            className={`sidebar-nav-item h-auto min-h-10 w-full whitespace-normal px-3 py-2 text-left ${collapsed ? "justify-center" : "justify-start"}`}
            asChild
          >
            <Link to={to} aria-current={active ? "page" : undefined} aria-label={collapsed ? label : undefined} onClick={onNavigate}>
              <Icon className={`sidebar-nav-icon h-4 w-4 shrink-0 ${collapsed ? "" : "mr-3"}`} aria-hidden="true" />
              <span className={collapsed ? "sr-only" : "sidebar-nav-label min-w-0 flex-1 break-words leading-snug"}>{label}</span>
            </Link>
          </Button>
        );
        if (!collapsed) return <div key={to}>{link}</div>;
        return (
          <Tooltip key={to}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{label}</TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}
