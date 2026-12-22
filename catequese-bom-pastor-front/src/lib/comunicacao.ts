import { api } from "@/lib/api";
import { API_ROUTES } from "@/lib/routes";
import { ADMIN_NAV_ITEMS, CATECHIST_NAV_ITEMS, PARENT_NAV_ITEMS } from "@/lib/sidebarNavItems";

export type Contato = { id: string; nome: string };
export type Mensagem = { id: string; texto: string; lida: boolean; dataEnvio: string | null; recebida: boolean; contato: string };
export type PaginaMensagens = { mensagens: Mensagem[]; page: number; total: number };

export const MENSAGENS_POR_PAGINA = 50;

/** Área de comunicação conforme a URL: responsável usa /pais/comunicacao; admin e catequista, /comunicacao. */
export function areaComunicacao(pathname: string, role: string | null | undefined) {
  const responsavel = pathname.startsWith("/pais/");
  return {
    base: responsavel ? "/pais/comunicacao" : "/comunicacao",
    items: responsavel ? PARENT_NAV_ITEMS : role === "admin" ? ADMIN_NAV_ITEMS : CATECHIST_NAV_ITEMS,
    descricao: responsavel
      ? "Mensagens com catequistas das turmas dos seus filhos e administradores."
      : "Mensagens com seus contatos autorizados.",
  };
}

export async function listarMensagens(pagina: number): Promise<PaginaMensagens> {
  const response = await api.get(`${API_ROUTES.comunicacao}/messages?page=${pagina}`);
  if (!response.ok) throw new Error("Não foi possível carregar as mensagens.");
  return response.json();
}

export async function listarContatos(): Promise<Contato[]> {
  const response = await api.get(`${API_ROUTES.comunicacao}/recipients`);
  if (!response.ok) throw new Error("Não foi possível carregar os destinatários.");
  return response.json();
}

export async function contarNaoLidas(): Promise<number | null> {
  try {
    const response = await api.get(`${API_ROUTES.comunicacao}/unread-count`);
    if (!response.ok) return null;
    const data: { total?: number } = await response.json();
    return typeof data.total === "number" ? data.total : null;
  } catch { return null; }
}

export async function marcarComoLida(id: string) {
  const response = await api.patch(`${API_ROUTES.comunicacao}/messages/${encodeURIComponent(id)}/read`);
  if (!response.ok) throw new Error("Não foi possível marcar a mensagem como lida.");
}

export function formatarDataHora(valor: string | null) {
  if (!valor) return "—";
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
