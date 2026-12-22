import { Test, TestingModule } from '@nestjs/testing';
import { EncontrosService } from './encontros.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { USER_ROLES } from '../../common/constants/user-roles';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { ERRO_CONTEUDO_INCOMPATIVEL, ERRO_CONTEUDO_NAO_LIBERADO, ERRO_TURMA_SEM_ACESSO } from './encontros.service';
import { filtroConteudoAcessivel } from '../conteudos/acesso-conteudo';

describe('EncontrosService', () => {
  let service: EncontrosService;
  let prisma: PrismaService;

  const mockPrismaService = {
    turmaCatequista: {
      findMany: jest.fn(),
    },
    catequizando: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    encontroCatequetico: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    turma: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    disponibilizacaoConteudo: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    conteudoCatequetico: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    frequencia: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EncontrosService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<EncontrosService>(EncontrosService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  describe('listarEncontros', () => {
    it('deve listar encontros para CATEQUISTA - suas turmas apenas', async () => {
      const usuarioId = '1';
      const turmaId = BigInt('1');

      mockPrismaService.turmaCatequista.findMany.mockResolvedValue([{ turmaId }]);

      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([
        {
          id: BigInt('1'),
          turmaId,
          conteudoId: BigInt('1'),
          data: new Date('2024-02-15'),
          tema: 'Tema 1',
          local: 'Sala 1',
          observacoes: 'Obs 1',
          turma: { id: turmaId, nome: 'Turma A' },
          conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
          frequencias: [],
          _count: { frequencias: 25 },
        },
      ]);

      mockPrismaService.encontroCatequetico.count.mockResolvedValue(1);

      const result = await service.listarEncontros(usuarioId, USER_ROLES.CATEQUISTA, undefined, 20, 0);

      expect(result.total).toBe(1);
      expect(result.encontros).toHaveLength(1);
      expect(result.encontros[0].tema).toBe('Tema 1');
    });

    describe('paginação', () => {
      const chamadas = () => mockPrismaService.encontroCatequetico.findMany.mock.calls[0][0];
      beforeEach(() => {
        mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([]);
        mockPrismaService.encontroCatequetico.count.mockResolvedValue(0);
      });
      const listar = (...args: unknown[]) =>
        (service.listarEncontros as any)('1', USER_ROLES.COORDENADOR, '1', ...args);

      it('sem page e limit usa take 20 e skip 0', async () => {
        await listar();
        expect(chamadas()).toMatchObject({ take: 20, skip: 0 });
      });
      it('page=1 e limit=20 (strings da query)', async () => {
        await listar('20', undefined, '1');
        expect(chamadas()).toMatchObject({ take: 20, skip: 0 });
      });
      it('page=3 e limit=10 → skip 20', async () => {
        await listar('10', undefined, '3');
        expect(chamadas()).toMatchObject({ take: 10, skip: 20 });
      });
      it.each([
        ['page inválida', [undefined, undefined, 'abc'], { take: 20, skip: 0 }],
        ['limit inválido', ['abc', undefined, undefined], { take: 20, skip: 0 }],
        ['page negativa', [undefined, undefined, '-1'], { take: 20, skip: 0 }],
        ['limit zero', ['0'], { take: 20, skip: 0 }],
        ['limit acima do máximo', ['5000'], { take: 100, skip: 0 }],
        ['NaN/Infinity', [NaN, Infinity, NaN], { take: 20, skip: 0 }],
      ])('%s nunca chega ao Prisma como NaN', async (_nome, args, esperado) => {
        await listar(...(args as unknown[]));
        expect(chamadas()).toMatchObject(esperado);
      });
    });

    it('deve lançar ForbiddenException se CATEQUISTA não está vinculado a turmas', async () => {
      mockPrismaService.turmaCatequista.findMany.mockResolvedValue([]);

      await expect(service.listarEncontros('1', USER_ROLES.CATEQUISTA, undefined, 20, 0)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('deve listar todos os encontros para COORDENADOR', async () => {
      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([
        {
          id: BigInt('1'),
          turmaId: BigInt('1'),
          conteudoId: BigInt('1'),
          data: new Date(),
          tema: 'Tema 1',
          local: 'Sala 1',
          observacoes: null,
          turma: { id: BigInt('1'), nome: 'Turma A' },
          conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
          frequencias: [],
          _count: { frequencias: 25 },
        },
      ]);

      mockPrismaService.encontroCatequetico.count.mockResolvedValue(1);

      const result = await service.listarEncontros('1', USER_ROLES.COORDENADOR, undefined, 20, 0);

      expect(result.total).toBe(1);
      expect(result.encontros).toHaveLength(1);
    });

    it('deve listar encontros para RESPONSAVEL - turmas dos filhos apenas', async () => {
      const usuarioId = '1';
      const turmaId = BigInt('1');

      mockPrismaService.catequizando.findMany.mockResolvedValue([{ turmaId }]);

      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([
        {
          id: BigInt('1'),
          turmaId,
          conteudoId: BigInt('1'),
          data: new Date(),
          tema: 'Tema 1',
          local: 'Sala 1',
          observacoes: null,
          turma: { id: turmaId, nome: 'Turma A' },
          conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
          frequencias: [],
          _count: { frequencias: 25 },
        },
      ]);

      mockPrismaService.encontroCatequetico.count.mockResolvedValue(1);

      const result = await service.listarEncontros(usuarioId, USER_ROLES.RESPONSAVEL, undefined, 20, 0);

      expect(result.total).toBe(1);
      expect(result.encontros).toHaveLength(1);
    });

    it('deve retornar vazio se RESPONSAVEL não tem filhos em turmas', async () => {
      mockPrismaService.catequizando.findMany.mockResolvedValue([{ turmaId: null }]);

      const result = await service.listarEncontros('1', USER_ROLES.RESPONSAVEL, undefined, 20, 0);

      expect(result.total).toBe(0);
      expect(result.encontros).toHaveLength(0);
    });
  });

  describe('obterEncontro', () => {
    it('deve obter encontro para CATEQUISTA com acesso', async () => {
      const usuarioId = BigInt('1');
      const encontroId = '1';

      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        conteudoId: BigInt('1'),
        data: new Date(),
        tema: 'Tema 1',
        local: 'Sala 1',
        observacoes: 'Obs',
        turma: {
          id: BigInt('1'),
          nome: 'Turma A',
          catequistas: [{ catequista: { usuarioId } }],
        },
        conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
        frequencias: [],
        _count: { frequencias: 25 },
      });

      const result = await service.obterEncontro(encontroId, usuarioId.toString(), USER_ROLES.CATEQUISTA);

      expect(result.id).toBe('1');
      expect(result.tema).toBe('Tema 1');
    });

    it('deve lançar ForbiddenException se CATEQUISTA não tem acesso', async () => {
      const usuarioId = '1';
      const encontroId = '1';

      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        conteudoId: BigInt('1'),
        data: new Date(),
        tema: 'Tema 1',
        local: null,
        observacoes: null,
        turma: {
          id: BigInt('1'),
          nome: 'Turma A',
          catequistas: [{ catequista: { usuarioId: BigInt('999') } }],
        },
        conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
        frequencias: [],
        _count: { frequencias: 25 },
      });

      await expect(service.obterEncontro(encontroId, usuarioId, USER_ROLES.CATEQUISTA)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('deve lançar NotFoundException se encontro não existe', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(null);

      await expect(service.obterEncontro('999', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(NotFoundException);
    });
  });

  describe('criarEncontro', () => {
    const dto = {
      turmaId: '1',
      data: '2024-02-15T14:30:00Z',
      tema: 'Novo Tema',
      conteudoId: '1',
      observacoes: 'Obs',
    };
    const criado = () => ({
      id: BigInt('1'),
      turmaId: BigInt('1'),
      conteudoId: BigInt('1'),
      data: new Date(dto.data),
      tema: dto.tema,
      observacoes: dto.observacoes,
      turma: { id: BigInt('1'), nome: 'Turma A', _count: { catequizandos: 2 } },
      conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
    });

    it('deve criar encontro com COORDENADOR sem pré-criar frequências', async () => {
      mockPrismaService.turma.findUnique.mockResolvedValue({ id: BigInt('1'), nome: 'Turma A' });
      mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue({ id: BigInt('1'), titulo: 'Conteúdo 1' });
      mockPrismaService.encontroCatequetico.create.mockResolvedValue(criado());

      const result = await service.criarEncontro('1', USER_ROLES.COORDENADOR, dto);

      expect(result.id).toBe('1');
      expect(result.tema).toBe('Novo Tema');
      expect(result.turma).toEqual({ id: BigInt('1'), nome: 'Turma A' });
      expect(result.totalParticipantes).toBe(2);
      expect(result.chamada).toEqual({ situacao: 'PENDENTE', registrados: 0, esperados: 2 });
      expect(mockPrismaService.catequizando.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.encontroCatequetico.create.mock.calls[0][0].data).not.toHaveProperty('frequencias');
    });

    it('deve criar encontro com ADMINISTRADOR', async () => {
      mockPrismaService.turma.findUnique.mockResolvedValue({ id: BigInt('1') });
      mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue({ id: BigInt('1') });
      mockPrismaService.encontroCatequetico.create.mockResolvedValue(criado());

      await expect(service.criarEncontro('1', USER_ROLES.ADMINISTRADOR, dto)).resolves.toMatchObject({ id: '1' });
    });

    describe('CATEQUISTA', () => {
      it('cria em turma vinculada com conteúdo liberado a ele', async () => {
        mockPrismaService.turma.findFirst.mockResolvedValue({ id: BigInt('1') });
        mockPrismaService.conteudoCatequetico.findFirst.mockResolvedValue({ id: BigInt('1') });
        mockPrismaService.encontroCatequetico.create.mockResolvedValue(criado());

        const result = await service.criarEncontro('7', USER_ROLES.CATEQUISTA, dto);

        expect(result.id).toBe('1');
        expect(mockPrismaService.turma.findFirst).toHaveBeenCalledWith({
          where: { id: BigInt('1'), catequistas: { some: { catequista: { usuarioId: BigInt('7') } } } },
          select: { id: true },
        });
        // acesso individual ativo OU automático pela etapa desta turma, sem restrição individual
        expect(mockPrismaService.conteudoCatequetico.findFirst).toHaveBeenCalledWith({
          where: { id: BigInt('1'), ...filtroConteudoAcessivel(BigInt('7'), BigInt('1')) },
          select: { id: true },
        });
        expect(mockPrismaService.encontroCatequetico.create).toHaveBeenCalledTimes(1);
      });

      it('nega turma sem vínculo, mesmo quando a turma ou o conteúdo não existem', async () => {
        mockPrismaService.turma.findFirst.mockResolvedValue(null);

        await expect(service.criarEncontro('7', USER_ROLES.CATEQUISTA, dto)).rejects.toThrow(ERRO_TURMA_SEM_ACESSO);
        await expect(
          service.criarEncontro('7', USER_ROLES.CATEQUISTA, { ...dto, conteudoId: undefined }),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(mockPrismaService.turma.findUnique).not.toHaveBeenCalled();
        expect(mockPrismaService.encontroCatequetico.create).not.toHaveBeenCalled();
      });

      it('nega conteúdo não liberado a este catequista', async () => {
        mockPrismaService.turma.findFirst.mockResolvedValue({ id: BigInt('1') });
        mockPrismaService.conteudoCatequetico.findFirst.mockResolvedValue(null);

        await expect(service.criarEncontro('7', USER_ROLES.CATEQUISTA, dto)).rejects.toThrow(
          ERRO_CONTEUDO_NAO_LIBERADO,
        );
        expect(mockPrismaService.encontroCatequetico.create).not.toHaveBeenCalled();
      });

      it('nega conteúdo acessível ao catequista mas de outra etapa que não a da turma do encontro', async () => {
        mockPrismaService.turma.findFirst.mockResolvedValue({ id: BigInt('1') });
        mockPrismaService.conteudoCatequetico.findFirst
          .mockResolvedValueOnce(null) // não compatível com a turma
          .mockResolvedValueOnce({ id: BigInt('1') }); // mas acessível por outra turma dele

        await expect(service.criarEncontro('7', USER_ROLES.CATEQUISTA, dto)).rejects.toThrow(
          ERRO_CONTEUDO_INCOMPATIVEL,
        );
        expect(mockPrismaService.conteudoCatequetico.findFirst.mock.calls[1][0].where).toEqual({
          id: BigInt('1'),
          ...filtroConteudoAcessivel(BigInt('7')),
        });
        expect(mockPrismaService.encontroCatequetico.create).not.toHaveBeenCalled();
      });

      it('exige o conteúdo e rejeita identificadores inválidos com 400', async () => {
        mockPrismaService.turma.findFirst.mockResolvedValue({ id: BigInt('1') });

        await expect(
          service.criarEncontro('7', USER_ROLES.CATEQUISTA, { ...dto, conteudoId: undefined }),
        ).rejects.toBeInstanceOf(BadRequestException);
        await expect(
          service.criarEncontro('7', USER_ROLES.CATEQUISTA, { ...dto, turmaId: '1; DROP' }),
        ).rejects.toBeInstanceOf(BadRequestException);
      });
    });

    it('deve lançar ForbiddenException para RESPONSAVEL, SECRETARIA e perfil indefinido', async () => {
      for (const role of [USER_ROLES.RESPONSAVEL, USER_ROLES.SECRETARIA, undefined]) {
        await expect(service.criarEncontro('1', role as never, dto)).rejects.toThrow(ForbiddenException);
      }
      expect(mockPrismaService.encontroCatequetico.create).not.toHaveBeenCalled();
    });

    it('deve lançar BadRequestException se turma não existe', async () => {
      mockPrismaService.turma.findUnique.mockResolvedValue(null);

      await expect(service.criarEncontro('1', USER_ROLES.COORDENADOR, { ...dto, turmaId: '999' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deve lançar BadRequestException se o conteúdo não for informado ou não existir', async () => {
      mockPrismaService.turma.findUnique.mockResolvedValue({ id: BigInt('1') });
      await expect(
        service.criarEncontro('1', USER_ROLES.COORDENADOR, { ...dto, conteudoId: undefined }),
      ).rejects.toThrow('Informe o conteúdo catequético');

      mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue(null);
      await expect(service.criarEncontro('1', USER_ROLES.COORDENADOR, dto)).rejects.toThrow('Conteúdo não encontrado');
    });

    it('deve lançar BadRequestException se data é inválida', async () => {
      mockPrismaService.turma.findUnique.mockResolvedValue({ id: BigInt('1'), nome: 'Turma A' });
      mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue({ id: BigInt('1') });

      await expect(
        service.criarEncontro('1', USER_ROLES.COORDENADOR, { ...dto, data: 'data-invalida' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('situação da chamada', () => {
    const encontro = (frequencias: number) => ({
      id: BigInt('1'),
      turmaId: BigInt('1'),
      conteudoId: BigInt('1'),
      data: new Date('2024-02-15'),
      tema: 'Tema',
      observacoes: null,
      turma: { id: BigInt('1'), nome: 'Turma A', _count: { catequizandos: 3 } },
      conteudo: { id: BigInt('1'), titulo: 'C' },
      frequencias: [],
      _count: { frequencias },
    });

    it('lista chamadas pendente, parcial e concluída para o coordenador', async () => {
      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([encontro(0), encontro(2), encontro(3)]);
      mockPrismaService.encontroCatequetico.count.mockResolvedValue(3);

      const { encontros } = await service.listarEncontros('1', USER_ROLES.COORDENADOR);

      expect(encontros.map((item) => item.chamada.situacao)).toEqual(['PENDENTE', 'PARCIAL', 'CONCLUIDA']);
      expect(encontros[0].totalParticipantes).toBe(3);
      expect(encontros[0].turma).not.toHaveProperty('_count');
    });

    it('obterEncontro nega acesso a perfil indefinido, responsável sem filho e catequista sem vínculo', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        ...encontro(0),
        turma: { ...encontro(0).turma, catequistas: [{ catequista: { usuarioId: BigInt('99') } }] },
      });
      mockPrismaService.catequizando.findFirst.mockResolvedValue(null);

      await expect(service.obterEncontro('1', '7', undefined as never)).rejects.toThrow(ForbiddenException);
      await expect(service.obterEncontro('1', '7', USER_ROLES.RESPONSAVEL)).rejects.toThrow(ForbiddenException);
      await expect(service.obterEncontro('1', '7', USER_ROLES.CATEQUISTA)).rejects.toThrow(ForbiddenException);
      await expect(service.obterEncontro('1', '7', USER_ROLES.ADMINISTRADOR)).resolves.toMatchObject({
        chamada: { situacao: 'PENDENTE', registrados: 0, esperados: 3 },
      });
    });
  });

  describe('privacidade na listagem e nas estatísticas', () => {
    const encontroComTurma = {
      id: BigInt(1),
      turmaId: BigInt(1),
      conteudoId: BigInt(1),
      data: new Date(),
      tema: 'T',
      observacoes: null,
      turma: { id: BigInt(1), nome: 'A', etapa: { id: BigInt(1), nome: 'E' }, _count: { catequizandos: 3 } },
      conteudo: { id: BigInt(1), titulo: 'C' },
      frequencias: [],
      _count: { frequencias: 0 },
    };

    it('responsável: o filtro de frequências por família é aplicado na consulta ao banco', async () => {
      mockPrismaService.catequizando.findMany.mockResolvedValue([{ turmaId: BigInt(1) }]);
      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([encontroComTurma]);
      mockPrismaService.encontroCatequetico.count.mockResolvedValue(1);

      await service.listarEncontros('7', USER_ROLES.RESPONSAVEL, undefined, 20, 0);

      const include = mockPrismaService.encontroCatequetico.findMany.mock.calls.at(-1)[0].include;
      expect(include.frequencias.where).toEqual({ catequizando: { responsavel: { usuarioId: BigInt(7) } } });
      // A listagem não pede o nome de ninguém: só id, status e catequizandoId
      expect(include.frequencias.select.catequizando).toBeUndefined();
    });

    it('a listagem devolve o local cadastrado na turma como local do encontro', async () => {
      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([
        { ...encontroComTurma, turma: { ...encontroComTurma.turma, local: 'Sala 3' } },
      ]);
      mockPrismaService.encontroCatequetico.count.mockResolvedValue(1);

      const resultado = await service.listarEncontros('1', USER_ROLES.COORDENADOR, undefined, 20, 0);

      expect(mockPrismaService.encontroCatequetico.findMany.mock.calls.at(-1)[0].include.turma.select.local).toBe(true);
      expect(resultado.encontros[0].turma.local).toBe('Sala 3');
    });

    it.each([USER_ROLES.COORDENADOR, USER_ROLES.ADMINISTRADOR])('%s continua vendo todas as frequências', async (role) => {
      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([encontroComTurma]);
      mockPrismaService.encontroCatequetico.count.mockResolvedValue(1);

      await service.listarEncontros('1', role, undefined, 20, 0);

      const include = mockPrismaService.encontroCatequetico.findMany.mock.calls.at(-1)[0].include;
      expect(include.frequencias.where).toBeUndefined();
    });

    it('responsável não lista encontros de turma de outra família', async () => {
      mockPrismaService.catequizando.findMany.mockResolvedValue([{ turmaId: BigInt(1) }]);

      await expect(service.listarEncontros('7', USER_ROLES.RESPONSAVEL, '99', 20, 0)).rejects.toThrow(ForbiddenException);
    });

    it('estatísticas ignoram encontros cancelados e o responsável só conta os próprios filhos', async () => {
      mockPrismaService.catequizando.findMany.mockResolvedValue([{ turmaId: BigInt(1) }]);
      mockPrismaService.encontroCatequetico.count.mockResolvedValue(2);
      mockPrismaService.frequencia.findMany.mockResolvedValue([{ status: 'PRESENTE' }, { status: 'AUSENTE' }]);

      const resultado = await service.obterEstatisticas(USER_ROLES.RESPONSAVEL, '7');

      const where = mockPrismaService.frequencia.findMany.mock.calls.at(-1)[0].where;
      expect(JSON.stringify(where.encontro, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))).toContain('[CANCELADO]');
      expect(where.catequizando).toEqual({ responsavel: { usuarioId: BigInt(7) } });
      expect(resultado.participacaoMedia).toBe(50);
    });
  });

  describe('visão do responsável e conteúdos', () => {
    it('responsável recebe só a frequência dos próprios filhos, sem catequistas', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt(1),
        turmaId: BigInt(1),
        conteudoId: BigInt(1),
        data: new Date(),
        tema: 'T',
        observacoes: null,
        turma: {
          id: BigInt(1),
          nome: 'A',
          etapa: { id: BigInt(1), nome: 'E' },
          catequistas: [{ catequista: { usuarioId: BigInt(5) } }],
          _count: { catequizandos: 3 },
        },
        conteudo: { id: BigInt(1), titulo: 'C' },
        frequencias: [],
        _count: { frequencias: 0 },
      });
      mockPrismaService.catequizando.findFirst.mockResolvedValue({ id: BigInt(9) });

      const resultado = await service.obterEncontro('1', '7', USER_ROLES.RESPONSAVEL);

      const include = mockPrismaService.encontroCatequetico.findUnique.mock.calls[0][0].include;
      expect(include.frequencias.where).toEqual({ catequizando: { responsavel: { usuarioId: BigInt(7) } } });
      expect(resultado.turma.catequistas).toEqual([]);

      mockPrismaService.encontroCatequetico.findUnique.mockClear();
      await service.obterEncontro('1', '7', USER_ROLES.COORDENADOR);
      expect(
        mockPrismaService.encontroCatequetico.findUnique.mock.calls[0][0].include.frequencias.where,
      ).toBeUndefined();
    });

    it('catequista lista só conteúdos liberados a ele; gestão lista todos; outros perfis são negados', async () => {
      mockPrismaService.conteudoCatequetico.findMany.mockResolvedValueOnce([{ id: BigInt(2), titulo: 'Liberado' }]);
      await expect(service.listarConteudos('7', USER_ROLES.CATEQUISTA)).resolves.toEqual([
        { id: '2', titulo: 'Liberado' },
      ]);
      expect(mockPrismaService.conteudoCatequetico.findMany.mock.calls[0][0].where).toEqual(
        filtroConteudoAcessivel(BigInt(7)),
      );

      mockPrismaService.conteudoCatequetico.findMany.mockResolvedValue([{ id: BigInt(3), titulo: 'Todos' }]);
      await expect(service.listarConteudos('1', USER_ROLES.COORDENADOR)).resolves.toEqual([
        { id: '3', titulo: 'Todos' },
      ]);
      await expect(service.listarConteudos('1', USER_ROLES.RESPONSAVEL)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('atualizarEncontro', () => {
    it('deve atualizar encontro com ADMINISTRADOR', async () => {
      const encontroId = '1';
      const dto = {
        tema: 'Tema Atualizado',
        data: '2024-03-15T14:30:00Z',
      };

      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
      });

      mockPrismaService.encontroCatequetico.update.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        conteudoId: BigInt('1'),
        data: new Date(dto.data),
        tema: dto.tema,
        local: null,
        observacoes: null,
        turma: { id: BigInt('1'), nome: 'Turma A' },
        conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
        _count: { frequencias: 25 },
      });

      const result = await service.atualizarEncontro(encontroId, '1', USER_ROLES.ADMINISTRADOR, dto);

      expect(result.tema).toBe('Tema Atualizado');
    });

    it('deve lançar NotFoundException se encontro não existe', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(null);

      await expect(service.atualizarEncontro('999', '1', USER_ROLES.COORDENADOR, {})).rejects.toThrow(
        NotFoundException,
      );
    });

    it('deve lançar ForbiddenException se CATEQUISTA tenta atualizar', async () => {
      await expect(service.atualizarEncontro('1', '1', USER_ROLES.CATEQUISTA, {})).rejects.toThrow(ForbiddenException);
    });
  });

  describe('cancelarEncontro', () => {
    it('deve cancelar encontro com COORDENADOR', async () => {
      const encontroId = '1';
      const dto = { motivo: 'Falta de sala disponível' };

      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        observacoes: null,
      });

      mockPrismaService.frequencia.deleteMany.mockResolvedValue({ count: 25 });

      mockPrismaService.encontroCatequetico.update.mockResolvedValue({
        id: BigInt('1'),
        observacoes: `[CANCELADO] Motivo: ${dto.motivo}. Original: null`,
      });

      const result = await service.cancelarEncontro(encontroId, '1', USER_ROLES.COORDENADOR, dto);

      expect(result.status).toBe('CANCELADO');
      expect(result.motivo).toBe('Falta de sala disponível');
    });

    it('preserva a frequência histórica: cancelar não apaga registros', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        observacoes: null,
      });
      mockPrismaService.encontroCatequetico.update.mockResolvedValue({ id: BigInt('1') });

      await service.cancelarEncontro('1', '1', USER_ROLES.COORDENADOR, { motivo: 'Chuva' });

      expect(mockPrismaService.frequencia.deleteMany).not.toHaveBeenCalled();
      const data = mockPrismaService.encontroCatequetico.update.mock.calls[0][0].data;
      expect(data.observacoes).toMatch(/^\[CANCELADO\] Motivo: Chuva\./);
    });

    it('cancelar duas vezes não reescreve as observações', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        observacoes: '[CANCELADO] Motivo: Chuva. Original: ',
      });

      const r = await service.cancelarEncontro('1', '1', USER_ROLES.ADMINISTRADOR, { motivo: 'Outro' });

      expect(r.status).toBe('CANCELADO');
      expect(mockPrismaService.encontroCatequetico.update).not.toHaveBeenCalled();
    });

    it('deve lançar NotFoundException se encontro não existe', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(null);

      await expect(
        service.cancelarEncontro('999', '1', USER_ROLES.ADMINISTRADOR, {
          motivo: 'Teste',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve lançar ForbiddenException se CATEQUISTA tenta cancelar', async () => {
      await expect(
        service.cancelarEncontro('1', '1', USER_ROLES.CATEQUISTA, {
          motivo: 'Teste',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('obterEstatisticas', () => {
    it('deve retornar estatísticas para CATEQUISTA', async () => {
      const usuarioId = '1';
      const turmaId = BigInt('1');

      mockPrismaService.turmaCatequista.findMany.mockResolvedValue([{ turmaId }]);

      mockPrismaService.encontroCatequetico.count.mockResolvedValueOnce(50);
      mockPrismaService.encontroCatequetico.count.mockResolvedValueOnce(8);

      mockPrismaService.frequencia.findMany.mockResolvedValue([
        { status: 'PRESENTE' },
        { status: 'PRESENTE' },
        { status: 'AUSENTE' },
      ]);

      const result = await service.obterEstatisticas(USER_ROLES.CATEQUISTA, usuarioId);

      expect(result.totalEncontros).toBe(50);
      expect(result.encontrosMes).toBe(8);
      expect(result.participacaoMedia).toBe(67);
    });

    it('deve retornar zeros se CATEQUISTA não está vinculado a turmas', async () => {
      mockPrismaService.turmaCatequista.findMany.mockResolvedValue([]);

      const result = await service.obterEstatisticas(USER_ROLES.CATEQUISTA, '1');

      expect(result.totalEncontros).toBe(0);
      expect(result.encontrosMes).toBe(0);
      expect(result.participacaoMedia).toBe(0);
    });
  });
});
