import { ConflictException } from '@nestjs/common';
import { VinculoTurmaService } from './vinculo-turma.service';

// O banco (triggers CT001) garante a consistência final; aqui se verifica o desenho: ordem das escritas, um único
// instante por movimentação, auditoria (usuário/origem/motivo) e que nada é gravado quando a turma atual não confere.
describe('VinculoTurmaService', () => {
  const tx = {
    catequizando: { updateMany: jest.fn() },
    catequizandoTurmaVinculo: { findFirst: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
  };
  const service = new VinculoTurmaService();
  const t = (tx_: typeof tx = tx) => tx_ as never;
  const agora = new Date('2027-03-10T12:00:00.000Z');
  const ordem: string[] = [];

  beforeEach(() => {
    jest.resetAllMocks();
    ordem.length = 0;
    tx.catequizando.updateMany.mockImplementation(async () => (ordem.push('turma-atual'), { count: 1 }));
    tx.catequizandoTurmaVinculo.updateMany.mockImplementation(async () => (ordem.push('fecha-vinculo'), { count: 1 }));
    tx.catequizandoTurmaVinculo.create.mockImplementation(async () => (ordem.push('abre-vinculo'), { id: 1n }));
    tx.catequizandoTurmaVinculo.findFirst.mockResolvedValue({ id: 100n, turmaId: 3n, inicioEm: null });
  });

  describe('abrir', () => {
    it('define a turma atual (só de quem não tem turma) e abre o vínculo com origem, usuário, motivo e instante', async () => {
      await service.abrir(
        t(),
        { catequizandoId: 5n, turmaId: 4n, origem: 'ATRIBUICAO', usuarioId: 77n, motivo: 'Início' },
        agora,
      );
      expect(tx.catequizando.updateMany).toHaveBeenCalledWith({
        where: { id: 5n, turmaId: null },
        data: { turmaId: 4n },
      });
      expect(tx.catequizandoTurmaVinculo.create).toHaveBeenCalledWith({
        data: {
          catequizandoId: 5n,
          turmaId: 4n,
          inicioEm: agora,
          origem: 'ATRIBUICAO',
          usuarioInicioId: 77n,
          criadoEm: agora,
          motivo: 'Início',
        },
        select: { id: true },
      });
    });

    it('já está em turma (ou não existe): 409 com a mensagem do chamador e nenhum histórico gravado', async () => {
      tx.catequizando.updateMany.mockResolvedValue({ count: 0 });
      await expect(
        service.abrir(t(), {
          catequizandoId: 5n,
          turmaId: 4n,
          origem: 'ATRIBUICAO',
          usuarioId: 1n,
          mensagemConflito: 'já alocado',
        }),
      ).rejects.toThrow(new ConflictException('já alocado'));
      expect(tx.catequizandoTurmaVinculo.create).not.toHaveBeenCalled();
    });
  });

  describe('encerrar', () => {
    it('fecha o vínculo aberto como DESVINCULO (motivo e usuário) e zera a turma atual', async () => {
      await service.encerrar(
        t(),
        { catequizandoId: 5n, encerramento: 'DESVINCULO', motivo: 'Mudou de cidade', usuarioId: 77n },
        agora,
      );
      expect(tx.catequizandoTurmaVinculo.updateMany).toHaveBeenCalledWith({
        where: { id: 100n, fimEm: null },
        data: { fimEm: agora, encerramento: 'DESVINCULO', usuarioFimId: 77n, motivo: 'Mudou de cidade' },
      });
      expect(tx.catequizando.updateMany).toHaveBeenCalledWith({
        where: { id: 5n, turmaId: 3n },
        data: { turmaId: null },
      });
      expect(tx.catequizandoTurmaVinculo.create).not.toHaveBeenCalled();
    });

    it('sem vínculo aberto: 409 e nada é alterado', async () => {
      tx.catequizandoTurmaVinculo.findFirst.mockResolvedValue(null);
      await expect(
        service.encerrar(t(), { catequizandoId: 5n, encerramento: 'DESVINCULO', usuarioId: 1n }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tx.catequizandoTurmaVinculo.updateMany).not.toHaveBeenCalled();
      expect(tx.catequizando.updateMany).not.toHaveBeenCalled();
    });

    it('turma atual mudou entre a leitura e a escrita: 409 (a transação desfaz o encerramento)', async () => {
      tx.catequizando.updateMany.mockResolvedValue({ count: 0 });
      await expect(
        service.encerrar(t(), { catequizandoId: 5n, encerramento: 'DESVINCULO', usuarioId: 1n }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('remanejar', () => {
    it('encerra o vínculo antigo e abre o novo no MESMO instante, e troca a turma atual', async () => {
      const r = await service.remanejar(
        t(),
        { catequizandoId: 5n, turmaDestinoId: 4n, origem: 'REMANEJAMENTO', usuarioId: 77n, motivo: 'Horário' },
        agora,
      );
      expect(r).toEqual({ alterado: true, turmaAnteriorId: 3n, em: agora });
      expect(tx.catequizandoTurmaVinculo.updateMany.mock.calls[0][0].data.fimEm).toBe(agora);
      const novo = tx.catequizandoTurmaVinculo.create.mock.calls[0][0].data;
      expect(novo.inicioEm).toBe(agora);
      expect(novo).toEqual(
        expect.objectContaining({ turmaId: 4n, origem: 'REMANEJAMENTO', usuarioInicioId: 77n, motivo: 'Horário' }),
      );
      expect(tx.catequizando.updateMany).toHaveBeenCalledWith({
        where: { id: 5n, turmaId: 3n },
        data: { turmaId: 4n },
      });
      expect(ordem).toEqual(['fecha-vinculo', 'abre-vinculo', 'turma-atual']);
    });

    it('correção de etapa registra a origem e o encerramento CORRECAO_ETAPA', async () => {
      await service.remanejar(
        t(),
        { catequizandoId: 5n, turmaDestinoId: 4n, origem: 'CORRECAO_ETAPA', usuarioId: 1n },
        agora,
      );
      expect(tx.catequizandoTurmaVinculo.updateMany.mock.calls[0][0].data.encerramento).toBe('CORRECAO_ETAPA');
      expect(tx.catequizandoTurmaVinculo.create.mock.calls[0][0].data.origem).toBe('CORRECAO_ETAPA');
    });

    it('mesma turma: nenhuma escrita', async () => {
      const r = await service.remanejar(
        t(),
        { catequizandoId: 5n, turmaDestinoId: 3n, origem: 'REMANEJAMENTO', usuarioId: 1n },
        agora,
      );
      expect(r.alterado).toBe(false);
      expect(ordem).toEqual([]);
    });

    it('sem vínculo aberto: 409, sem escrita', async () => {
      tx.catequizandoTurmaVinculo.findFirst.mockResolvedValue(null);
      await expect(
        service.remanejar(t(), { catequizandoId: 5n, turmaDestinoId: 4n, origem: 'REMANEJAMENTO', usuarioId: 1n }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(ordem).toEqual([]);
    });

    it('movimentação retroativa (relógio anterior ao início do vínculo atual): 409, sem escrita', async () => {
      tx.catequizandoTurmaVinculo.findFirst.mockResolvedValue({
        id: 100n,
        turmaId: 3n,
        inicioEm: new Date('2027-03-11T00:00:00Z'),
      });
      await expect(
        service.remanejar(
          t(),
          { catequizandoId: 5n, turmaDestinoId: 4n, origem: 'REMANEJAMENTO', usuarioId: 1n },
          agora,
        ),
      ).rejects.toThrow(/retroativa/);
      expect(ordem).toEqual([]);
    });

    it('vínculo fechado por outra transação no meio do caminho: 409 sem abrir o novo', async () => {
      tx.catequizandoTurmaVinculo.updateMany.mockResolvedValue({ count: 0 });
      await expect(
        service.remanejar(t(), { catequizandoId: 5n, turmaDestinoId: 4n, origem: 'REMANEJAMENTO', usuarioId: 1n }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tx.catequizandoTurmaVinculo.create).not.toHaveBeenCalled();
    });

    it('falha ao abrir o novo vínculo propaga o erro (a transação do chamador desfaz o fechamento)', async () => {
      tx.catequizandoTurmaVinculo.create.mockRejectedValue(new Error('falha'));
      await expect(
        service.remanejar(t(), { catequizandoId: 5n, turmaDestinoId: 4n, origem: 'REMANEJAMENTO', usuarioId: 1n }),
      ).rejects.toThrow('falha');
      expect(tx.catequizando.updateMany).not.toHaveBeenCalled();
    });
  });
});
