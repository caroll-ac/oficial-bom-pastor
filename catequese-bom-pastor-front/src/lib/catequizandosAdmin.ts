import { useLocation } from "react-router-dom";
import type { UserRole } from "@/contexts/AuthContext";

/** Mesma área para Administrador, Coordenador e Secretaria: a base da rota depende de onde o usuário entrou. */
export function useCatequizandosRota() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/coordenador")) return "/coordenador/catequizandos";
  if (pathname.startsWith("/secretaria")) return "/secretaria/catequizandos";
  return "/admin/catequizandos";
}

/** Só Administrador e Coordenador alteram etapa ou turma (o servidor valida; aqui só escondemos o que não vale). */
export const podeGerenciar = (role: UserRole | null | undefined) => role === "admin" || role === "coordenador";

export const SITUACOES_MATRICULA: { value: string; label: string }[] = [
  { value: "PENDENTE", label: "Pendente" },
  { value: "APROVADA", label: "Aprovada" },
  { value: "REJEITADA", label: "Rejeitada" },
];

export const SITUACOES_CATEQUIZANDO: { value: string; label: string }[] = [
  { value: "ATIVO", label: "Ativo" },
  { value: "INATIVO", label: "Inativo" },
];

export function rotuloSituacao(situacao: string | null | undefined) {
  if (!situacao) return "Sem matrícula";
  return SITUACOES_MATRICULA.find((s) => s.value === situacao)?.label ?? situacao;
}

export type CatequizandoLista = {
  id: string;
  nome: string;
  situacao?: string | null;
  matriculaId: string | null;
  situacaoMatricula: string | null;
  turma: { id: string; nome: string } | null;
  etapa: { id: string; nome: string } | null;
  responsavel: { id: string; nome: string; email?: string; telefone?: string | null };
};

export type CatequizandoDetalhe = CatequizandoLista & {
  dataNascimento: string;
  sexo?: string | null;
  endereco?: string | null;
  telefoneEmergencia?: string | null;
  situacao?: string | null;
  dataIngresso?: string | null;
  turma: (CatequizandoLista["turma"] & { ano?: number | null; horario?: string | null; local?: string | null }) | null;
};

export const formatarData = (valor?: string | null) => (valor ? new Date(valor).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "—");
