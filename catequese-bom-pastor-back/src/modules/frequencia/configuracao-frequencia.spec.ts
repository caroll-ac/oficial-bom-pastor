import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { ConfiguracaoFrequenciaController } from './configuracao-frequencia.controller';
import { ConfiguracaoFrequenciaService } from './configuracao-frequencia.service';

// HTTP com autenticação e guarda de perfis reais; o Prisma é simulado (a persistência real depende da migration).
describe('Configuração de frequência', () => {
  let app: INestApplication;
  const prisma = { frequenciaConfiguracao: { findUnique: jest.fn(), upsert: jest.fn() } };
  const jwt = new JwtService();
  const token = (perfil: string) =>
    `Bearer ${jwt.sign({ sub: '9', email: 'teste@example.invalid', perfis: [perfil], tokenUse: 'access' }, { secret: 'test-secret' })}`;
  const url = '/configuracoes/frequencia';
  const gravada = { limitePercentual: 80, minimoRegistros: 4, atualizadoEm: new Date('2026-12-23T17:00:00Z'), atualizador: { nome: 'Admin' } };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ConfiguracaoFrequenciaController],
      providers: [
        ConfiguracaoFrequenciaService,
        { provide: PrismaService, useValue: prisma },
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
  beforeEach(() => {
    prisma.frequenciaConfiguracao.findUnique.mockReset().mockResolvedValue(null);
    prisma.frequenciaConfiguracao.upsert.mockReset().mockResolvedValue(gravada);
  });

  it('sem autenticação: 401 na consulta e na alteração', async () => {
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).put(url).send({ limitePercentual: 80, minimoRegistros: 4 }).expect(401);
  });

  it('Administrador e Coordenador consultam; sem linha no banco aparecem os padrões 75% e 3', async () => {
    for (const perfil of ['ADMINISTRADOR', 'COORDENADOR']) {
      const r = await request(app.getHttpServer()).get(url).set('Authorization', token(perfil)).expect(200);
      expect(r.body).toMatchObject({ limitePercentual: 75, minimoRegistros: 3, apenasEncontrosRealizados: true, personalizada: false });
    }
  });

  it('Catequista, Secretaria e Responsável não consultam nem alteram (403)', async () => {
    for (const perfil of ['CATEQUISTA', 'SECRETARIA', 'RESPONSAVEL']) {
      await request(app.getHttpServer()).get(url).set('Authorization', token(perfil)).expect(403);
      await request(app.getHttpServer()).put(url).set('Authorization', token(perfil)).send({ limitePercentual: 80, minimoRegistros: 4 }).expect(403);
    }
    expect(prisma.frequenciaConfiguracao.upsert).not.toHaveBeenCalled();
  });

  it('Coordenador consulta, mas não altera (403)', async () => {
    await request(app.getHttpServer()).put(url).set('Authorization', token('COORDENADOR')).send({ limitePercentual: 80, minimoRegistros: 4 }).expect(403);
    expect(prisma.frequenciaConfiguracao.upsert).not.toHaveBeenCalled();
  });

  it('Administrador altera: grava na linha 1 com o usuário e devolve os valores novos', async () => {
    const r = await request(app.getHttpServer())
      .put(url)
      .set('Authorization', token('ADMINISTRADOR'))
      .send({ limitePercentual: 80, minimoRegistros: 4 })
      .expect(200);
    expect(r.body).toMatchObject({ limitePercentual: 80, minimoRegistros: 4, personalizada: true, atualizadoPorNome: 'Admin' });
    expect(prisma.frequenciaConfiguracao.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1 },
        create: { id: 1, limitePercentual: 80, minimoRegistros: 4, atualizadoPor: 9n },
        update: { limitePercentual: 80, minimoRegistros: 4, atualizadoPor: 9n },
      }),
    );
  });

  it('aceita os limites 1 e 100', async () => {
    for (const limitePercentual of [1, 100]) {
      await request(app.getHttpServer()).put(url).set('Authorization', token('ADMINISTRADOR')).send({ limitePercentual, minimoRegistros: 1 }).expect(200);
    }
  });

  it('valores inválidos retornam 400 e nada é gravado', async () => {
    const invalidos = [
      { limitePercentual: 0, minimoRegistros: 3 },
      { limitePercentual: 101, minimoRegistros: 3 },
      { limitePercentual: 75.5, minimoRegistros: 3 },
      { limitePercentual: '75', minimoRegistros: 3 },
      { limitePercentual: 75, minimoRegistros: 0 },
      { limitePercentual: 75, minimoRegistros: -2 },
      { limitePercentual: 75, minimoRegistros: 2.5 },
      { limitePercentual: 75, minimoRegistros: 1001 },
      { limitePercentual: 75 },
      { minimoRegistros: 3 },
      { limitePercentual: 75, minimoRegistros: 3, apenasEncontrosRealizados: false }, // regra fixa: campo não existe
    ];
    for (const corpo of invalidos) {
      await request(app.getHttpServer()).put(url).set('Authorization', token('ADMINISTRADOR')).send(corpo).expect(400);
    }
    expect(prisma.frequenciaConfiguracao.upsert).not.toHaveBeenCalled();
  });
});
