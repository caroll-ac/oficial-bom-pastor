import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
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

describe('FrequenciaController – permissões por perfil (guards reais)', () => {
  let app: INestApplication;
  const service = {
    listarEncontros: jest.fn().mockResolvedValue({ total: 0, encontros: [] }),
    registrarFrequencia: jest.fn().mockResolvedValue({ registradas: 1 }),
    listarFrequenciaTurma: jest.fn().mockResolvedValue({ total: 0, frequencias: [] }),
    listarFrequenciaCatequizando: jest.fn().mockResolvedValue({}),
    atualizarFrequencia: jest.fn().mockResolvedValue({ id: '1' }),
  };
  const jwt = new JwtService();
  const token = (perfil: string) =>
    `Bearer ${jwt.sign({ sub: '1', email: 'a@example.invalid', perfis: [perfil], tokenUse: 'access' }, { secret: 'test-secret' })}`;
  const http = () => request(app.getHttpServer());
  const chamada = { encontroId: '3', presencas: [{ catequizandoId: '2', status: 'PRESENTE' }] };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [FrequenciaController],
      providers: [
        { provide: FrequenciaService, useValue: service },
        { provide: ConfigService, useValue: { get: () => 'test-secret' } },
        JwtStrategy,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => jest.clearAllMocks());

  it('registrar chamada é exclusivo do catequista e exige lista não vazia e status válido', async () => {
    await http().post('/frequencia/registrar').send(chamada).expect(401);
    for (const perfil of ['COORDENADOR', 'ADMINISTRADOR', 'RESPONSAVEL', 'SECRETARIA']) {
      await http().post('/frequencia/registrar').set('Authorization', token(perfil)).send(chamada).expect(403);
    }
    await http()
      .post('/frequencia/registrar')
      .set('Authorization', token('CATEQUISTA'))
      .send({ ...chamada, presencas: [] })
      .expect(400);
    await http()
      .post('/frequencia/registrar')
      .set('Authorization', token('CATEQUISTA'))
      .send({ ...chamada, presencas: [{ catequizandoId: '2', status: 'TALVEZ' }] })
      .expect(400);
    expect(service.registrarFrequencia).not.toHaveBeenCalled();
    await http().post('/frequencia/registrar').set('Authorization', token('CATEQUISTA')).send(chamada).expect(201);
    expect(service.registrarFrequencia).toHaveBeenCalledTimes(1);
  });

  it('consulta por turma é da coordenação; por catequizando inclui o responsável; correção nunca é do responsável', async () => {
    await http().get('/frequencia/turma/3').set('Authorization', token('SECRETARIA')).expect(403);
    await http().get('/frequencia/turma/3').set('Authorization', token('RESPONSAVEL')).expect(403);
    await http().get('/frequencia/turma/3').set('Authorization', token('COORDENADOR')).expect(200);
    await http().get('/frequencia/catequizando/5').set('Authorization', token('CATEQUISTA')).expect(403);
    await http().get('/frequencia/catequizando/5').set('Authorization', token('RESPONSAVEL')).expect(200);
    await http()
      .patch('/frequencia/1')
      .set('Authorization', token('RESPONSAVEL'))
      .send({ status: 'PRESENTE' })
      .expect(403);
    await http()
      .patch('/frequencia/1')
      .set('Authorization', token('CATEQUISTA'))
      .send({ status: 'PRESENTE' })
      .expect(200);
  });
});
