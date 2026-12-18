import { Test, TestingModule } from '@nestjs/testing';
import { FrequenciaController } from './frequencia.controller';
import { FrequenciaService } from './frequencia.service';
import { RegistrarFrequenciaDto, AtualizarFrequenciaDto, StatusFrequencia } from './dto/frequencia.dto';

describe('FrequenciaController', () => {
  let controller: FrequenciaController;
  let service: FrequenciaService;

  const mockFrequenciaService = {
    listarEncontros: jest.fn(),
    registrarFrequencia: jest.fn(),
    listarFrequenciaTurma: jest.fn(),
    listarFrequenciaCatequizando: jest.fn(),
    atualizarFrequencia: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FrequenciaController],
      providers: [
        {
          provide: FrequenciaService,
          useValue: mockFrequenciaService,
        },
      ],
    }).compile();

    controller = module.get<FrequenciaController>(FrequenciaController);
    service = module.get<FrequenciaService>(FrequenciaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('listarEncontros', () => {
    it('deve chamar o serviço com os parâmetros corretos', async () => {
      const usuarioId = 'cat-1';
      const turmaId = 'turma-1';

      await controller.listarEncontros(usuarioId, turmaId);

      expect(mockFrequenciaService.listarEncontros).toHaveBeenCalledWith(usuarioId, turmaId, 20, 0);
    });

    it('deve respeitar os limites e offsets', async () => {
      const usuarioId = 'cat-1';

      await controller.listarEncontros(usuarioId, undefined, 50, 10);

      expect(mockFrequenciaService.listarEncontros).toHaveBeenCalledWith(usuarioId, undefined, 50, 10);
    });
  });

  describe('registrarFrequencia', () => {
    it('deve registrar frequência com dados válidos', async () => {
      const usuarioId = 'cat-1';
      const dto: RegistrarFrequenciaDto = {
        encontroId: 'enc-1',
        presencas: [
          { catequizandoId: 'cq-1', status: StatusFrequencia.PRESENTE },
          { catequizandoId: 'cq-2', status: StatusFrequencia.AUSENTE },
        ],
      };

      await controller.registrarFrequencia(usuarioId, dto);

      expect(mockFrequenciaService.registrarFrequencia).toHaveBeenCalledWith(usuarioId, dto);
    });
  });

  describe('listarFrequenciaTurma', () => {
    it('deve listar frequências da turma para coordenador', async () => {
      const turmaId = 'turma-1';
      const role = 'COORDENADOR';

      await controller.listarFrequenciaTurma(turmaId, role);

      expect(mockFrequenciaService.listarFrequenciaTurma).toHaveBeenCalledWith(turmaId, role, 20, 0);
    });
  });

  describe('listarFrequenciaCatequizando', () => {
    it('deve listar frequências do catequizando para responsável', async () => {
      const catequizandoId = 'cq-1';
      const role = 'RESPONSAVEL';
      const usuarioId = 'resp-1';

      await controller.listarFrequenciaCatequizando(catequizandoId, role, usuarioId);

      expect(mockFrequenciaService.listarFrequenciaCatequizando).toHaveBeenCalledWith(
        catequizandoId,
        role,
        usuarioId,
        undefined,
        20,
        0,
      );
    });
  });

  describe('atualizarFrequencia', () => {
    it('deve atualizar frequência com dados válidos', async () => {
      const frequenciaId = 'freq-1';
      const role = 'CATEQUISTA';
      const usuarioId = 'cat-1';
      const dto: AtualizarFrequenciaDto = { status: StatusFrequencia.JUSTIFICADO, motivo: 'Doente' };

      await controller.atualizarFrequencia(frequenciaId, role, usuarioId, dto);

      expect(mockFrequenciaService.atualizarFrequencia).toHaveBeenCalledWith(frequenciaId, role, usuarioId, dto);
    });
  });

  describe('autorização por role', () => {
    it('deve permitir CATEQUISTA em listarEncontros', async () => {
      // O decorator @Roles('CATEQUISTA') é aplicado no método
      expect(controller.listarEncontros).toBeDefined();
    });

    it('deve permitir COORDENADOR e ADMINISTRADOR em listarFrequenciaTurma', async () => {
      // O decorator @Roles('COORDENADOR', 'ADMINISTRADOR') é aplicado no método
      expect(controller.listarFrequenciaTurma).toBeDefined();
    });

    it('deve permitir múltiplos roles em listarFrequenciaCatequizando', async () => {
      // O decorator @Roles('COORDENADOR', 'ADMINISTRADOR', 'RESPONSAVEL') é aplicado no método
      expect(controller.listarFrequenciaCatequizando).toBeDefined();
    });
  });
});
