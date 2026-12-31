import { useLocation } from "react-router-dom";
import { api } from "@/lib/api";

export const TURMAS_ADMIN_BASE = "/api/administracao/turmas";
export const TURMAS_ADMIN_ROTA = "/admin/vinculos-turmas";
export const TURMAS_COORDENADOR_ROTA = "/coordenador/turmas";

/** Mesmas telas para Administrador e Coordenador: a base da rota depende de onde o usuário entrou. */
export function useTurmasRota() {
  const { pathname } = useLocation();
  return pathname.startsWith("/coordenador") ? TURMAS_COORDENADOR_ROTA : TURMAS_ADMIN_ROTA;
}

export type Item = { id: string; nome: string };
export type TurmaAdmin = Item & {
  ano: number;
  horario?: string | null;
  local?: string | null;
  etapa: { nome: string };
  catequistas: Item[];
  catequizandos: Item[];
};

/** A API de turmas não devolve flag de "ativa": a situação é derivada dos vínculos existentes. */
export type SituacaoTurma = "Completa" | "Sem catequista" | "Sem catequizandos" | "Sem vínculos";

export function situacaoTurma(turma: TurmaAdmin): SituacaoTurma {
  const semCatequista = turma.catequistas.length === 0;
  const semAlunos = turma.catequizandos.length === 0;
  if (semCatequista && semAlunos) return "Sem vínculos";
  if (semCatequista) return "Sem catequista";
  if (semAlunos) return "Sem catequizandos";
  return "Completa";
}

export const SELECT_CLASS = "flex h-10 w-full rounded-md border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export async function mensagemDeErro(response: Response, padrao: string) {
  const body = await response.json().catch(() => null);
  const message = body?.message;
  if (Array.isArray(message)) return message.join(" ");
  return typeof message === "string" ? message : `${padrao} (${response.status}).`;
}

export async function listarTurmasAdmin(): Promise<TurmaAdmin[]> {
  const response = await api.get(TURMAS_ADMIN_BASE);
  if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar as turmas"));
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("O servidor retornou dados inválidos.");
  return data as TurmaAdmin[];
}
