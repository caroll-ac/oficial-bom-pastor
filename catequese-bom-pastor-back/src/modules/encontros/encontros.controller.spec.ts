import { Test, TestingModule } from '@nestjs/testing';
import { EncontrosController } from './encontros.controller';
import { EncontrosService } from './encontros.service';
import { USER_ROLES } from '../../common/constants/user-roles';

describe('EncontrosController', () => {
  let controller: EncontrosController;
  let service: EncontrosService;

  const mockEncontrosService = {
    listarEncontros: jest.fn(),
    obterEncontro: jest.fn(),
    criarEncontro: jest.fn(),
    atualizarEncontro: jest.fn(),
    cancelarEncontro: jest.fn(),
    obterEstatisticas: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [EncontrosController],
      providers: [
        {
          provide: EncontrosService,
          useValue: mockEncontrosService,
        },
      ],
    }).compile();

    controller = module.get<EncontrosController>(EncontrosController);
    service = module.get<EncontrosService>(EncontrosService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('listarEncontros', () => {
    it('deve listar encontros para coordenador', async () => {
      const esperado = {
        total: 1,
        encontros: [
          {
            id: '1',
            turmaId: '1',
            conteudoId: '1',
            data: new Date(),
            tema: 'Tema 1',
            totalParticipantes: 25,
          },
        ],
      };

      mockEncontrosService.listarEncontros.mockResolvedValue(esperado);

      const result = await controller.listarEncontros('1', USER_ROLES.COORDENADOR, undefined, 20, 0);

      expect(result).toEqual(esperado);
      expect(mockEncontrosService.listarEncontros).toHaveBeenCalledWith('1', USER_ROLES.COORDENADOR, undefined, 20, 0);
    });

    it('deve listar encontros com filtro de turma', async () => {
      const esperado = {
        total: 1,
        encontros: [
          {
            id: '1',
            turmaId: '1',
            conteudoId: '1',
            data: new Date(),
            tema: 'Tema 1',
            totalParticipantes: 25,
          },
        ],
      };

      mockEncontrosService.listarEncontros.mockResolvedValue(esperado);

      const result = await controller.listarEncontros('1', USER_ROLES.CATEQUISTA, '1', 20, 0);

      expect(result).toEqual(esperado);
      expect(mockEncontrosService.listarEncontros).toHaveBeenCalledWith('1', USER_ROLES.CATEQUISTA, '1', 20, 0);
    });
  });

  describe('obterEstatisticas', () => {
    it('deve retornar estatísticas', async () => {
      const esperado = {
        totalEncontros: 50,
        encontrosMes: 8,
        participacaoMedia: 85,
      };

      mockEncontrosService.obterEstatisticas.mockResolvedValue(esperado);

      const result = await controller.obterEstatisticas('1', USER_ROLES.CATEQUISTA);

      expect(result).toEqual(esperado);
      expect(mockEncontrosService.obterEstatisticas).toHaveBeenCalledWith(USER_ROLES.CATEQUISTA, '1');
    });
  });

  describe('obterEncontro', () => {
    it('deve obter um encontro', async () => {
      const esperado = {
        id: '1',
        turmaId: '1',
        conteudoId: '1',
        data: new Date(),
        tema: 'Tema 1',
        totalParticipantes: 25,
      };

      mockEncontrosService.obterEncontro.mockResolvedValue(esperado);

      const result = await controller.obterEncontro('1', USER_ROLES.COORDENADOR, '1');

      expect(result).toEqual(esperado);
      expect(mockEncontrosService.obterEncontro).toHaveBeenCalledWith('1', '1', USER_ROLES.COORDENADOR);
    });
  });

  describe('criarEncontro', () => {
    it('deve criar encontro', async () => {
      const dto = {
        turmaId: '1',
        data: '2024-02-15T14:30:00Z',
        tema: 'Novo Tema',
        conteudoId: '1',
      };
      const esperado = {
        id: '1',
        turmaId: '1',
        conteudoId: '1',
        data: new Date(dto.data),
        tema: 'Novo Tema',
        totalParticipantes: 25,
      };

      mockEncontrosService.criarEncontro.mockResolvedValue(esperado);

      const result = await controller.criarEncontro('1', USER_ROLES.COORDENADOR, dto);

      expect(result).toEqual(esperado);
      expect(mockEncontrosService.criarEncontro).toHaveBeenCalledWith('1', USER_ROLES.COORDENADOR, dto);
    });
  });

  describe('atualizarEncontro', () => {
    it('deve atualizar encontro', async () => {
      const dto = { tema: 'Tema Atualizado' };
      const esperado = {
        id: '1',
        turmaId: '1',
        conteudoId: '1',
        data: new Date(),
        tema: 'Tema Atualizado',
        totalParticipantes: 25,
      };

      mockEncontrosService.atualizarEncontro.mockResolvedValue(esperado);

      const result = await controller.atualizarEncontro('1', USER_ROLES.ADMINISTRADOR, '1', dto);

      expect(result).toEqual(esperado);
      expect(mockEncontrosService.atualizarEncontro).toHaveBeenCalledWith('1', '1', USER_ROLES.ADMINISTRADOR, dto);
    });
  });

  describe('cancelarEncontro', () => {
    it('deve cancelar encontro', async () => {
      const dto = { motivo: 'Falta de sala' };
      const esperado = { id: '1', status: 'CANCELADO', motivo: 'Falta de sala' };

      mockEncontrosService.cancelarEncontro.mockResolvedValue(esperado);

      const result = await controller.cancelarEncontro('1', USER_ROLES.COORDENADOR, '1', dto);

      expect(result).toEqual(esperado);
      expect(mockEncontrosService.cancelarEncontro).toHaveBeenCalledWith('1', '1', USER_ROLES.COORDENADOR, dto);
    });
  });
});
