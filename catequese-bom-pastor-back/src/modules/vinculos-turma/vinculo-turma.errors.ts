import { ConflictException } from '@nestjs/common';

/** Marcador das mensagens levantadas pelos triggers do histórico de vínculos (SQLSTATE CT001). */
export const MARCADOR_VINCULO_INCONSISTENTE = 'VINCULO_TURMA_INCONSISTENTE';

/**
 * Se o erro veio dos triggers de integridade do histórico de vínculos (CT001), devolve o 409 com a mensagem
 * compreensível; caso contrário devolve null e o erro segue o fluxo normal (nada é mascarado).
 */
export function traduzirErroVinculo(erro: unknown): ConflictException | null {
  if (!(erro instanceof Error)) return null;
  const texto = `${erro.message} ${JSON.stringify((erro as { meta?: unknown }).meta ?? '')}`;
  const inicio = texto.indexOf(MARCADOR_VINCULO_INCONSISTENTE);
  if (inicio < 0) return null;
  const restante = texto.slice(inicio + MARCADOR_VINCULO_INCONSISTENTE.length).replace(/^[:\s]+/, '');
  // a mensagem do banco termina antes de aspas, quebra de linha ou do restante do detalhe técnico do Prisma
  const mensagem = restante.split(/["\\\n]/)[0].trim();
  return new ConflictException(
    mensagem ||
      'A movimentação do catequizando entre turmas não pôde ser registrada no histórico. Atualize a página e tente novamente.',
  );
}
