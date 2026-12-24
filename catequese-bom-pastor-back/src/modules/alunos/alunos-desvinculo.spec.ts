import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { USER_ROLES } from '../../common/constants/user-roles';
import { CatequizandosService } from './alunos.service';
import { VinculoTurmaService } from '../vinculos-turma/vinculo-turma.service';

// Desvincular = zerar Catequizando.turmaId + registrar em MatriculaDecisao, na mesma transação.
// A reversão real em caso de falha é do banco (transação Serializable); aqui verificamos o desenho e que nada mais é tocado.
describe('CatequizandosService.desvincularTurma', () => {
  const prisma = {
    catequizando: { findUnique: jest.fn(), findFirst: jest.fn(), updateMany: jest.fn(), update: jest.fn(), delete: jest.fn() },
    catequizandoTurmaVinculo: { findFirst: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
    matriculaDecisao: { create: jest.fn() },
    matricula: { update: jest.fn(), delete: jest.fn() },
    documento: { updateMany: jest.fn(), deleteMany: jest.fn() },
    frequencia: { updateMany: jest.fn(), deleteMany: jest.fn() },
    encontroCatequetico: { updateMany: jest.fn(), deleteMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new CatequizandosService(prisma as never, {} as never, new VinculoTurmaService());
  const vinculado = { id: 5n, turmaId: 3n, matriculaId: 40n, turma: { id: 3n, nome: 'Turma A' } };
  const dto = { justificativa: '  Família mudou de cidade  ' };
  const lido = {
    id: 5n, nome: 'Filho', turmaId: null, turma: null, matricula: { id: 40n, status: 'APROVADA', etapa: { id: 1n, nome: 'E1' } },
    responsavel: { id: 9n, usuario: { nome: 'Mae', email: 'm@example.invalid', telefone: null } },
  };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
    prisma.catequizando.findUnique.mockResolvedValue(vinculado);
    prisma.catequizando.updateMany.mockResolvedValue({ count: 1 });
    prisma.catequizandoTurmaVinculo.findFirst.mockResolvedValue({ id: 100n, turmaId: 3n, inicioEm: null });
    prisma.catequizandoTurmaVinculo.updateMany.mockResolvedValue({ count: 1 });
    prisma.matriculaDecisao.create.mockResolvedValue({ id: 1n });
    prisma.catequizando.findFirst.mockResolvedValue(lido);
  });

  const nadaMaisAlterado = () => {
    expect(prisma.catequizando.update).not.toHaveBeenCalled();
    expect(prisma.catequizando.delete).not.toHaveBeenCalled();
    for (const modelo of [prisma.matricula, prisma.documento, prisma.frequencia, prisma.encontroCatequetico]) {
      for (const fn of Object.values(modelo)) expect(fn).not.toHaveBeenCalled();
    }
  };

  it.each([USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR])('%s desvincula: só turmaId muda e a ação é registrada', async (perfil) => {
    const r = await service.desvincularTurma('5', dto, '77', perfil);
    expect(prisma.catequizando.updateMany).toHaveBeenCalledWith({ where: { id: 5n, turmaId: 3n }, data: { turmaId: null } });
    // o histórico é encerrado como DESVINCULO, com a justificativa (aparada) e o usuário responsável
    expect(prisma.catequizandoTurmaVinculo.updateMany).toHaveBeenCalledWith({
      where: { id: 100n, fimEm: null },
      data: expect.objectContaining({ encerramento: 'DESVINCULO', motivo: 'Família mudou de cidade', usuarioFimId: 77n }),
    });
    expect(prisma.catequizandoTurmaVinculo.create).not.toHaveBeenCalled();
    expect(prisma.matriculaDecisao.create).toHaveBeenCalledWith({
      data: {
        matriculaId: 40n,
        usuarioId: 77n,
        etapa: 'COORDENADOR',
        resultado: 'DESVINCULO_TURMA',
        parecer: 'Turma anterior: Turma A (#3). Justificativa: Família mudou de cidade',
      },
    });
    expect(r.turma).toBeNull(); // "Sem turma"
    expect(r.etapa).toEqual({ id: 1n, nome: 'E1' }); // etapa da matrícula preservada
    expect(r.situacaoMatricula).toBe('APROVADA'); // situação da matrícula preservada
    nadaMaisAlterado(); // matrícula, documentos, encontros e frequências intactos
  });

  it('as duas alterações acontecem dentro da mesma transação Serializable', async () => {
    await service.desvincularTurma('5', dto, '77', USER_ROLES.COORDENADOR);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction.mock.calls[0][1]).toEqual({ isolationLevel: 'Serializable' });
  });

  it('falha ao registrar o histórico propaga o erro (a transação do banco desfaz a desvinculação)', async () => {
    prisma.matriculaDecisao.create.mockRejectedValue(new Error('falha de persistência'));
    await expect(service.desvincularTurma('5', dto, '77', USER_ROLES.ADMINISTRADOR)).rejects.toThrow('falha de persistência');
    expect(prisma.catequizando.update).not.toHaveBeenCalled(); // nenhuma escrita fora da transação
    expect(prisma.catequizando.findFirst).not.toHaveBeenCalled(); // não devolve sucesso
  });

  it('vínculo alterado por outra operação no meio do caminho: conflito, sem registrar histórico', async () => {
    prisma.catequizando.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.desvincularTurma('5', dto, '77', USER_ROLES.ADMINISTRADOR)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.matriculaDecisao.create).not.toHaveBeenCalled();
  });

  it('Secretaria, Catequista, Responsável e sem perfil: 403, sem consultar nem alterar', async () => {
    for (const perfil of [USER_ROLES.SECRETARIA, USER_ROLES.CATEQUISTA, USER_ROLES.RESPONSAVEL, undefined]) {
      await expect(service.desvincularTurma('5', dto, '77', perfil)).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('justificativa vazia, só espaços ou curta: 400 antes de qualquer consulta', async () => {
    for (const justificativa of ['', '   ', 'ab', undefined as unknown as string]) {
      await expect(service.desvincularTurma('5', { justificativa }, '77', USER_ROLES.ADMINISTRADOR)).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('catequizando inexistente: 404; identificador inválido: 400', async () => {
    prisma.catequizando.findUnique.mockResolvedValue(null);
    await expect(service.desvincularTurma('5', dto, '77', USER_ROLES.ADMINISTRADOR)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.desvincularTurma('abc', dto, '77', USER_ROLES.ADMINISTRADOR)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.catequizando.updateMany).not.toHaveBeenCalled();
  });

  it('catequizando já sem turma: conflito, nada é gravado', async () => {
    prisma.catequizando.findUnique.mockResolvedValue({ ...vinculado, turmaId: null, turma: null });
    await expect(service.desvincularTurma('5', dto, '77', USER_ROLES.ADMINISTRADOR)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.catequizando.updateMany).not.toHaveBeenCalled();
    expect(prisma.matriculaDecisao.create).not.toHaveBeenCalled();
  });

  it('sem matrícula não há onde auditar: recusa sem alterar', async () => {
    prisma.catequizando.findUnique.mockResolvedValue({ ...vinculado, matriculaId: null });
    await expect(service.desvincularTurma('5', dto, '77', USER_ROLES.ADMINISTRADOR)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.catequizando.updateMany).not.toHaveBeenCalled();
  });

  it('o remanejamento antigo não aceita mais "sem turma" (precisa da justificativa)', async () => {
    prisma.catequizando.findUnique.mockResolvedValue({ id: 5n, turmaId: 3n, turma: { etapaId: 1n }, matricula: null });
    await expect(service.updateTurma('5', null, '1', USER_ROLES.COORDENADOR)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.catequizando.update).not.toHaveBeenCalled();
  });
});
