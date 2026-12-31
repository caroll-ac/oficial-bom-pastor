import { useLocation } from "react-router-dom";

export const EVENTOS_ADMIN_BASE = "/api/administracao/eventos";

/** Mesmas telas para Administrador e Coordenador: a base da rota depende de onde o usuário entrou. */
export function useEventosRota() {
  const { pathname } = useLocation();
  return pathname.startsWith("/coordenador") ? "/coordenador/eventos" : "/admin/eventos";
}

export type EventoAdmin = {
  id: string;
  turmaId: string | null;
  titulo: string;
  descricao: string | null;
  dataEvento: string;
  local: string | null;
  obrigatorio: boolean | null;
  turma: { nome: string } | null;
};

export const formatarDataHora = (valor: string) =>
  new Date(valor).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

/** Valor para <input type="datetime-local"> no horário local do navegador. */
export function paraInputLocal(valor: string) {
  const d = new Date(valor);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
