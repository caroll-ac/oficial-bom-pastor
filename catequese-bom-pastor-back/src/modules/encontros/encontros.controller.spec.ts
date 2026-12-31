import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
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

      const result = await controller.listarEncontros('1', USER_ROLES.COORDENADOR, undefined, '20', '0');

      expect(result).toEqual(esperado);
      expect(mockEncontrosService.listarEncontros).toHaveBeenCalledWith(
        '1',
        USER_ROLES.COORDENADOR,
        undefined,
        '20',
        '0',
        undefined,
      );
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

      const result = await controller.listarEncontros('1', USER_ROLES.CATEQUISTA, '1', '20', '0');

      expect(result).toEqual(esperado);
      expect(mockEncontrosService.listarEncontros).toHaveBeenCalledWith(
        '1',
        USER_ROLES.CATEQUISTA,
        '1',
        '20',
        '0',
        undefined,
      );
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

describe('EncontrosController – permissões por perfil (guards reais)', () => {
  let app: INestApplication;
  const service = {
    criarEncontro: jest.fn().mockResolvedValue({ id: '1' }),
    atualizarEncontro: jest.fn().mockResolvedValue({ id: '1' }),
    cancelarEncontro: jest.fn().mockResolvedValue({ id: '1' }),
    listarEncontros: jest.fn().mockResolvedValue({ total: 0, encontros: [] }),
  };
  const jwt = new JwtService();
  const token = (...perfis: string[]) =>
    `Bearer ${jwt.sign({ sub: '1', email: 'a@example.invalid', perfis, tokenUse: 'access' }, { secret: 'test-secret' })}`;
  const body = { turmaId: '1', data: '2026-12-01T10:00:00Z', tema: 'Tema', conteudoId: '1' };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [EncontrosController],
      providers: [
        { provide: EncontrosService, useValue: service },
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

  it('criar encontro: só coordenador e administrador; catequista, responsável, secretaria e anônimo não', async () => {
    const http = () => request(app.getHttpServer());
    await http().post('/encontros').send(body).expect(401);
    for (const perfil of ['CATEQUISTA', 'RESPONSAVEL', 'SECRETARIA']) {
      await http().post('/encontros').set('Authorization', token(perfil)).send(body).expect(403);
    }
    expect(service.criarEncontro).not.toHaveBeenCalled();
    for (const perfil of ['COORDENADOR', 'ADMINISTRADOR']) {
      await http().post('/encontros').set('Authorization', token(perfil)).send(body).expect(201);
      expect(service.criarEncontro).toHaveBeenLastCalledWith('1', perfil, body);
    }
  });

  it('editar: catequista, coordenador e administrador; cancelar continua só da coordenação e da administração', async () => {
    const http = () => request(app.getHttpServer());
    for (const perfil of ['RESPONSAVEL', 'SECRETARIA']) {
      await http().patch('/encontros/1').set('Authorization', token(perfil)).send({ tema: 'X' }).expect(403);
    }
    await http().patch('/encontros/1').set('Authorization', token('CATEQUISTA')).send({ tema: 'X' }).expect(200);
    await http().delete('/encontros/1').set('Authorization', token('CATEQUISTA')).send({ motivo: 'X' }).expect(403);
    await http().patch('/encontros/1').set('Authorization', token('COORDENADOR')).send({ tema: 'X' }).expect(200);
    await http().delete('/encontros/1').set('Authorization', token('ADMINISTRADOR')).send({ motivo: 'X' }).expect(200);
  });
});
