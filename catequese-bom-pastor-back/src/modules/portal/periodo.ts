export interface PeriodoMatriculaCfg {
  ativo: boolean;
  dataAbertura: Date | null;
  dataEncerramento: Date | null;
}

export type SituacaoPeriodo = 'ABERTO' | 'ENCERRADO' | 'AGUARDANDO_ABERTURA' | 'NAO_CONFIGURADO';

/** Sem configuração, desligado ou fora das datas => matrícula pública fechada (padrão seguro). */
export function situacaoPeriodo(cfg: PeriodoMatriculaCfg | null | undefined, agora = new Date()): SituacaoPeriodo {
  if (!cfg) return 'NAO_CONFIGURADO';
  if (!cfg.ativo) return 'ENCERRADO';
  if (cfg.dataAbertura && agora < cfg.dataAbertura) return 'AGUARDANDO_ABERTURA';
  if (cfg.dataEncerramento && agora > cfg.dataEncerramento) return 'ENCERRADO';
  return 'ABERTO';
}
