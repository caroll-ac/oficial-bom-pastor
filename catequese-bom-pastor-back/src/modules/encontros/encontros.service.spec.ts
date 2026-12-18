import { Test, TestingModule } from '@nestjs/testing';
import { EncontrosService } from './encontros.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { USER_ROLES } from '../../common/constants/user-roles';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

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
    },
    conteudoCatequetico: {
      findUnique: jest.fn(),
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
    jest.clearAllMocks();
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
    it('deve criar encontro com COORDENADOR', async () => {
      const dto = {
        turmaId: '1',
        data: '2024-02-15T14:30:00Z',
        tema: 'Novo Tema',
        conteudoId: '1',
        local: 'Sala',
        observacoes: 'Obs',
      };

      mockPrismaService.turma.findUnique.mockResolvedValue({
        id: BigInt('1'),
        nome: 'Turma A',
      });

      mockPrismaService.conteudoCatequetico.findUnique.mockResolvedValue({
        id: BigInt('1'),
        titulo: 'Conteúdo 1',
      });

      mockPrismaService.catequizando.findMany.mockResolvedValue([{ id: BigInt('1') }, { id: BigInt('2') }]);

      mockPrismaService.encontroCatequetico.create.mockResolvedValue({
        id: BigInt('1'),
        turmaId: BigInt('1'),
        conteudoId: BigInt('1'),
        data: new Date(dto.data),
        tema: dto.tema,
        local: dto.local,
        observacoes: dto.observacoes,
        turma: { id: BigInt('1'), nome: 'Turma A' },
        conteudo: { id: BigInt('1'), titulo: 'Conteúdo 1' },
        _count: { frequencias: 2 },
      });

      const result = await service.criarEncontro('1', USER_ROLES.COORDENADOR, dto);

      expect(result.id).toBe('1');
      expect(result.tema).toBe('Novo Tema');
      expect(result.totalParticipantes).toBe(2);
    });

    it('deve lançar ForbiddenException se CATEQUISTA tenta criar', async () => {
      const dto = {
        turmaId: '1',
        data: '2024-02-15T14:30:00Z',
        tema: 'Novo Tema',
      };

      await expect(service.criarEncontro('1', USER_ROLES.CATEQUISTA, dto)).rejects.toThrow(ForbiddenException);
    });

    it('deve lançar BadRequestException se turma não existe', async () => {
      const dto = {
        turmaId: '999',
        data: '2024-02-15T14:30:00Z',
        tema: 'Novo Tema',
      };

      mockPrismaService.turma.findUnique.mockResolvedValue(null);

      await expect(service.criarEncontro('1', USER_ROLES.COORDENADOR, dto)).rejects.toThrow(BadRequestException);
    });

    it('deve lançar BadRequestException se data é inválida', async () => {
      const dto = {
        turmaId: '1',
        data: 'data-invalida',
        tema: 'Novo Tema',
      };

      mockPrismaService.turma.findUnique.mockResolvedValue({
        id: BigInt('1'),
        nome: 'Turma A',
      });

      await expect(service.criarEncontro('1', USER_ROLES.COORDENADOR, dto)).rejects.toThrow(BadRequestException);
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
