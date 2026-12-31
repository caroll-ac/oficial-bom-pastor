import { api, fetchPublic } from "@/lib/api";
import { mensagemDeErro } from "@/lib/turmasAdmin";

export const PORTAL = "/api/portal";
export const GESTAO = "/api/portal/gestao";

export type Imagem = { id: string; url: string | null; ordem?: number };
export type PeriodoPublico = {
  situacao: "ABERTO" | "ENCERRADO" | "AGUARDANDO_ABERTURA" | "NAO_CONFIGURADO";
  aberta: boolean;
  dataAbertura: string | null;
  dataEncerramento: string | null;
  orientacoes: string | null;
  mensagemEncerramento: string | null;
};
export type ParceiroPublico = {
  id: string;
  nome: string;
  descricao: string | null;
  site: string | null;
  contato?: string | null;
  logoUrl: string | null;
  /** Foto de um produto do parceiro, usada como capa do cartão na listagem. */
  capaUrl?: string | null;
  /** Cadastrado nos últimos 30 dias. */
  novo?: boolean;
  destaque: boolean;
  _count?: { produtos: number };
  produtos?: ProdutoPublico[];
};
export type ProdutoPublico = {
  id: string;
  nome: string;
  descricao: string | null;
  precoCentavos: number;
  imagens: Imagem[];
  parceiro?: { id: string; nome: string; logoUrl: string | null; site: string | null };
};
export type AlbumPublico = {
  id: string;
  titulo: string;
  descricao: string | null;
  dataEvento: string | null;
  categoria: string;
  totalFotos?: number;
  capaUrl?: string | null;
  fotos?: { id: string; legenda: string | null; url: string | null }[];
};
export type MusicaPublica = {
  id: string;
  titulo: string;
  artista: string;
  tema: string | null;
  descricao: string | null;
  youtubeId: string;
  embedUrl: string;
  youtubeUrl: string;
  publicada?: boolean;
  etapas: { id: string; nome: string }[];
};

export const CATEGORIAS: Record<string, string> = {
  CELEBRACOES: "Celebrações",
  ENCONTROS_ESPECIAIS: "Encontros especiais",
  EVENTOS_COMUNITARIOS: "Eventos comunitários",
  ATIVIDADES_CATEQUETICAS: "Atividades catequéticas",
};

export const AUTORIZACOES: Record<string, string> = {
  NAO_INFORMADA: "Não informada",
  SEM_PESSOAS_IDENTIFICAVEIS: "Sem pessoas identificáveis",
  ADULTOS_AUTORIZADOS: "Adultos com autorização",
  MENORES_AUTORIZADOS_RESPONSAVEIS: "Menores com autorização dos responsáveis",
};

export const STATUS_PAGAMENTO: Record<string, string> = {
  CRIADO: "Criado",
  PENDENTE: "Pendente",
  APROVADO: "Aprovado",
  REJEITADO: "Rejeitado",
  CANCELADO: "Cancelado",
  REEMBOLSADO: "Reembolsado",
};

export function moeda(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function dataBr(valor: string | null | undefined, comHora = false): string {
  if (!valor) return "—";
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return "—";
  return comHora
    ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
    : d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

export async function getPublico<T>(caminho: string): Promise<T> {
  const resposta = await fetchPublic(`${PORTAL}${caminho}`);
  if (!resposta.ok) throw new Error(await mensagemDeErro(resposta, "Não foi possível carregar"));
  return (await resposta.json()) as T;
}

export async function postPublico<T>(caminho: string, dados?: unknown): Promise<T> {
  const resposta = await fetchPublic(`${PORTAL}${caminho}`, { method: "POST", body: dados ? JSON.stringify(dados) : undefined });
  if (!resposta.ok) throw new Error(await mensagemDeErro(resposta, "Não foi possível concluir"));
  return (await resposta.json()) as T;
}

export async function gestaoGet<T>(caminho: string): Promise<T> {
  const resposta = await api.get(`${GESTAO}${caminho}`);
  if (!resposta.ok) throw new Error(await mensagemDeErro(resposta, "Não foi possível carregar"));
  return (await resposta.json()) as T;
}

export async function gestaoEnviar<T = unknown>(
  metodo: "post" | "put" | "patch" | "delete",
  caminho: string,
  dados?: unknown,
): Promise<T> {
  const resposta = metodo === "delete" ? await api.delete(`${GESTAO}${caminho}`) : await api[metodo](`${GESTAO}${caminho}`, dados);
  if (!resposta.ok) throw new Error(await mensagemDeErro(resposta, "Não foi possível salvar"));
  return (await resposta.json().catch(() => ({}))) as T;
}

export function mensagem(e: unknown, padrao = "Algo deu errado.") {
  return e instanceof Error ? e.message : padrao;
}

/** "12,50" / "12.5" / "12" -> centavos; NaN quando inválido. */
export function reaisParaCentavos(texto: string): number {
  const limpo = texto.trim().replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return NaN;
  return Math.round(Number(limpo) * 100);
}
