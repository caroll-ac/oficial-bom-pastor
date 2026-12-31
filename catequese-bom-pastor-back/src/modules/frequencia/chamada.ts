export type SituacaoChamada = 'PENDENTE' | 'PARCIAL' | 'CONCLUIDA';

export interface ResumoChamada {
  situacao: SituacaoChamada;
  registrados: number;
  esperados: number;
}

/**
 * A chamada de um encontro é derivada, sem coluna própria:
 * PENDENTE = nenhum registro; PARCIAL = registros para parte da turma; CONCLUIDA = todos registrados.
 * AUSENTE só existe quando alguém registrou a falta.
 */
export function resumoChamada(registrados: number, esperados: number): ResumoChamada {
  const situacao: SituacaoChamada = registrados <= 0 ? 'PENDENTE' : registrados >= esperados ? 'CONCLUIDA' : 'PARCIAL';
  return { situacao, registrados, esperados };
}

/** O schema não tem status de encontro: o cancelamento é registrado como prefixo em `observacoes`. */
export const PREFIXO_CANCELADO = '[CANCELADO]';

/**
 * Filtro Prisma para encontros NÃO cancelados. O `OR` com `observacoes: null` é necessário porque
 * `NOT startsWith` descarta linhas com observação nula (NULL em SQL).
 */
export const ENCONTRO_NAO_CANCELADO = {
  OR: [{ observacoes: null }, { NOT: { observacoes: { startsWith: PREFIXO_CANCELADO } } }],
} as const;

/**
 * Separa o motivo do cancelamento e as observações originais gravadas por `cancelarEncontro`
 * (`[CANCELADO] Motivo: <motivo>. Original: <observações>`). Encontro não cancelado devolve as observações como estão.
 */
export function detalhesCancelamento(observacoes?: string | null): {
  motivoCancelamento: string | null;
  observacoesOriginais: string | null;
} {
  if (!estaCancelado(observacoes)) return { motivoCancelamento: null, observacoesOriginais: observacoes ?? null };
  const corpo = (observacoes as string).slice(PREFIXO_CANCELADO.length).trim();
  const partes = corpo.match(/^Motivo:\s*([\s\S]*?)\.\s*Original:\s*([\s\S]*)$/);
  if (!partes) return { motivoCancelamento: corpo.replace(/^Motivo:\s*/, '') || null, observacoesOriginais: null };
  return { motivoCancelamento: partes[1].trim() || null, observacoesOriginais: partes[2].trim() || null };
}

export function estaCancelado(observacoes?: string | null): boolean {
  return typeof observacoes === 'string' && observacoes.startsWith(PREFIXO_CANCELADO);
}
