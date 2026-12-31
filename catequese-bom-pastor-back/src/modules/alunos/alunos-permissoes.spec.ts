import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { CatequizandosController } from './alunos.controller';
import { CatequizandosService } from './alunos.service';

// Permissões de catequizandos via HTTP, com autenticação e guarda de perfis reais.
describe('Permissões da área de catequizandos', () => {
  let app: INestApplication;
  const service = {
    findAll: jest.fn().mockResolvedValue({ total: 0, catequizandos: [] }),
    findOne: jest.fn().mockResolvedValue({ id: '1' }),
    updateTurma: jest.fn().mockResolvedValue({ id: '1' }),
    remove: jest.fn().mockResolvedValue({ id: '1' }),
    desvincularTurma: jest.fn().mockResolvedValue({ id: '1' }),
  };
  const jwt = new JwtService();
  const token = (perfil: string) =>
    `Bearer ${jwt.sign({ sub: '9', email: 'teste@example.invalid', perfis: [perfil], tokenUse: 'access' }, { secret: 'test-secret' })}`;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CatequizandosController],
      providers: [
        { provide: CatequizandosService, useValue: service },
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
  beforeEach(() => Object.values(service).forEach((fn) => fn.mockClear()));

  it('sem autenticação recebe 401 na listagem e no detalhe', async () => {
    await request(app.getHttpServer()).get('/catequizandos').expect(401);
    await request(app.getHttpServer()).get('/catequizandos/1').expect(401);
  });

  it('Administrador, Coordenador e Secretaria consultam a lista com filtros repassados ao serviço', async () => {
    for (const perfil of ['ADMINISTRADOR', 'COORDENADOR', 'SECRETARIA']) {
      await request(app.getHttpServer())
        .get('/catequizandos?busca=ana&etapaId=2&situacao=APROVADA&limit=10&offset=20')
        .set('Authorization', token(perfil))
        .expect(200);
      expect(service.findAll).toHaveBeenLastCalledWith(
        undefined,
        undefined,
        '9',
        perfil,
        10,
        20,
        false,
        { busca: 'ana', etapaId: '2', situacao: 'APROVADA', situacaoCatequizando: undefined },
        [perfil],
      );
    }
  });

  it('Secretaria e Responsável não alteram turma (403)', async () => {
    for (const perfil of ['SECRETARIA', 'RESPONSAVEL', 'CATEQUISTA']) {
      await request(app.getHttpServer())
        .put('/catequizandos/1/turma')
        .set('Authorization', token(perfil))
        .send({ turmaId: '2' })
        .expect(403);
    }
    expect(service.updateTurma).not.toHaveBeenCalled();
  });

  it('Administrador e Coordenador alteram turma', async () => {
    for (const perfil of ['ADMINISTRADOR', 'COORDENADOR']) {
      await request(app.getHttpServer())
        .put('/catequizandos/1/turma')
        .set('Authorization', token(perfil))
        .send({ turmaId: '2' })
        .expect(200);
    }
    expect(service.updateTurma).toHaveBeenCalledTimes(2);
  });

  it('desvincular da turma: 401 sem login; 403 para Secretaria, Catequista e Responsável; Administrador e Coordenador conseguem', async () => {
    const url = '/catequizandos/1/desvincular-turma';
    const corpo = { justificativa: 'Mudou de cidade' };
    await request(app.getHttpServer()).post(url).send(corpo).expect(401);
    for (const perfil of ['SECRETARIA', 'CATEQUISTA', 'RESPONSAVEL']) {
      await request(app.getHttpServer()).post(url).set('Authorization', token(perfil)).send(corpo).expect(403);
    }
    expect(service.desvincularTurma).not.toHaveBeenCalled();
    for (const perfil of ['ADMINISTRADOR', 'COORDENADOR']) {
      await request(app.getHttpServer()).post(url).set('Authorization', token(perfil)).send(corpo).expect(201);
      expect(service.desvincularTurma).toHaveBeenLastCalledWith('1', corpo, '9', perfil);
    }
  });

  it('desvincular: justificativa ausente, vazia ou campos extras retornam 400', async () => {
    const url = '/catequizandos/1/desvincular-turma';
    const auth = token('COORDENADOR');
    for (const corpo of [
      {},
      { justificativa: '' },
      { justificativa: 'x'.repeat(501) },
      { justificativa: 'Motivo válido', turmaId: '2' },
    ]) {
      await request(app.getHttpServer()).post(url).set('Authorization', auth).send(corpo).expect(400);
    }
    expect(service.desvincularTurma).not.toHaveBeenCalled();
  });

  it('só o Administrador exclui catequizando; Coordenador e Secretaria recebem 403', async () => {
    for (const perfil of ['COORDENADOR', 'SECRETARIA']) {
      await request(app.getHttpServer()).delete('/catequizandos/1').set('Authorization', token(perfil)).expect(403);
    }
    expect(service.remove).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .delete('/catequizandos/1')
      .set('Authorization', token('ADMINISTRADOR'))
      .expect(200);
    expect(service.remove).toHaveBeenCalledTimes(1);
  });
});
