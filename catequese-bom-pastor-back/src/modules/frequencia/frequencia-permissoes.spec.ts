import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { FrequenciaController } from './frequencia.controller';
import { FrequenciaService } from './frequencia.service';

// Correção de frequência via HTTP, com autenticação e guarda de perfis reais.
describe('Permissões da correção de frequência', () => {
  let app: INestApplication;
  const service = { atualizarFrequencia: jest.fn().mockResolvedValue({ id: '1', status: 'PRESENTE' }) };
  const jwt = new JwtService();
  const token = (perfil: string, sub = '9') =>
    `Bearer ${jwt.sign({ sub, email: 'teste@example.invalid', perfis: [perfil], tokenUse: 'access' }, { secret: 'test-secret' })}`;
  const url = '/frequencia/1';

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
  beforeEach(() => service.atualizarFrequencia.mockClear());

  it('sem autenticação recebe 401', async () => {
    await request(app.getHttpServer()).patch(url).send({ status: 'PRESENTE' }).expect(401);
    expect(service.atualizarFrequencia).not.toHaveBeenCalled();
  });

  it('Responsável e Secretaria recebem 403 e nada é alterado', async () => {
    for (const perfil of ['RESPONSAVEL', 'SECRETARIA']) {
      await request(app.getHttpServer()).patch(url).set('Authorization', token(perfil)).send({ status: 'PRESENTE' }).expect(403);
    }
    expect(service.atualizarFrequencia).not.toHaveBeenCalled();
  });

  it('Coordenador, Administrador e Catequista corrigem, com o usuário autenticado repassado ao serviço', async () => {
    for (const perfil of ['COORDENADOR', 'ADMINISTRADOR', 'CATEQUISTA']) {
      await request(app.getHttpServer())
        .patch(url)
        .set('Authorization', token(perfil))
        .send({ status: 'JUSTIFICADO', motivo: 'Doença' })
        .expect(200);
      expect(service.atualizarFrequencia).toHaveBeenLastCalledWith('1', perfil, '9', { status: 'JUSTIFICADO', motivo: 'Doença' });
    }
  });

  it('acompanhamento de frequência: 401 sem login, 403 para Catequista, Secretaria e Responsável; 200 para Coordenador e Administrador', async () => {
    const acompanhamento = jest.fn().mockResolvedValue({});
    (service as Record<string, jest.Mock>).acompanhamento = acompanhamento;
    await request(app.getHttpServer()).get('/frequencia/acompanhamento').expect(401);
    for (const perfil of ['CATEQUISTA', 'SECRETARIA', 'RESPONSAVEL']) {
      await request(app.getHttpServer()).get('/frequencia/acompanhamento').set('Authorization', token(perfil)).expect(403);
    }
    expect(acompanhamento).not.toHaveBeenCalled();
    for (const perfil of ['COORDENADOR', 'ADMINISTRADOR']) {
      await request(app.getHttpServer()).get('/frequencia/acompanhamento').set('Authorization', token(perfil)).expect(200);
      expect(acompanhamento).toHaveBeenLastCalledWith(perfil);
    }
  });

  it('rejeita status inválido e campos extras', async () => {
    await request(app.getHttpServer()).patch(url).set('Authorization', token('COORDENADOR')).send({ status: 'TALVEZ' }).expect(400);
    await request(app.getHttpServer()).patch(url).set('Authorization', token('COORDENADOR')).send({ status: 'PRESENTE', extra: 1 }).expect(400);
    expect(service.atualizarFrequencia).not.toHaveBeenCalled();
  });
});
