import {
  BookOpen,
  Calendar,
  ClipboardList,
  FileText,
  MessageCircle,
  UserRound,
  Users,
} from "lucide-react";
import type { SidebarNavItem } from "@/components/layout/SidebarNav";

export const ADMIN_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Dashboard", to: "/admin", icon: Users },
  { label: "Comunicação", to: "/comunicacao", icon: MessageCircle },
  { label: "Usuários e perfis", to: "/admin/usuarios", icon: UserRound },
  { label: "Conteúdos", to: "/admin/conteudos", icon: BookOpen },
  { label: "Turmas e catequistas", to: "/admin/vinculos-turmas", icon: Users },
  { label: "Encontros", to: "/coordenador/encontros", icon: Calendar },
  { label: "Frequência", to: "/coordenador/analisar-frequencia", icon: ClipboardList },
  { label: "Matrículas", to: "/secretaria/matriculas", icon: FileText },
  { label: "Decisões de matrícula", to: "/coordenador/matriculas", icon: ClipboardList },
  { label: "Rematrículas", to: "/admin/renovacoes", icon: ClipboardList },
  { label: "Meu perfil", to: "/perfil", icon: UserRound },
];

export const CATECHIST_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Dashboard", to: "/catequista", icon: Users },
  { label: "Comunicação", to: "/comunicacao", icon: MessageCircle },
  { label: "Chamada", to: "/catequista/chamada", icon: ClipboardList },
  { label: "Registrar frequência", to: "/catequista/registrar-frequencia", icon: ClipboardList },
  { label: "Encontros", to: "/catequista/encontros", icon: Calendar },
  { label: "Minhas Turmas", to: "/catequista/minhas-turmas", icon: Users },
  { label: "Cronograma", to: "/catequista/cronograma", icon: Calendar },
  { label: "Materiais", to: "/catequista/material", icon: BookOpen },
  { label: "Histórico", to: "/catequista/historico", icon: Calendar },
  { label: "Meu perfil", to: "/perfil", icon: UserRound },
  // { label: "Músicas", to: "/catequista/musicas", icon: Music },
];

export const PARENT_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Dashboard", to: "/pais", icon: Users },
  { label: "Meus Filhos", to: "/pais/filhos", icon: Users },
  { label: "Turma e frequência", to: "/pais/meus-filhos", icon: ClipboardList },
  { label: "Encontros", to: "/pais/encontros", icon: Calendar },
  { label: "Rematrícula", to: "/pais/renovacao", icon: ClipboardList },
  { label: "Cronograma", to: "/pais/cronograma", icon: Calendar },
  { label: "Documentos", to: "/pais/documentos", icon: FileText,},
  { label: "Comunicação", to: "/pais/comunicacao", icon: MessageCircle },
  { label: "Meu perfil", to: "/perfil", icon: UserRound },
];

export const SECRETARIA_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Análise de matrículas", to: "/secretaria/matriculas", icon: ClipboardList },
  { label: "Área de rematrículas", to: "/secretaria/renovacoes", icon: Calendar },
];

export const COORDENADOR_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Aprovação de matrículas", to: "/coordenador/matriculas", icon: ClipboardList },
  { label: "Operações de matrículas", to: "/secretaria/matriculas", icon: FileText },
  { label: "Rematrículas", to: "/coordenador/renovacoes", icon: ClipboardList },
  { label: "Atribuir turma", to: "/coordenador/atribuir-turma", icon: Users },
  { label: "Encontros", to: "/coordenador/encontros", icon: Calendar },
  { label: "Analisar frequência", to: "/coordenador/analisar-frequencia", icon: ClipboardList },
];

export function getDashboardNavItems(isAdminRoute: boolean): SidebarNavItem[] {
  return isAdminRoute ? ADMIN_NAV_ITEMS : CATECHIST_NAV_ITEMS;
}
