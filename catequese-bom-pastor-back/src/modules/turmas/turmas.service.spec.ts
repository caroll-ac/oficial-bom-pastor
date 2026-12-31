import { Test, TestingModule } from '@nestjs/testing';
import { TurmasService } from './turmas.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { USER_ROLES } from '../../common/constants/user-roles';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('TurmasService', () => {
  let service: TurmasService;
  let prisma: PrismaService;

  const mockTurma = {
    id: BigInt(1),
    nome: 'Turma 1º Ano A',
    ano: 1,
    etapaId: BigInt(1),
    horario: '14:30',
    local: 'Sala 1',
    ativa: true,
    etapa: {
      id: BigInt(1),
      nome: 'Iniciação',
      descricao: 'Primeiro ano de catequese',
      ordem: 1,
      ativa: true,
    },
    catequistas: [
      {
        catequistaId: BigInt(10),
        turmaId: BigInt(1),
        catequista: { id: BigInt(7), usuarioId: BigInt(10), nome: 'João' },
      },
    ],
    catequizandos: [],
    encontros: [],
    eventos: [],
    _count: {
      catequizandos: 0,
      encontros: 0,
      eventos: 0,
    },
  };

  const mockEtapa = {
    id: BigInt(1),
    nome: 'Iniciação',
    descricao: 'Primeiro ano de catequese',
    ordem: 1,
    ativa: true,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TurmasService,
        {
          provide: PrismaService,
          useValue: {
            turma: {
              findMany: jest.fn(),
              findUnique: jest.fn(),
              count: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
            etapaCatequetica: {
              findUnique: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<TurmasService>(TurmasService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('should return all turmas for ADMINISTRADOR', async () => {
      const mockData = [mockTurma];
      (prisma.turma.findMany as jest.Mock).mockResolvedValue(mockData);
      (prisma.turma.count as jest.Mock).mockResolvedValue(1);

      const result = await service.findAll(20, 0, USER_ROLES.ADMINISTRADOR, '1');

      expect(result.total).toBe(1);
      expect(result.turmas).toEqual(mockData);
      expect(prisma.turma.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { ativa: true },
        }),
      );
    });

    it('should return all turmas for COORDENADOR', async () => {
      const mockData = [mockTurma];
      (prisma.turma.findMany as jest.Mock).mockResolvedValue(mockData);
      (prisma.turma.count as jest.Mock).mockResolvedValue(1);

      const result = await service.findAll(20, 0, USER_ROLES.COORDENADOR, '2');

      expect(result.total).toBe(1);
      expect(result.turmas).toEqual(mockData);
    });

    it('should return only CATEQUISTA turmas filtered by userId', async () => {
      const usuarioId = '10';
      const mockData = [mockTurma];
      (prisma.turma.findMany as jest.Mock).mockResolvedValue(mockData);
      (prisma.turma.count as jest.Mock).mockResolvedValue(1);

      const result = await service.findAll(20, 0, USER_ROLES.CATEQUISTA, usuarioId);

      expect(result.total).toBe(1);
      expect(prisma.turma.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            ativa: true,
            catequistas: {
              some: {
                catequista: { usuarioId: BigInt(usuarioId) },
              },
            },
          },
        }),
      );
    });

    it('should throw ForbiddenException for SECRETARIA', async () => {
      await expect(service.findAll(20, 0, USER_ROLES.SECRETARIA, '1')).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for RESPONSAVEL', async () => {
      await expect(service.findAll(20, 0, USER_ROLES.RESPONSAVEL, '1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findOne', () => {
    it('should return turma for ADMINISTRADOR with valid access', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);

      const result = await service.findOne('1', USER_ROLES.ADMINISTRADOR, '1');

      expect(result).toEqual(mockTurma);
    });

    it('should throw NotFoundException when turma not found', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.findOne('999', USER_ROLES.ADMINISTRADOR, '1')).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when turma is inactive', async () => {
      const inactiveTurma = { ...mockTurma, ativa: false };
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(inactiveTurma);

      await expect(service.findOne('1', USER_ROLES.ADMINISTRADOR, '1')).rejects.toThrow(NotFoundException);
    });

    it('should allow CATEQUISTA to access their own turma', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);

      const result = await service.findOne('1', USER_ROLES.CATEQUISTA, '10');

      expect(result).toEqual(mockTurma);
    });

    it('should throw ForbiddenException when CATEQUISTA accesses other turma', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);

      await expect(service.findOne('1', USER_ROLES.CATEQUISTA, '99')).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for SECRETARIA', async () => {
      await expect(service.findOne('1', USER_ROLES.SECRETARIA, '1')).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for RESPONSAVEL', async () => {
      await expect(service.findOne('1', USER_ROLES.RESPONSAVEL, '1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('create', () => {
    const createDto = {
      nome: 'Nova Turma',
      ano: 1,
      etapaId: '1',
      horario: '14:30',
      local: 'Sala 1',
    };

    it('should create turma with valid etapaId', async () => {
      (prisma.etapaCatequetica.findUnique as jest.Mock).mockResolvedValue(mockEtapa);
      (prisma.turma.create as jest.Mock).mockResolvedValue(mockTurma);

      const result = await service.create(createDto, '1', USER_ROLES.ADMINISTRADOR);

      expect(result).toEqual(mockTurma);
      expect(prisma.turma.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            nome: 'Nova Turma',
            ano: 1,
            etapaId: BigInt(1),
            horario: '14:30',
            local: 'Sala 1',
            ativa: true,
          }),
        }),
      );
    });

    it('should throw BadRequestException for invalid etapaId', async () => {
      (prisma.etapaCatequetica.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.create(createDto, '1', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(BadRequestException);
    });

    it('should allow COORDENADOR to create turma', async () => {
      (prisma.etapaCatequetica.findUnique as jest.Mock).mockResolvedValue(mockEtapa);
      (prisma.turma.create as jest.Mock).mockResolvedValue(mockTurma);

      await expect(service.create(createDto, '1', USER_ROLES.COORDENADOR)).resolves.toBeDefined();
    });

    it('should throw ForbiddenException for SECRETARIA and RESPONSAVEL', async () => {
      await expect(service.create(createDto, '1', USER_ROLES.SECRETARIA)).rejects.toThrow(ForbiddenException);
      await expect(service.create(createDto, '1', USER_ROLES.RESPONSAVEL)).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for CATEQUISTA', async () => {
      await expect(service.create(createDto, '1', USER_ROLES.CATEQUISTA)).rejects.toThrow(ForbiddenException);
    });

    it('should use campo "local" not "sala"', async () => {
      (prisma.etapaCatequetica.findUnique as jest.Mock).mockResolvedValue(mockEtapa);
      (prisma.turma.create as jest.Mock).mockResolvedValue(mockTurma);

      await service.create(createDto, '1', USER_ROLES.ADMINISTRADOR);

      const callArgs = (prisma.turma.create as jest.Mock).mock.calls[0][0];
      expect(callArgs.data).toHaveProperty('local');
      expect(callArgs.data).not.toHaveProperty('sala');
      expect(callArgs.data).not.toHaveProperty('administradorId');
    });
  });

  describe('update', () => {
    const updateDto = {
      nome: 'Turma Atualizada',
      local: 'Sala 2',
    };

    it('should update turma with valid fields', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);
      (prisma.turma.update as jest.Mock).mockResolvedValue({
        ...mockTurma,
        ...updateDto,
      });

      const result = await service.update('1', updateDto, USER_ROLES.ADMINISTRADOR);

      expect(result.nome).toBe('Turma Atualizada');
      expect(prisma.turma.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            nome: 'Turma Atualizada',
            local: 'Sala 2',
          }),
        }),
      );
    });

    it('should throw NotFoundException when turma not found', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.update('999', updateDto, USER_ROLES.ADMINISTRADOR)).rejects.toThrow(NotFoundException);
    });

    it('should allow COORDENADOR to update turma', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);
      (prisma.turma.update as jest.Mock).mockResolvedValue(mockTurma);

      await expect(service.update('1', updateDto, USER_ROLES.COORDENADOR)).resolves.toBeDefined();
    });

    it('should throw ForbiddenException for CATEQUISTA, SECRETARIA and RESPONSAVEL', async () => {
      await expect(service.update('1', updateDto, USER_ROLES.CATEQUISTA)).rejects.toThrow(ForbiddenException);
      await expect(service.update('1', updateDto, USER_ROLES.SECRETARIA)).rejects.toThrow(ForbiddenException);
      await expect(service.update('1', updateDto, USER_ROLES.RESPONSAVEL)).rejects.toThrow(ForbiddenException);
    });

    it('should use "local" field not "sala"', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);
      (prisma.turma.update as jest.Mock).mockResolvedValue(mockTurma);

      await service.update('1', updateDto, USER_ROLES.ADMINISTRADOR);

      const callArgs = (prisma.turma.update as jest.Mock).mock.calls[0][0];
      expect(callArgs.data).toHaveProperty('local');
      expect(callArgs.data).not.toHaveProperty('sala');
    });
  });

  describe('remove (soft delete)', () => {
    it('should inactivate turma (soft delete)', async () => {
      const inactivatedTurma = { ...mockTurma, ativa: false };
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);
      (prisma.turma.update as jest.Mock).mockResolvedValue(inactivatedTurma);

      const result = await service.remove('1', USER_ROLES.ADMINISTRADOR);

      expect(result.message).toBe('Turma inativada com sucesso');
      expect(result.turma.ativa).toBe(false);
      expect(prisma.turma.update).toHaveBeenCalledWith({
        where: { id: BigInt(1) },
        data: { ativa: false },
      });
    });

    it('should not hard delete turma', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);
      (prisma.turma.update as jest.Mock).mockResolvedValue({
        ...mockTurma,
        ativa: false,
      });

      await service.remove('1', USER_ROLES.ADMINISTRADOR);

      expect(prisma.turma.update).toHaveBeenCalled();
      // Verificar que usa update com ativa: false (soft delete)
      expect(prisma.turma.update).toHaveBeenCalledWith({
        where: { id: BigInt(1) },
        data: { ativa: false },
      });
    });

    it('should throw NotFoundException when turma not found', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.remove('999', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for non-ADMINISTRADOR', async () => {
      await expect(service.remove('1', USER_ROLES.COORDENADOR)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getCatequizandos', () => {
    it('should return catequizandos for authorized user', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);

      const result = await service.getCatequizandos('1', USER_ROLES.ADMINISTRADOR, '1');

      expect(result).toEqual(mockTurma.catequizandos);
    });

    it('should allow CATEQUISTA to access their catequizandos', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);

      const result = await service.getCatequizandos('1', USER_ROLES.CATEQUISTA, '10');

      expect(result).toEqual(mockTurma.catequizandos);
    });

    it('should throw ForbiddenException for CATEQUISTA accessing other turma', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(mockTurma);

      await expect(service.getCatequizandos('1', USER_ROLES.CATEQUISTA, '99')).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for SECRETARIA', async () => {
      await expect(service.getCatequizandos('1', USER_ROLES.SECRETARIA, '1')).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when turma not found', async () => {
      (prisma.turma.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.getCatequizandos('999', USER_ROLES.ADMINISTRADOR, '1')).rejects.toThrow(NotFoundException);
    });
  });
});
