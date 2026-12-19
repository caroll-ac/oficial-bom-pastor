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

export function estaCancelado(observacoes?: string | null): boolean {
  return typeof observacoes === 'string' && observacoes.startsWith(PREFIXO_CANCELADO);
}
