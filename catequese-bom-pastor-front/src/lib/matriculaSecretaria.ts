/**
 * Situação operacional da matrícula para a Secretaria (mesmas regras do resumo do backend):
 * - aguardando parecer: PENDENTE sem análise da Secretaria;
 * - pendência documental: status PENDENCIA_DOCUMENTAL, ou última análise PENDENCIA_DOCUMENTAL em matrícula ainda aberta;
 * - aguardando coordenador: status AGUARDANDO_COORDENADOR.
 * Matrícula decidida (aprovada/rejeitada) não exige ação da Secretaria.
 */
export type SituacaoOperacional = "AGUARDANDO_PARECER" | "PENDENCIA_DOCUMENTAL" | "AGUARDANDO_COORDENADOR" | null;

export function situacaoOperacional(status: string, ultimaAnalise?: string | null): SituacaoOperacional {
  if (status === "PENDENCIA_DOCUMENTAL") return "PENDENCIA_DOCUMENTAL";
  if (status === "AGUARDANDO_COORDENADOR") return "AGUARDANDO_COORDENADOR";
  if (status === "PENDENTE") return ultimaAnalise === "PENDENCIA_DOCUMENTAL" ? "PENDENCIA_DOCUMENTAL" : ultimaAnalise ? null : "AGUARDANDO_PARECER";
  return null;
}

export const FILTROS_MATRICULA = {
  "aguardando-parecer": "AGUARDANDO_PARECER",
  pendencia: "PENDENCIA_DOCUMENTAL",
  coordenador: "AGUARDANDO_COORDENADOR",
} as const;
