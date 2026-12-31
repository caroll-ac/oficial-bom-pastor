import { useLocation } from "react-router-dom";
import { api } from "@/lib/api";
import { mensagemDeErro } from "@/lib/turmasAdmin";

export const CONTEUDOS_ADMIN_BASE = "/api/administracao/conteudos";
export const CONTEUDOS_ADMIN_ROTA = "/admin/conteudos";
export const CONTEUDOS_COORDENADOR_ROTA = "/coordenador/conteudos";

/** Mesmas telas para Administrador e Coordenador: a base da rota depende de onde o usuário entrou. */
export function useConteudosRota() {
  const { pathname } = useLocation();
  return pathname.startsWith("/coordenador") ? CONTEUDOS_COORDENADOR_ROTA : CONTEUDOS_ADMIN_ROTA;
}

export type Catequista = { id: string; nome: string };
export type MaterialConteudo = { id: string; titulo: string; categoria: string | null };
export type ConteudoAdmin = {
  id: string;
  titulo: string;
  descricao: string | null;
  liberacoes: Catequista[];
  materiais?: MaterialConteudo[];
  /** Etapas que recebem o conteúdo automaticamente */
  etapas?: Catequista[];
  /** Catequistas com acesso automático (por etapa), calculado pelo servidor */
  automaticos?: Array<Catequista & { etapas: string[] }>;
  /** Catequistas com acesso individual revogado/restrito */
  bloqueados?: Catequista[];
};

export async function listarConteudosAdmin(): Promise<ConteudoAdmin[]> {
  const response = await api.get(CONTEUDOS_ADMIN_BASE);
  if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar os conteúdos"));
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("O servidor retornou dados inválidos.");
  return data as ConteudoAdmin[];
}
