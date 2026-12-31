import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export type OrigemVinculo = 'ATRIBUICAO' | 'REMANEJAMENTO' | 'CORRECAO_ETAPA' | 'MATRICULA';
export type EncerramentoVinculo = 'REMANEJAMENTO' | 'DESVINCULO' | 'CORRECAO_ETAPA';

interface BaseMovimento {
  catequizandoId: bigint;
  /** Usuário responsável pela operação (obrigatório: toda movimentação é auditada). */
  usuarioId: bigint;
  motivo?: string;
}

export interface AbrirVinculo extends BaseMovimento {
  turmaId: bigint;
  origem: OrigemVinculo;
  /** Mensagem do 409 quando o catequizando já está em uma turma (ou não existe). */
  mensagemConflito?: string;
}

export interface EncerrarVinculo extends BaseMovimento {
  encerramento: EncerramentoVinculo;
  mensagemConflito?: string;
}

export interface RemanejarVinculo extends BaseMovimento {
  turmaDestinoId: bigint;
  origem: 'REMANEJAMENTO' | 'CORRECAO_ETAPA';
}

/**
 * Única porta de escrita de `Catequizando.turmaId`. Mantém o vínculo atual e o histórico
 * (`CatequizandoTurmaVinculo`) juntos: o vínculo aberto é sempre a turma atual.
 *
 * Todas as operações recebem o cliente de uma transação Prisma aberta pelo chamador (a atomicidade com o restante da
 * operação, como a auditoria da matrícula, é responsabilidade dele). Cada operação usa UM instante (`agora`), então o
 * fim do vínculo antigo e o início do novo coincidem. Não há movimentação retroativa: o instante é sempre o real, e o
 * banco recusa períodos sobrepostos. A consistência final é garantida por constraint triggers no PostgreSQL (CT001).
 */
@Injectable()
export class VinculoTurmaService {
  /** Abre o vínculo de um catequizando que está sem turma e define a turma atual. */
  async abrir(tx: Prisma.TransactionClient, dados: AbrirVinculo, agora: Date = new Date()) {
    const atualizados = await tx.catequizando.updateMany({
      where: { id: dados.catequizandoId, turmaId: null },
      data: { turmaId: dados.turmaId },
    });
    if (atualizados.count !== 1) {
      throw new ConflictException(dados.mensagemConflito ?? 'Catequizando não encontrado ou já vinculado a uma turma.');
    }
    await this.inserir(tx, dados.catequizandoId, dados.turmaId, dados.origem, dados.usuarioId, dados.motivo, agora);
    return { turmaId: dados.turmaId, inicioEm: agora };
  }

  /** Encerra o vínculo aberto e deixa o catequizando sem turma. */
  async encerrar(tx: Prisma.TransactionClient, dados: EncerrarVinculo, agora: Date = new Date()) {
    const aberto = await this.vinculoAberto(tx, dados.catequizandoId);
    await this.fechar(tx, aberto, dados.encerramento, dados.usuarioId, dados.motivo, agora);
    const atualizados = await tx.catequizando.updateMany({
      where: { id: dados.catequizandoId, turmaId: aberto.turmaId },
      data: { turmaId: null },
    });
    if (atualizados.count !== 1) {
      throw new ConflictException(
        dados.mensagemConflito ?? 'A turma do catequizando foi alterada. Atualize e tente novamente.',
      );
    }
    return { turmaAnteriorId: aberto.turmaId, fimEm: agora };
  }

  /**
   * Move o catequizando de turma: encerra o vínculo aberto e abre o novo no mesmo instante.
   * Sem efeito (alterado = false) quando a turma de destino já é a atual.
   */
  async remanejar(tx: Prisma.TransactionClient, dados: RemanejarVinculo, agora: Date = new Date()) {
    const aberto = await this.vinculoAberto(tx, dados.catequizandoId);
    if (aberto.turmaId === dados.turmaDestinoId) {
      return { alterado: false as const, turmaAnteriorId: aberto.turmaId, em: agora };
    }
    await this.fechar(tx, aberto, dados.origem, dados.usuarioId, dados.motivo, agora);
    await this.inserir(
      tx,
      dados.catequizandoId,
      dados.turmaDestinoId,
      dados.origem,
      dados.usuarioId,
      dados.motivo,
      agora,
    );
    const atualizados = await tx.catequizando.updateMany({
      where: { id: dados.catequizandoId, turmaId: aberto.turmaId },
      data: { turmaId: dados.turmaDestinoId },
    });
    if (atualizados.count !== 1) {
      throw new ConflictException('A turma do catequizando foi alterada. Atualize e tente novamente.');
    }
    return { alterado: true as const, turmaAnteriorId: aberto.turmaId, em: agora };
  }

  private async vinculoAberto(tx: Prisma.TransactionClient, catequizandoId: bigint) {
    const aberto = await tx.catequizandoTurmaVinculo.findFirst({
      where: { catequizandoId, fimEm: null },
      select: { id: true, turmaId: true, inicioEm: true },
    });
    if (!aberto) throw new ConflictException('O catequizando não está vinculado a nenhuma turma.');
    return aberto;
  }

  private async fechar(
    tx: Prisma.TransactionClient,
    aberto: { id: bigint; inicioEm: Date | null },
    encerramento: EncerramentoVinculo,
    usuarioId: bigint,
    motivo: string | undefined,
    agora: Date,
  ) {
    if (aberto.inicioEm && agora < aberto.inicioEm) {
      throw new ConflictException(
        'Movimentação retroativa não é permitida: o relógio do servidor está anterior ao último vínculo.',
      );
    }
    const fechados = await tx.catequizandoTurmaVinculo.updateMany({
      where: { id: aberto.id, fimEm: null },
      data: { fimEm: agora, encerramento, usuarioFimId: usuarioId, ...(motivo !== undefined && { motivo }) },
    });
    if (fechados.count !== 1) {
      throw new ConflictException('A turma do catequizando foi alterada. Atualize e tente novamente.');
    }
  }

  private inserir(
    tx: Prisma.TransactionClient,
    catequizandoId: bigint,
    turmaId: bigint,
    origem: OrigemVinculo,
    usuarioId: bigint,
    motivo: string | undefined,
    agora: Date,
  ) {
    return tx.catequizandoTurmaVinculo.create({
      data: {
        catequizandoId,
        turmaId,
        inicioEm: agora,
        origem,
        usuarioInicioId: usuarioId,
        criadoEm: agora,
        ...(motivo !== undefined && { motivo }),
      },
      select: { id: true },
    });
  }
}
