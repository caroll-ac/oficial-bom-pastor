import { Prisma } from '@prisma/client';

/**
 * Regra única de acesso do Catequista a um conteúdo catequético (sem criar vínculos em massa):
 *  1. liberação individual ativa; ou
 *  2. acesso automático: o conteúdo está associado (EtapaConteudo) à etapa de uma turma ATIVA do catequista
 *     e não existe nenhum registro individual para ele (um registro inativo é a restrição explícita
 *     e prevalece sobre o acesso automático).
 * Com `turmaId`, o acesso automático vale só para a etapa daquela turma (usado ao criar encontro).
 * Conteúdo sem etapa associada só é acessível por liberação individual (comportamento anterior).
 */
export function filtroConteudoAcessivel(usuarioId: bigint, turmaId?: bigint): Prisma.ConteudoCatequeticoWhereInput {
  return {
    OR: [
      { disponibilizacoes: { some: { ativo: true, catequista: { usuarioId } } } },
      {
        AND: [
          {
            etapas: {
              some: {
                etapa: {
                  turmas: {
                    some: {
                      ativa: true,
                      ...(turmaId !== undefined ? { id: turmaId } : {}),
                      catequistas: { some: { catequista: { usuarioId } } },
                    },
                  },
                },
              },
            },
          },
          { disponibilizacoes: { none: { catequista: { usuarioId } } } },
        ],
      },
    ],
  };
}
