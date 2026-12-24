import { Test, TestingModule } from '@nestjs/testing';
import { TurmasController } from './turmas.controller';
import { TurmasService } from './turmas.service';
import { USER_ROLES } from '../../common/constants/user-roles';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('TurmasController', () => {
  let controller: TurmasController;
  let service: TurmasService;

  const mockTurma = {
    id: BigInt(1),
    nome: 'Turma 1º Ano A',
    ano: 1,
    etapaId: BigInt(1),
    horario: '14:30',
    local: 'Sala 1',
    ativa: true,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TurmasController],
      providers: [
        {
          provide: TurmasService,
          useValue: {
            findAll: jest.fn(),
            findOne: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
            getCatequizandos: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<TurmasController>(TurmasController);
    service = module.get<TurmasService>(TurmasService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('should pass userRole and userId to service', async () => {
      (service.findAll as jest.Mock).mockResolvedValue({ total: 1, turmas: [mockTurma] });

      await controller.findAll('1', USER_ROLES.ADMINISTRADOR, '20', '0');

      expect(service.findAll).toHaveBeenCalledWith(20, 0, USER_ROLES.ADMINISTRADOR, '1', undefined);
    });

    it('should use default limit and offset', async () => {
      (service.findAll as jest.Mock).mockResolvedValue({ total: 1, turmas: [mockTurma] });

      await controller.findAll('1', USER_ROLES.COORDENADOR, undefined, undefined);

      expect(service.findAll).toHaveBeenCalledWith(20, 0, USER_ROLES.COORDENADOR, '1', undefined);
    });

    it('should parse limit and offset as integers', async () => {
      (service.findAll as jest.Mock).mockResolvedValue({ total: 1, turmas: [mockTurma] });

      await controller.findAll('1', USER_ROLES.ADMINISTRADOR, '50', '100');

      expect(service.findAll).toHaveBeenCalledWith(50, 100, USER_ROLES.ADMINISTRADOR, '1', undefined);
    });
  });

  describe('findOne', () => {
    it('should pass userRole and userId to service', async () => {
      (service.findOne as jest.Mock).mockResolvedValue(mockTurma);

      await controller.findOne('1', '10', USER_ROLES.CATEQUISTA);

      expect(service.findOne).toHaveBeenCalledWith('1', USER_ROLES.CATEQUISTA, '10', undefined);
    });

    it('should return turma from service', async () => {
      (service.findOne as jest.Mock).mockResolvedValue(mockTurma);

      const result = await controller.findOne('1', '1', USER_ROLES.ADMINISTRADOR);

      expect(result).toEqual(mockTurma);
    });

    it('should throw NotFoundException when turma not found', async () => {
      (service.findOne as jest.Mock).mockRejectedValue(new NotFoundException('Turma não encontrada'));

      await expect(controller.findOne('999', '1', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(NotFoundException);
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

    it('should call service.create with correct parameters', async () => {
      (service.create as jest.Mock).mockResolvedValue(mockTurma);

      await controller.create(createDto, '1', USER_ROLES.ADMINISTRADOR);

      expect(service.create).toHaveBeenCalledWith(createDto, '1', USER_ROLES.ADMINISTRADOR);
    });

    it('should return created turma', async () => {
      (service.create as jest.Mock).mockResolvedValue(mockTurma);

      const result = await controller.create(createDto, '1', USER_ROLES.ADMINISTRADOR);

      expect(result).toEqual(mockTurma);
    });

    it('should throw ForbiddenException for non-ADMINISTRADOR', async () => {
      (service.create as jest.Mock).mockRejectedValue(new ForbiddenException('Only admins can create turmas'));

      await expect(controller.create(createDto, '1', USER_ROLES.COORDENADOR)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('update', () => {
    const updateDto = {
      nome: 'Turma Atualizada',
    };

    it('should call service.update with correct parameters', async () => {
      (service.update as jest.Mock).mockResolvedValue({
        ...mockTurma,
        ...updateDto,
      });

      await controller.update('1', updateDto, USER_ROLES.ADMINISTRADOR);

      expect(service.update).toHaveBeenCalledWith('1', updateDto, USER_ROLES.ADMINISTRADOR);
    });

    it('should return updated turma', async () => {
      const updated = { ...mockTurma, ...updateDto };
      (service.update as jest.Mock).mockResolvedValue(updated);

      const result = await controller.update('1', updateDto, USER_ROLES.ADMINISTRADOR);

      expect(result).toEqual(updated);
    });
  });

  describe('remove', () => {
    it('should call service.remove with correct parameters', async () => {
      (service.remove as jest.Mock).mockResolvedValue({
        message: 'Turma inativada com sucesso',
      });

      await controller.remove('1', USER_ROLES.ADMINISTRADOR);

      expect(service.remove).toHaveBeenCalledWith('1', USER_ROLES.ADMINISTRADOR);
    });

    it('should return success message', async () => {
      const response = { message: 'Turma inativada com sucesso', turma: mockTurma };
      (service.remove as jest.Mock).mockResolvedValue(response);

      const result = await controller.remove('1', USER_ROLES.ADMINISTRADOR);

      expect(result.message).toBe('Turma inativada com sucesso');
    });
  });

  describe('getCatequizandos', () => {
    it('should pass userRole and userId to service', async () => {
      (service.getCatequizandos as jest.Mock).mockResolvedValue([]);

      await controller.getCatequizandos('1', '10', USER_ROLES.CATEQUISTA);

      expect(service.getCatequizandos).toHaveBeenCalledWith('1', USER_ROLES.CATEQUISTA, '10', undefined);
    });

    it('should return catequizandos list', async () => {
      const mockCatequizandos = [
        { id: BigInt(1), nome: 'João' },
        { id: BigInt(2), nome: 'Maria' },
      ];
      (service.getCatequizandos as jest.Mock).mockResolvedValue(mockCatequizandos);

      const result = await controller.getCatequizandos('1', '1', USER_ROLES.ADMINISTRADOR);

      expect(result).toEqual(mockCatequizandos);
    });
  });
});
