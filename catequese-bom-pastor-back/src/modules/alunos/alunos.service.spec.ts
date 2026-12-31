import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { USER_ROLES } from '../../common/constants/user-roles';
import { CatequizandosService } from './alunos.service';
import { VinculoTurmaService } from '../vinculos-turma/vinculo-turma.service';

describe('CatequizandosService – turma e escopo por perfil', () => {
  const prisma = {
    catequizando: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    catequizandoTurmaVinculo: { findFirst: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
    turma: { findUnique: jest.fn() },
    frequencia: { deleteMany: jest.fn(), updateMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new CatequizandosService(prisma as any, {} as any, new VinculoTurmaService());
  const filho = (extra = {}) => ({
    id: 5n,
    nome: 'Filho',
    turmaId: 1n,
    turma: { id: 1n, nome: 'T1', etapa: { id: 1n, nome: 'E1' } },
    matricula: null,
    responsavel: { id: 9n, usuario: { nome: 'Mae', email: 'm@example.invalid', telefone: null } },
    ...extra,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
    prisma.catequizando.updateMany.mockResolvedValue({ count: 1 });
    prisma.catequizandoTurmaVinculo.findFirst.mockResolvedValue({ id: 100n, turmaId: 1n, inicioEm: null });
    prisma.catequizandoTurmaVinculo.updateMany.mockResolvedValue({ count: 1 });
    prisma.catequizandoTurmaVinculo.create.mockResolvedValue({ id: 101n });
  });

  describe('updateTurma (atribuir/transferir)', () => {
    const atual = (extra = {}) => ({ id: 5n, turmaId: 1n, turma: { etapaId: 1n }, matricula: null, ...extra });

    it.each([USER_ROLES.CATEQUISTA, USER_ROLES.RESPONSAVEL, USER_ROLES.SECRETARIA, undefined])(
      'nega a perfil %s sem consultar o banco',
      async (role) => {
        await expect(service.updateTurma('5', '2', '1', role as any)).rejects.toThrow(ForbiddenException);
        expect(prisma.catequizando.findUnique).not.toHaveBeenCalled();
        expect(prisma.catequizando.update).not.toHaveBeenCalled();
      },
    );

    it.each([USER_ROLES.COORDENADOR, USER_ROLES.ADMINISTRADOR])('%s transfere para turma compatível', async (role) => {
      prisma.catequizando.findUnique.mockResolvedValue(atual());
      prisma.turma.findUnique.mockResolvedValue({ id: 2n, ativa: true, etapaId: 1n });
      prisma.catequizando.findFirst.mockResolvedValue(filho({ turmaId: 2n }));

      await service.updateTurma('5', '2', '1', role);

      // remanejamento: encerra o vínculo aberto, abre o novo e troca a turma atual, no mesmo instante
      expect(prisma.catequizando.update).not.toHaveBeenCalled();
      expect(prisma.catequizandoTurmaVinculo.updateMany).toHaveBeenCalledWith({
        where: { id: 100n, fimEm: null },
        data: expect.objectContaining({ encerramento: 'REMANEJAMENTO', usuarioFimId: 1n }),
      });
      const fim = prisma.catequizandoTurmaVinculo.updateMany.mock.calls[0][0].data.fimEm as Date;
      const novo = prisma.catequizandoTurmaVinculo.create.mock.calls[0][0].data;
      expect(novo).toEqual(
        expect.objectContaining({ catequizandoId: 5n, turmaId: 2n, origem: 'REMANEJAMENTO', usuarioInicioId: 1n }),
      );
      expect(novo.inicioEm).toEqual(fim);
      expect(prisma.catequizando.updateMany).toHaveBeenCalledWith({
        where: { id: 5n, turmaId: 1n },
        data: { turmaId: 2n },
      });
    });

    it('não toca nas frequências históricas ao transferir', async () => {
      prisma.catequizando.findUnique.mockResolvedValue(atual());
      prisma.turma.findUnique.mockResolvedValue({ id: 2n, ativa: true, etapaId: 1n });
      prisma.catequizando.findFirst.mockResolvedValue(filho());
      await service.updateTurma('5', '2', '1', USER_ROLES.COORDENADOR);
      expect(prisma.frequencia.deleteMany).not.toHaveBeenCalled();
      expect(prisma.frequencia.updateMany).not.toHaveBeenCalled();
    });

    it('atribui turma a quem não tem turma usando a etapa da matrícula', async () => {
      prisma.catequizando.findUnique.mockResolvedValue(
        atual({ turmaId: null, turma: null, matricula: { etapaId: 1n } }),
      );
      prisma.turma.findUnique.mockResolvedValue({ id: 2n, ativa: true, etapaId: 1n });
      prisma.catequizando.findFirst.mockResolvedValue(filho());
      prisma.catequizandoTurmaVinculo.findFirst.mockResolvedValue(null);
      await service.updateTurma('5', '2', '1', USER_ROLES.COORDENADOR);
      expect(prisma.catequizando.updateMany).toHaveBeenCalledWith({
        where: { id: 5n, turmaId: null },
        data: { turmaId: 2n },
      });
      expect(prisma.catequizandoTurmaVinculo.create.mock.calls[0][0].data).toEqual(
        expect.objectContaining({ catequizandoId: 5n, turmaId: 2n, origem: 'ATRIBUICAO', usuarioInicioId: 1n }),
      );
      expect(prisma.catequizandoTurmaVinculo.updateMany).not.toHaveBeenCalled();
    });

    it('recusa turma de outra etapa, turma inativa, turma inexistente e ids inválidos', async () => {
      prisma.catequizando.findUnique.mockResolvedValue(atual());
      prisma.turma.findUnique.mockResolvedValue({ id: 2n, ativa: true, etapaId: 99n });
      await expect(service.updateTurma('5', '2', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(BadRequestException);

      prisma.turma.findUnique.mockResolvedValue({ id: 2n, ativa: false, etapaId: 1n });
      await expect(service.updateTurma('5', '2', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(BadRequestException);

      prisma.turma.findUnique.mockResolvedValue(null);
      await expect(service.updateTurma('5', '2', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(NotFoundException);

      await expect(service.updateTurma('abc', '2', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(BadRequestException);
      await expect(service.updateTurma('5', '9999999999999999999999', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.catequizando.update).not.toHaveBeenCalled();
    });

    it('é idempotente para a mesma turma e recusa catequizando inexistente', async () => {
      prisma.catequizando.findUnique.mockResolvedValue(atual());
      prisma.turma.findUnique.mockResolvedValue({ id: 1n, ativa: true, etapaId: 1n });
      prisma.catequizando.findFirst.mockResolvedValue(filho());
      await service.updateTurma('5', '1', '1', USER_ROLES.COORDENADOR);
      expect(prisma.catequizando.update).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.catequizandoTurmaVinculo.create).not.toHaveBeenCalled();

      prisma.catequizando.findUnique.mockResolvedValue(null);
      await expect(service.updateTurma('5', '1', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(NotFoundException);
    });
  });

  describe('listagem e leitura com escopo', () => {
    it('responsável só lista os próprios filhos, resolvidos pelo usuário da sessão', async () => {
      prisma.catequizando.findMany.mockResolvedValue([]);
      prisma.catequizando.count.mockResolvedValue(0);
      await service.findAll(undefined, '77', '10', USER_ROLES.RESPONSAVEL);
      const where = prisma.catequizando.findMany.mock.calls[0][0].where;
      expect(where.AND).toContainEqual({ responsavel: { usuarioId: 10n } });
      // tentativa de filtrar por outro responsável é ignorada para este perfil
      expect(JSON.stringify(where, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))).not.toContain(
        '"responsavelId":"77"',
      );
    });

    it('catequista só lista catequizandos das próprias turmas', async () => {
      prisma.catequizando.findMany.mockResolvedValue([]);
      prisma.catequizando.count.mockResolvedValue(0);
      await service.findAll(undefined, undefined, '10', USER_ROLES.CATEQUISTA);
      expect(prisma.catequizando.findMany.mock.calls[0][0].where.AND).toContainEqual({
        turma: { catequistas: { some: { catequista: { usuarioId: 10n } } } },
      });
    });

    it('coordenador lista sem turma e a resposta traz dados do responsável achatados', async () => {
      prisma.catequizando.findMany.mockResolvedValue([filho({ turmaId: null, turma: null })]);
      prisma.catequizando.count.mockResolvedValue(1);
      const r = await service.findAll(undefined, undefined, '1', USER_ROLES.COORDENADOR, 20, 0, true);
      expect(prisma.catequizando.findMany.mock.calls[0][0].where.AND).toContainEqual({ turmaId: null });
      expect(r.catequizandos[0].etapa).toBeNull();
      expect(r.catequizandos[0].responsavel).toEqual({
        id: 9n,
        nome: 'Mae',
        email: 'm@example.invalid',
        telefone: null,
      });
    });

    it('aplica busca por nome, etapa de referência e situação da matrícula sem abrir o escopo', async () => {
      prisma.catequizando.findMany.mockResolvedValue([]);
      prisma.catequizando.count.mockResolvedValue(0);
      await service.findAll(undefined, undefined, '10', USER_ROLES.SECRETARIA, 20, 0, false, {
        busca: ' Ana ',
        etapaId: '3',
        situacao: 'APROVADA',
        situacaoCatequizando: 'ATIVO',
      });
      const and = prisma.catequizando.findMany.mock.calls[0][0].where.AND;
      expect(and).toContainEqual({ nome: { contains: 'Ana', mode: 'insensitive' } });
      expect(and).toContainEqual({ OR: [{ turma: { etapaId: 3n } }, { turmaId: null, matricula: { etapaId: 3n } }] });
      expect(and).toContainEqual({ matricula: { status: 'APROVADA' } });
      expect(and).toContainEqual({ OR: [{ situacao: 'ATIVO' }, { situacao: null }] });
    });

    it('responsável continua restrito aos próprios filhos mesmo com filtros', async () => {
      prisma.catequizando.findMany.mockResolvedValue([]);
      prisma.catequizando.count.mockResolvedValue(0);
      await service.findAll(undefined, undefined, '10', USER_ROLES.RESPONSAVEL, 20, 0, false, { busca: 'x' });
      expect(prisma.catequizando.findMany.mock.calls[0][0].where.AND).toContainEqual({
        responsavel: { usuarioId: 10n },
      });
    });

    it('rejeita etapa inválida', async () => {
      await expect(
        service.findAll(undefined, undefined, '1', USER_ROLES.ADMINISTRADOR, 20, 0, false, { etapaId: 'abc' }),
      ).rejects.toThrow();
    });

    it('expõe a situação da matrícula na listagem', async () => {
      prisma.catequizando.findMany.mockResolvedValue([
        filho({ matricula: { id: 4n, status: 'PENDENTE', etapa: { id: 1n, nome: 'E1' } } }),
      ]);
      prisma.catequizando.count.mockResolvedValue(1);
      const r = await service.findAll(undefined, undefined, '1', USER_ROLES.COORDENADOR);
      expect(r.catequizandos[0].situacaoMatricula).toBe('PENDENTE');
    });

    it('sem turma, a etapa exibida vem da matrícula', async () => {
      prisma.catequizando.findFirst.mockResolvedValue(
        filho({ turma: null, matricula: { etapa: { id: 3n, nome: 'Etapa 3' } } }),
      );
      const r = await service.findOne('5', '1', USER_ROLES.COORDENADOR);
      expect(r.etapa).toEqual({ id: 3n, nome: 'Etapa 3' });
      expect(r).not.toHaveProperty('matricula');
    });

    it('findOne: responsável de outra família recebe 403 e o filtro usa o usuário dono', async () => {
      prisma.catequizando.findFirst.mockResolvedValue(null);
      await expect(service.findOne('5', '10', USER_ROLES.RESPONSAVEL)).rejects.toThrow(ForbiddenException);
      expect(prisma.catequizando.findFirst.mock.calls[0][0].where).toMatchObject({
        id: 5n,
        responsavel: { usuarioId: 10n },
      });
    });

    it('findOne: catequista de outra turma recebe 403; inexistente para coordenador recebe 404', async () => {
      prisma.catequizando.findFirst.mockResolvedValue(null);
      await expect(service.findOne('5', '10', USER_ROLES.CATEQUISTA)).rejects.toThrow(ForbiddenException);
      await expect(service.findOne('5', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(NotFoundException);
      await expect(service.findOne('x', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(BadRequestException);
    });

    it('sem papel definido nada é devolvido', async () => {
      prisma.catequizando.findFirst.mockResolvedValue(null);
      await expect(service.findOne('5', '1', undefined)).rejects.toThrow(ForbiddenException);
    });
  });
});
