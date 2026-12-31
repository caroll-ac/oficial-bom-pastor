import type { ChamadaInfo } from "@/components/frequencia/ConfiabilidadeChamada";

export const BASE_AREA = "/api/area-catequista";

export type AlunoTurma = { id: string; nome: string; dataNascimento: string; situacao: string | null };
export type ProximoEncontro = { id: string; data: string; tema: string | null };
export type TurmaCatequista = {
  id: string;
  nome: string;
  ano: number;
  horario: string | null;
  local: string | null;
  ativa: boolean | null;
  etapa: { nome: string };
  catequizandos: AlunoTurma[];
  proximoEncontro: ProximoEncontro | null;
  frequenciaMedia?: number | null;
};
export type EncontroTurma = {
  id: string;
  data: string;
  tema?: string | null;
  conteudo?: { titulo?: string } | null;
  cancelado?: boolean;
  chamada: ChamadaInfo;
  catequizandos?: { id: string; nome: string; presenca: "PRESENTE" | "AUSENTE" | "JUSTIFICADO" | null; motivo?: string | null }[];
  registrosForaDoVinculo?: { id: string; nome: string; presenca: "PRESENTE" | "AUSENTE" | "JUSTIFICADO"; motivo?: string | null }[];
};

/** Cor da frequência: abaixo de 75% alerta (vermelho), até 85% atenção, acima disso normal. */
export const tomFrequencia = (pct: number) => (pct < 75 ? "text-red-700 bg-red-50 border-red-200" : pct < 85 ? "text-amber-700 bg-amber-50 border-amber-200" : "text-emerald-700 bg-emerald-50 border-emerald-200");

/** Entrada/saída de um catequizando na turma (só datas e tipo; nunca o nome de outra turma). */
export type Movimentacao = {
  catequizandoId: string;
  turmaId: string;
  entrouEm: string | null;
  saiuEm: string | null;
  saida: "REMANEJAMENTO" | "DESVINCULO" | "CORRECAO_ETAPA" | null;
};

export const dataBr = (valor: string) => new Date(valor).toLocaleDateString("pt-BR");
export const dataHoraBr = (valor: string) =>
  new Date(valor).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const rotuloChamada: Record<string, string> = { PENDENTE: "Chamada pendente", PARCIAL: "Chamada parcial", CONCLUIDA: "Chamada concluída" };

export async function carregarTurmasDoCatequista(api: { get: (url: string) => Promise<Response> }): Promise<TurmaCatequista[]> {
  const resposta = await api.get(`${BASE_AREA}/turmas`);
  if (!resposta.ok) throw new Error(`Não foi possível carregar suas turmas (${resposta.status}).`);
  const dados = await resposta.json();
  return Array.isArray(dados) ? dados : (dados?.turmas ?? []);
}

export type AlertaFrequencia = {
  catequizandoId: string;
  nome: string;
  turmaId: string;
  turmaNome: string;
  percentualPresenca: number;
  registros: number;
  faltas: number;
  situacao: "ABAIXO" | "PROXIMO";
};
export type AlertasFrequencia = {
  limitePercentual: number;
  minimoRegistros: number;
  margem: number;
  abaixo: number;
  proximos: number;
  itens: AlertaFrequencia[];
};

export async function carregarAlertasFrequencia(api: { get: (url: string) => Promise<Response> }): Promise<AlertasFrequencia> {
  const resposta = await api.get(`${BASE_AREA}/alertas-frequencia`);
  if (!resposta.ok) throw new Error(`Não foi possível carregar os alertas de frequência (${resposta.status}).`);
  return resposta.json();
}
