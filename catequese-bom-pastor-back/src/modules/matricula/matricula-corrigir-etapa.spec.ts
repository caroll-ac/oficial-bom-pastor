import { BadRequestException } from '@nestjs/common';
import { MatriculaService } from './matricula.service';
import { VinculoTurmaService } from '../vinculos-turma/vinculo-turma.service';

// Correção de etapa com troca de turma: turma atual e histórico de vínculos mudam juntos, na transação da correção.
describe('MatriculaService.corrigirEtapa – histórico de vínculos', () => {
  const tx = {
    matricula: { findUnique: jest.fn(), update: jest.fn() },
    etapaCatequetica: { findFirst: jest.fn() },
    turma: { findUnique: jest.fn() },
    catequizando: { updateMany: jest.fn(), update: jest.fn() },
    catequizandoTurmaVinculo: { findFirst: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
    matriculaDecisao: { create: jest.fn() },
  };
  const prisma = { $transaction: jest.fn(), ...tx };
  const service = new MatriculaService(
    prisma as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    new VinculoTurmaService(),
  );
  const dto = { etapaId: '2', turmaId: '9', motivo: 'Etapa lançada errada' };
  const matricula = (turmaId: bigint | null) => ({
    id: 40n,
    etapaId: 1n,
    etapa: { nome: 'E1' },
    catequizando: { id: 5n, turmaId },
  });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
    tx.etapaCatequetica.findFirst.mockResolvedValue({ id: 2n, nome: 'E2' });
    tx.turma.findUnique.mockResolvedValue({ id: 9n, nome: 'Turma Nova', ativa: true, etapaId: 2n });
    tx.catequizando.updateMany.mockResolvedValue({ count: 1 });
    tx.catequizandoTurmaVinculo.findFirst.mockResolvedValue({ id: 100n, turmaId: 3n, inicioEm: null });
    tx.catequizandoTurmaVinculo.updateMany.mockResolvedValue({ count: 1 });
    tx.catequizandoTurmaVinculo.create.mockResolvedValue({ id: 101n });
  });

  it('catequizando em turma: remaneja com origem CORRECAO_ETAPA e motivo, sem update direto de turmaId', async () => {
    tx.matricula.findUnique.mockResolvedValue(matricula(3n));
    await service.corrigirEtapa('40', '77', dto as never);
    expect(tx.catequizando.update).not.toHaveBeenCalled();
    expect(tx.catequizandoTurmaVinculo.updateMany).toHaveBeenCalledWith({
      where: { id: 100n, fimEm: null },
      data: expect.objectContaining({
        encerramento: 'CORRECAO_ETAPA',
        usuarioFimId: 77n,
        motivo: 'Etapa lançada errada',
      }),
    });
    expect(tx.catequizandoTurmaVinculo.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ catequizandoId: 5n, turmaId: 9n, origem: 'CORRECAO_ETAPA', usuarioInicioId: 77n }),
    );
    expect(tx.catequizando.updateMany).toHaveBeenCalledWith({ where: { id: 5n, turmaId: 3n }, data: { turmaId: 9n } });
    expect(tx.matricula.update).toHaveBeenCalledWith({ where: { id: 40n }, data: { etapaId: 2n } });
    expect(tx.matriculaDecisao.create).toHaveBeenCalledTimes(1); // auditoria da matrícula preservada
  });

  it('catequizando sem turma: abre o vínculo (CORRECAO_ETAPA)', async () => {
    tx.matricula.findUnique.mockResolvedValue(matricula(null));
    await service.corrigirEtapa('40', '77', dto as never);
    expect(tx.catequizando.updateMany).toHaveBeenCalledWith({
      where: { id: 5n, turmaId: null },
      data: { turmaId: 9n },
    });
    expect(tx.catequizandoTurmaVinculo.create.mock.calls[0][0].data.origem).toBe('CORRECAO_ETAPA');
    expect(tx.catequizandoTurmaVinculo.updateMany).not.toHaveBeenCalled();
  });

  it('já está na turma informada: não movimenta nem cria histórico', async () => {
    tx.matricula.findUnique.mockResolvedValue(matricula(9n));
    tx.catequizandoTurmaVinculo.findFirst.mockResolvedValue({ id: 100n, turmaId: 9n, inicioEm: null });
    await service.corrigirEtapa('40', '77', dto as never);
    expect(tx.catequizandoTurmaVinculo.create).not.toHaveBeenCalled();
    expect(tx.catequizando.updateMany).not.toHaveBeenCalled();
    expect(tx.matricula.update).toHaveBeenCalled();
  });

  it('em turma e sem nova turma: 400, nada é gravado', async () => {
    tx.matricula.findUnique.mockResolvedValue(matricula(3n));
    await expect(service.corrigirEtapa('40', '77', { etapaId: '2', motivo: 'x' } as never)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(tx.catequizandoTurmaVinculo.create).not.toHaveBeenCalled();
    expect(tx.matricula.update).not.toHaveBeenCalled();
  });

  it('falha ao abrir o novo vínculo propaga o erro e a correção não é concluída (transação)', async () => {
    tx.matricula.findUnique.mockResolvedValue(matricula(3n));
    tx.catequizandoTurmaVinculo.create.mockRejectedValue(new Error('VINCULO_TURMA_INCONSISTENTE: x'));
    await expect(service.corrigirEtapa('40', '77', dto as never)).rejects.toThrow('VINCULO_TURMA_INCONSISTENTE');
    expect(tx.matricula.update).not.toHaveBeenCalled();
    expect(tx.matriculaDecisao.create).not.toHaveBeenCalled();
  });
});
