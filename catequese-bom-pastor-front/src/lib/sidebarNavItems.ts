import {
  BookOpen,
  Calendar,
  ClipboardList,
  FileText,
  Globe,
  LayoutDashboard,
  MessageCircle,
  Settings,
  UserRound,
  Users,
} from "lucide-react";
import type { SidebarNavItem } from "@/components/layout/SidebarNav";

export const ADMIN_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Dashboard", to: "/admin", icon: Users },
  { label: "Comunicação", to: "/comunicacao", icon: MessageCircle },
  { label: "Usuários e perfis", to: "/admin/usuarios", icon: UserRound },
  { label: "Conteúdos", to: "/admin/conteudos", icon: BookOpen },
  { label: "Turmas", to: "/admin/vinculos-turmas", icon: Users },
  { label: "Catequizandos", to: "/admin/catequizandos", icon: Users },
  { label: "Catequistas", to: "/admin/catequistas", icon: UserRound },
  { label: "Encontros", to: "/coordenador/encontros", icon: Calendar },
  { label: "Eventos", to: "/admin/eventos", icon: Calendar },
  { label: "Matrículas", to: "/secretaria/matriculas", icon: FileText },
  { label: "Decisões de matrícula", to: "/coordenador/matriculas", icon: ClipboardList },
  { label: "Rematrículas", to: "/admin/renovacoes", icon: ClipboardList },
  { label: "Gestão do Portal", to: "/gestao-portal", icon: Globe },
  { label: "Configurações", to: "/admin/configuracoes/frequencia", icon: Settings },
  { label: "Meu perfil", to: "/perfil", icon: UserRound },
];

export const CATECHIST_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Dashboard", to: "/catequista", icon: Users },
  { label: "Comunicação", to: "/comunicacao", icon: MessageCircle },
  { label: "Frequência", to: "/catequista/registrar-frequencia", icon: ClipboardList },
  { label: "Encontros", to: "/catequista/encontros", icon: Calendar },
  { label: "Minhas Turmas", to: "/catequista/minhas-turmas", icon: Users },
  { label: "Eventos", to: "/catequista/eventos", icon: Calendar },
  { label: "Materiais", to: "/catequista/material", icon: BookOpen },
  { label: "Meu perfil", to: "/perfil", icon: UserRound },
  // { label: "Músicas", to: "/catequista/musicas", icon: Music },
];

export const PARENT_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Dashboard", to: "/pais", icon: Users },
  { label: "Meus Filhos", to: "/pais/filhos", icon: Users },
  { label: "Encontros", to: "/pais/encontros", icon: Calendar },
  { label: "Rematrícula", to: "/pais/renovacao", icon: ClipboardList },
  { label: "Eventos", to: "/pais/cronograma", icon: Calendar },
  { label: "Documentos", to: "/pais/documentos", icon: FileText,},
  { label: "Comunicação", to: "/pais/comunicacao", icon: MessageCircle },
  { label: "Meu perfil", to: "/perfil", icon: UserRound },
];

export const SECRETARIA_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Dashboard", to: "/secretaria", icon: LayoutDashboard },
  { label: "Catequizandos", to: "/secretaria/catequizandos", icon: Users },
  { label: "Análise de matrículas", to: "/secretaria/matriculas", icon: ClipboardList },
  { label: "Rematrículas", to: "/secretaria/renovacoes", icon: Calendar },
  { label: "Comunicação", to: "/comunicacao", icon: MessageCircle },
  { label: "Meu perfil", to: "/perfil", icon: UserRound },
];

export const COORDENADOR_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Dashboard", to: "/coordenador", icon: Users },
  { label: "Comunicação", to: "/comunicacao", icon: MessageCircle },
  { label: "Conteúdos", to: "/coordenador/conteudos", icon: BookOpen },
  { label: "Turmas", to: "/coordenador/turmas", icon: Users },
  { label: "Catequizandos", to: "/coordenador/catequizandos", icon: Users },
  { label: "Catequistas", to: "/coordenador/catequistas", icon: UserRound },
  { label: "Atribuir turma", to: "/coordenador/atribuir-turma", icon: Users },
  { label: "Encontros", to: "/coordenador/encontros", icon: Calendar },
  { label: "Eventos", to: "/coordenador/eventos", icon: Calendar },
  { label: "Frequência por turma", to: "/coordenador/analisar-frequencia", icon: ClipboardList },
  { label: "Matrículas", to: "/secretaria/matriculas", icon: FileText },
  { label: "Decisões de matrícula", to: "/coordenador/matriculas", icon: ClipboardList },
  { label: "Rematrículas", to: "/coordenador/renovacoes", icon: ClipboardList },
  { label: "Gestão do Portal", to: "/gestao-portal", icon: Globe },
  { label: "Meu perfil", to: "/perfil", icon: UserRound },
];

export function getDashboardNavItems(isAdminRoute: boolean): SidebarNavItem[] {
  return isAdminRoute ? ADMIN_NAV_ITEMS : CATECHIST_NAV_ITEMS;
}

/** Menu único por perfil: todas as páginas usam o mesmo, independentemente de quem as renderiza. */
export function navItemsPorPerfil(role: string | null | undefined): SidebarNavItem[] | null {
  switch (role) {
    case "admin": return ADMIN_NAV_ITEMS;
    case "secretaria": return SECRETARIA_NAV_ITEMS;
    case "coordenador": return COORDENADOR_NAV_ITEMS;
    case "catequista": return CATECHIST_NAV_ITEMS;
    case "responsavel": return PARENT_NAV_ITEMS;
    default: return null;
  }
}
