import { Test, TestingModule } from '@nestjs/testing';
import { EncontrosService } from './encontros.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { USER_ROLES } from '../../common/constants/user-roles';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  ERRO_CATEQUISTA_NAO_CRIA,
  ERRO_CATEQUISTA_SO_DATA_E_OBS,
  ERRO_EDICAO_COM_CHAMADA,
  ERRO_ENCONTRO_CANCELADO,
  ERRO_TURMA_SEM_ACESSO,
} from './encontros.service';
import { filtroConteudoAcessivel } from '../conteudos/acesso-conteudo';
import { detalhesCancelamento } from '../frequencia/chamada';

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
    catequizandoTurmaVinculo: { findMany: jest.fn() },
    historicoVinculosMarco: { findUnique: jest.fn() },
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
    // Composição histórica: marco T0 em 2026-01-01 e, por padrão, 3 catequizandos com vínculo legado (aberto) em
    // qualquer turma consultada; cada teste pode sobrescrever.
    mockPrismaService.frequencia.findMany.mockResolvedValue([]);
    mockPrismaService.historicoVinculosMarco.findUnique.mockResolvedValue({ marcoEm: new Date('2026-01-01T00:00:00Z') });
    mockPrismaService.catequizandoTurmaVinculo.findMany.mockImplementation(async ({ where }: any) =>
      (where.turmaId.in as bigint[]).flatMap((turmaId) =>
        [1n, 2n, 3n].map((catequizandoId) => ({ catequizandoId, turmaId, inicioEm: null, fimEm: null })),
      ),
    );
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

    it('devolve o motivo da justificativa à equipe', async () => {
      const usuarioId = BigInt('1');
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        conteudoId: BigInt('1'),
        data: new Date(),
        tema: 'Tema 1',
        local: null,
        observacoes: null,
        turma: { id: BigInt('1'), nome: 'Turma A', catequistas: [{ catequista: { usuarioId } }] },
        conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
        frequencias: [
          {
            id: BigInt('5'),
            catequizandoId: BigInt('7'),
            status: 'JUSTIFICADO',
            catequizando: { id: BigInt('7'), nome: 'Ana' },
            justificativas: [{ motivo: 'Doença' }],
          },
        ],
        _count: { frequencias: 1 },
      });
      const equipe = await service.obterEncontro('1', usuarioId.toString(), USER_ROLES.CATEQUISTA);
      expect(equipe.frequencias[0].motivo).toBe('Doença');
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
      turma: { id: BigInt('1'), nome: 'Turma A' },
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
      expect(result.totalParticipantes).toBe(3);
      expect(result.chamada).toMatchObject({ situacao: 'PENDENTE', registrados: 0, esperados: 3 });
      expect(mockPrismaService.catequizando.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.encontroCatequetico.create.mock.calls[0][0].data).not.toHaveProperty('frequencias');
    });

    it('deve criar encontro com ADMINISTRADOR', async () => {
      mockPrismaService.turma.findUnique.mockResolvedValue({ id: BigInt('1') });
      mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue({ id: BigInt('1') });
      mockPrismaService.encontroCatequetico.create.mockResolvedValue(criado());

      await expect(service.criarEncontro('1', USER_ROLES.ADMINISTRADOR, dto)).resolves.toMatchObject({ id: '1' });
    });

    it('CATEQUISTA não cria encontros: só a coordenação cria (nada é consultado nem gravado)', async () => {
      await expect(service.criarEncontro('7', USER_ROLES.CATEQUISTA, dto)).rejects.toThrow(ERRO_CATEQUISTA_NAO_CRIA);
      expect(mockPrismaService.turma.findFirst).not.toHaveBeenCalled();
      expect(mockPrismaService.encontroCatequetico.create).not.toHaveBeenCalled();
    });

    it('coordenação rejeita conteúdo ausente ou identificadores inválidos com 400', async () => {
      await expect(
        service.criarEncontro('1', USER_ROLES.COORDENADOR, { ...dto, conteudoId: undefined }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.criarEncontro('1', USER_ROLES.COORDENADOR, { ...dto, turmaId: '1; DROP' }),
      ).rejects.toBeInstanceOf(BadRequestException);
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

  describe('composição histórica da chamada', () => {
    const base = {
      turmaId: BigInt(1),
      conteudoId: BigInt(1),
      tema: 'T',
      observacoes: null,
      turma: { id: BigInt(1), nome: 'A', local: null },
      conteudo: { id: BigInt(1), titulo: 'C' },
      frequencias: [],
    };

    it('esperados vêm do vínculo na data do encontro, não da turma atual; encontro anterior ao T0 é LEGADA', async () => {
      // Hoje só Ana está na turma; Bia saiu em 2026-02-10 e Caio entrou em 2026-03-01.
      mockPrismaService.catequizandoTurmaVinculo.findMany.mockResolvedValue([
        { catequizandoId: 1n, turmaId: 1n, inicioEm: null, fimEm: null },
        { catequizandoId: 2n, turmaId: 1n, inicioEm: null, fimEm: new Date('2026-02-10T00:00:00Z') },
        { catequizandoId: 3n, turmaId: 1n, inicioEm: new Date('2026-03-01T00:00:00Z'), fimEm: null },
      ]);
      mockPrismaService.frequencia.findMany.mockResolvedValue([{ encontroId: 20n, catequizandoId: 1n }]);
      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([
        { ...base, id: 20n, data: new Date('2025-12-01T12:00:00Z'), _count: { frequencias: 1 } }, // Ana e Bia
        { ...base, id: 21n, data: new Date('2026-03-05T12:00:00Z'), _count: { frequencias: 0 } }, // Ana e Caio
      ]);
      mockPrismaService.encontroCatequetico.count.mockResolvedValue(2);

      const { encontros } = await service.listarEncontros('1', USER_ROLES.COORDENADOR);

      expect(encontros[0].chamada).toMatchObject({
        situacao: 'PARCIAL',
        registrados: 1,
        esperados: 2,
        confiabilidade: 'LEGADA',
        motivos: ['ANTERIOR_AO_MARCO', 'VINCULO_LEGADO_SEM_INICIO'],
      });
      expect(encontros[1].chamada).toMatchObject({ situacao: 'PENDENTE', esperados: 2, confiabilidade: 'LEGADA' });
      expect(encontros[0].chamada).not.toHaveProperty('esperadosIds');
      // uma consulta de vínculos para a página inteira (sem N+1)
      expect(mockPrismaService.catequizandoTurmaVinculo.findMany).toHaveBeenCalledTimes(1);
    });

    it('obterEncontro sinaliza NECESSITA_REVISAO quando há registro de quem não era da turma na data', async () => {
      mockPrismaService.catequizandoTurmaVinculo.findMany.mockResolvedValue([
        { catequizandoId: 1n, turmaId: 1n, inicioEm: null, fimEm: null },
      ]);
      mockPrismaService.frequencia.findMany.mockResolvedValue([
        { encontroId: 30n, catequizandoId: 1n },
        { encontroId: 30n, catequizandoId: 7n },
      ]);
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        ...base,
        id: 30n,
        data: new Date('2026-04-01T12:00:00Z'),
        turma: { ...base.turma, etapa: null, catequistas: [] },
        frequencias: [],
        _count: { frequencias: 2 },
      });

      const r = await service.obterEncontro('30', '1', USER_ROLES.COORDENADOR);

      expect(r.chamada).toMatchObject({
        situacao: 'CONCLUIDA',
        registrados: 1,
        esperados: 1,
        foraDoVinculo: 1,
        confiabilidade: 'NECESSITA_REVISAO',
      });
    });

    it('turma sem catequizandos na data do encontro: sem participantes, e o total cai para os registros', async () => {
      mockPrismaService.catequizandoTurmaVinculo.findMany.mockResolvedValue([]);
      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([
        { ...base, id: 40n, data: new Date('2026-04-01T12:00:00Z'), _count: { frequencias: 0 } },
      ]);
      mockPrismaService.encontroCatequetico.count.mockResolvedValue(1);

      const { encontros } = await service.listarEncontros('1', USER_ROLES.COORDENADOR);

      expect(encontros[0].chamada).toMatchObject({ esperados: 0, semParticipantes: true });
      expect(encontros[0].totalParticipantes).toBe(0);
    });
  });

  describe('situação da chamada', () => {
    const encontro = (frequencias: number) => ({
      id: BigInt(100 + frequencias),
      turmaId: BigInt('1'),
      conteudoId: BigInt('1'),
      data: new Date('2024-02-15'),
      tema: 'Tema',
      observacoes: null,
      turma: { id: BigInt('1'), nome: 'Turma A' },
      conteudo: { id: BigInt('1'), titulo: 'C' },
      frequencias: [],
      _count: { frequencias },
    });

    it('lista chamadas pendente, parcial e concluída para o coordenador', async () => {
      mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([encontro(0), encontro(2), encontro(3)]);
      mockPrismaService.encontroCatequetico.count.mockResolvedValue(3);
      // 3 vínculos legados na turma (padrão do beforeEach): o encontro 102 tem 2 registros e o 103 tem 3
      mockPrismaService.frequencia.findMany.mockResolvedValue([
        { encontroId: 102n, catequizandoId: 1n },
        { encontroId: 102n, catequizandoId: 2n },
        { encontroId: 103n, catequizandoId: 1n },
        { encontroId: 103n, catequizandoId: 2n },
        { encontroId: 103n, catequizandoId: 3n },
      ]);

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
      turma: { id: BigInt(1), nome: 'A', etapa: { id: BigInt(1), nome: 'E' } },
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

    it.each([USER_ROLES.COORDENADOR, USER_ROLES.ADMINISTRADOR])(
      '%s continua vendo todas as frequências',
      async (role) => {
        mockPrismaService.encontroCatequetico.findMany.mockResolvedValue([encontroComTurma]);
        mockPrismaService.encontroCatequetico.count.mockResolvedValue(1);

        await service.listarEncontros('1', role, undefined, 20, 0);

        const include = mockPrismaService.encontroCatequetico.findMany.mock.calls.at(-1)[0].include;
        expect(include.frequencias.where).toBeUndefined();
      },
    );

    it('responsável não lista encontros de turma de outra família', async () => {
      mockPrismaService.catequizando.findMany.mockResolvedValue([{ turmaId: BigInt(1) }]);

      await expect(service.listarEncontros('7', USER_ROLES.RESPONSAVEL, '99', 20, 0)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('estatísticas ignoram encontros cancelados e o responsável só conta os próprios filhos', async () => {
      mockPrismaService.catequizando.findMany.mockResolvedValue([{ turmaId: BigInt(1) }]);
      mockPrismaService.encontroCatequetico.count.mockResolvedValue(2);
      mockPrismaService.frequencia.findMany.mockResolvedValue([{ status: 'PRESENTE' }, { status: 'AUSENTE' }]);

      const resultado = await service.obterEstatisticas(USER_ROLES.RESPONSAVEL, '7');

      const where = mockPrismaService.frequencia.findMany.mock.calls.at(-1)[0].where;
      expect(JSON.stringify(where.encontro, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))).toContain(
        '[CANCELADO]',
      );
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
    const encontroExistente = (frequencias = 0) => ({
      id: BigInt('1'),
      turmaId: BigInt('1'),
      conteudoId: BigInt('1'),
      data: new Date('2024-03-15T14:30:00Z'),
      observacoes: null,
      _count: { frequencias },
    });
    const encontroAtualizado = () => ({
      id: BigInt('1'),
      turmaId: BigInt('1'),
      conteudoId: BigInt('1'),
      data: new Date('2024-03-15T14:30:00Z'),
      tema: 'Tema',
      observacoes: null,
      turma: { id: BigInt('1'), nome: 'Turma A' },
      conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
      _count: { frequencias: 0 },
    });

    it('deve atualizar encontro com ADMINISTRADOR', async () => {
      const encontroId = '1';
      const dto = {
        tema: 'Tema Atualizado',
        data: '2024-03-15T14:30:00Z',
      };

      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        conteudoId: BigInt('1'),
        data: new Date('2024-03-15T14:30:00Z'),
        observacoes: null,
        _count: { frequencias: 0 },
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

    it('perfis sem permissão (responsável, secretaria) não editam', async () => {
      for (const perfil of [USER_ROLES.RESPONSAVEL, USER_ROLES.SECRETARIA]) {
        await expect(service.atualizarEncontro('1', '1', perfil, {})).rejects.toBeInstanceOf(ForbiddenException);
      }
      expect(mockPrismaService.encontroCatequetico.update).not.toHaveBeenCalled();
    });

    it('encontro cancelado não é editável (o marcador de cancelamento não pode ser apagado)', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        conteudoId: BigInt('1'),
        data: new Date('2024-03-15T14:30:00Z'),
        observacoes: '[CANCELADO] Motivo: chuva. Original: ',
        _count: { frequencias: 0 },
      });

      for (const perfil of [USER_ROLES.COORDENADOR, USER_ROLES.ADMINISTRADOR, USER_ROLES.CATEQUISTA]) {
        await expect(service.atualizarEncontro('1', '7', perfil, { observacoes: 'novo' })).rejects.toBeInstanceOf(
          ConflictException,
        );
      }
      expect(mockPrismaService.encontroCatequetico.update).not.toHaveBeenCalled();
    });

    it('texto vazio limpa as observações e campo ausente as mantém', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(encontroExistente());
      mockPrismaService.encontroCatequetico.update.mockResolvedValue(encontroAtualizado());

      await service.atualizarEncontro('1', '1', USER_ROLES.COORDENADOR, { observacoes: '   ' });
      await service.atualizarEncontro('1', '1', USER_ROLES.COORDENADOR, { tema: ' Novo ' });

      const [limpa, mantem] = mockPrismaService.encontroCatequetico.update.mock.calls.map(([arg]) => arg.data);
      expect(limpa.observacoes).toBeNull();
      expect(mantem.observacoes).toBeUndefined();
      expect(mantem.tema).toBe('Novo');
    });

    describe('CATEQUISTA', () => {
      beforeEach(() => {
        mockPrismaService.turma.findFirst.mockResolvedValue({ id: BigInt('1') });
        mockPrismaService.encontroCatequetico.update.mockResolvedValue(encontroAtualizado());
      });

      it('edita as observações do encontro da própria turma, mesmo com chamada registrada', async () => {
        mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(encontroExistente(12));

        await service.atualizarEncontro('1', '7', USER_ROLES.CATEQUISTA, { observacoes: 'Nota' });

        expect(mockPrismaService.turma.findFirst).toHaveBeenCalledWith({
          where: { id: BigInt('1'), catequistas: { some: { catequista: { usuarioId: BigInt('7') } } } },
          select: { id: true },
        });
        expect(mockPrismaService.encontroCatequetico.update).toHaveBeenCalledTimes(1);
      });

      it('não altera tema nem conteúdo: só data e observações (mesmo reenviando o mesmo valor)', async () => {
        mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(encontroExistente(0));
        mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue({ id: BigInt('1') });

        await expect(service.atualizarEncontro('1', '7', USER_ROLES.CATEQUISTA, { tema: 'Outro' })).rejects.toThrow(
          ERRO_CATEQUISTA_SO_DATA_E_OBS,
        );
        await expect(service.atualizarEncontro('1', '7', USER_ROLES.CATEQUISTA, { conteudoId: '1' })).rejects.toThrow(
          ERRO_CATEQUISTA_SO_DATA_E_OBS,
        );
        expect(mockPrismaService.encontroCatequetico.update).not.toHaveBeenCalled();
      });

      it('nega turma sem vínculo', async () => {
        mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(encontroExistente());
        mockPrismaService.turma.findFirst.mockResolvedValue(null);

        await expect(service.atualizarEncontro('1', '7', USER_ROLES.CATEQUISTA, { observacoes: 'X' })).rejects.toThrow(
          ERRO_TURMA_SEM_ACESSO,
        );
        expect(mockPrismaService.encontroCatequetico.update).not.toHaveBeenCalled();
      });

      it('com chamada registrada não altera a data, mas reenviar a mesma data é aceito', async () => {
        mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(encontroExistente(12));

        await expect(
          service.atualizarEncontro('1', '7', USER_ROLES.CATEQUISTA, { data: '2024-03-16T14:30:00Z' }),
        ).rejects.toThrow(ERRO_EDICAO_COM_CHAMADA);
        expect(mockPrismaService.encontroCatequetico.update).not.toHaveBeenCalled();

        // o formulário reenvia a data atual (sem segundos): nada mudou de fato
        await service.atualizarEncontro('1', '7', USER_ROLES.CATEQUISTA, { data: '2024-03-15T14:30:00.000Z', observacoes: 'ok' });
        expect(mockPrismaService.encontroCatequetico.update).toHaveBeenCalledTimes(1);
      });

      it('sem chamada registrada remarca a data do encontro da própria turma', async () => {
        mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(encontroExistente(0));

        await service.atualizarEncontro('1', '7', USER_ROLES.CATEQUISTA, { data: '2024-03-22T14:30:00Z' });

        expect(mockPrismaService.encontroCatequetico.update.mock.calls[0][0].data).toMatchObject({
          data: new Date('2024-03-22T14:30:00Z'),
          conteudoId: undefined,
          tema: undefined,
        });
      });
    });

    describe.each([USER_ROLES.COORDENADOR, USER_ROLES.ADMINISTRADOR])('%s com chamada registrada', (perfil) => {
      beforeEach(() => {
        mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(encontroExistente(12));
        mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue({ id: BigInt('2') });
        mockPrismaService.encontroCatequetico.update.mockResolvedValue(encontroAtualizado());
      });

      it('não altera data nem conteúdo', async () => {
        await expect(service.atualizarEncontro('1', '1', perfil, { data: '2024-03-22T14:30:00Z' })).rejects.toThrow(
          ERRO_EDICAO_COM_CHAMADA,
        );
        await expect(service.atualizarEncontro('1', '1', perfil, { conteudoId: '2' })).rejects.toThrow(
          ERRO_EDICAO_COM_CHAMADA,
        );
        await expect(
          service.atualizarEncontro('1', '1', perfil, { data: '2024-03-22T14:30:00Z', conteudoId: '2', tema: 'X' }),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(mockPrismaService.encontroCatequetico.update).not.toHaveBeenCalled();
        expect(mockPrismaService.frequencia.deleteMany).not.toHaveBeenCalled();
      });

      it('altera tema e observações sem tocar em frequência', async () => {
        await service.atualizarEncontro('1', '1', perfil, { tema: ' Novo tema ', observacoes: 'Nota' });

        const [chamada] = mockPrismaService.encontroCatequetico.update.mock.calls;
        expect(chamada[0].data).toEqual({
          data: undefined,
          tema: 'Novo tema',
          conteudoId: undefined,
          observacoes: 'Nota',
        });
        expect(mockPrismaService.frequencia.deleteMany).not.toHaveBeenCalled();
      });

      it('reenviar a data (sem segundos) e o conteúdo atuais não conta como alteração', async () => {
        mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue({ id: BigInt('1') });

        await service.atualizarEncontro('1', '1', perfil, {
          data: '2024-03-15T14:30:00.000Z',
          conteudoId: '1',
          tema: 'Mesmo encontro',
        });

        expect(mockPrismaService.encontroCatequetico.update).toHaveBeenCalledTimes(1);
      });
    });

    it('sem chamada registrada a coordenação ainda altera data e conteúdo', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue(encontroExistente(0));
      mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue({ id: BigInt('2') });
      mockPrismaService.encontroCatequetico.update.mockResolvedValue(encontroAtualizado());

      await service.atualizarEncontro('1', '1', USER_ROLES.COORDENADOR, {
        data: '2024-03-22T14:30:00Z',
        conteudoId: '2',
      });

      expect(mockPrismaService.encontroCatequetico.update).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.turma.findFirst).not.toHaveBeenCalled();
    });

    it('encontro cancelado também recusa só tema, e o cancelamento permanece intacto', async () => {
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        ...encontroExistente(5),
        observacoes: '[CANCELADO] Motivo: chuva. Original: nota',
      });

      await expect(service.atualizarEncontro('1', '1', USER_ROLES.ADMINISTRADOR, { tema: 'X' })).rejects.toThrow(
        ERRO_ENCONTRO_CANCELADO,
      );
      expect(mockPrismaService.encontroCatequetico.update).not.toHaveBeenCalled();
    });
  });

  describe('detalhes do cancelamento', () => {
    it('separa motivo e observações originais e mantém a data do encontro', () => {
      expect(detalhesCancelamento('[CANCELADO] Motivo: Falta de sala. Original: Levar material')).toEqual({
        motivoCancelamento: 'Falta de sala',
        observacoesOriginais: 'Levar material',
      });
      expect(detalhesCancelamento('[CANCELADO] Motivo: Chuva.. Original: ')).toEqual({
        motivoCancelamento: 'Chuva.',
        observacoesOriginais: null,
      });
      expect(detalhesCancelamento('Observação comum')).toEqual({
        motivoCancelamento: null,
        observacoesOriginais: 'Observação comum',
      });
      expect(detalhesCancelamento(null)).toEqual({ motivoCancelamento: null, observacoesOriginais: null });
    });

    it('obterEncontro devolve selo, motivo e a data original de um encontro cancelado', async () => {
      const data = new Date('2024-03-15T14:30:00Z');
      mockPrismaService.encontroCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        conteudoId: BigInt('1'),
        data,
        tema: 'Tema',
        observacoes: '[CANCELADO] Motivo: Feriado. Original: Trazer bíblia',
        turma: {
          id: BigInt('1'),
          nome: 'Turma A',
          local: null,
          etapa: null,
          catequistas: [],
        },
        conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
        frequencias: [],
        _count: { frequencias: 0 },
      });

      const result = await service.obterEncontro('1', '1', USER_ROLES.COORDENADOR);

      expect(result.cancelado).toBe(true);
      expect(result.motivoCancelamento).toBe('Feriado');
      expect(result.observacoesOriginais).toBe('Trazer bíblia');
      expect(result.data).toBe(data);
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
