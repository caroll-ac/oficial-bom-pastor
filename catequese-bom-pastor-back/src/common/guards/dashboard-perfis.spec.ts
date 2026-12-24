import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserGuard } from './current-user.guard';
import { RolesGuard } from './roles.guard';
import { JwtAuthGuard } from '../../modules/auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../../modules/auth/strategies/jwt.strategy';
import { FrequenciaController } from '../../modules/frequencia/frequencia.controller';
import { FrequenciaService } from '../../modules/frequencia/frequencia.service';
import { ConfiguracaoFrequenciaController } from '../../modules/frequencia/configuracao-frequencia.controller';
import { ConfiguracaoFrequenciaService } from '../../modules/frequencia/configuracao-frequencia.service';
import { RenovacoesController } from '../../modules/renovacoes/renovacoes.controller';
import { RenovacoesService } from '../../modules/renovacoes/renovacoes.service';

// Regressão do Dashboard: rotas consumidas pelos indicadores, com os guards reais.
describe('Dashboard: acompanhamento, configuração de frequência e rematrículas (guards reais)', () => {
  let app: INestApplication;
  const originalSecret = process.env.JWT_SECRET;
  const usuarios = new Map<string, string[]>();
  const jwt = new JwtService();

  const frequencia = { acompanhamento: jest.fn().mockResolvedValue({ turmas: [], alunosAbaixoDoLimite: [] }) };
  const configuracao = { obter: jest.fn().mockResolvedValue({ limitePercentual: 75, minimoRegistros: 3 }) };
  const renovacoes = { list: jest.fn().mockResolvedValue([]) };
  const prisma = {
    usuario: {
      findUnique: jest.fn(async ({ where }: { where: { id: bigint } }) => {
        const perfis = usuarios.get(where.id.toString());
        return perfis
          ? {
              email: 'u@example.invalid',
              ativo: true,
              primeiroAcesso: false,
              perfis: perfis.map((nome) => ({ perfil: { nome } })),
            }
          : null;
      }),
    },
  };
  const como = (id: string, perfis: string[]) => {
    usuarios.set(id, perfis);
    return `Bearer ${jwt.sign({ sub: id, email: 'u@example.invalid', perfis, tokenUse: 'access' }, { secret: 'test-secret' })}`;
  };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret';
    const module = await Test.createTestingModule({
      controllers: [FrequenciaController, ConfiguracaoFrequenciaController, RenovacoesController],
      providers: [
        { provide: FrequenciaService, useValue: frequencia },
        { provide: ConfiguracaoFrequenciaService, useValue: configuracao },
        { provide: RenovacoesService, useValue: renovacoes },
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: () => 'test-secret' } },
        JwtStrategy,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: CurrentUserGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });
  beforeEach(() => {
    usuarios.clear();
    jest.clearAllMocks();
  });

  const rotas = ['/frequencia/acompanhamento', '/configuracoes/frequencia', '/renovacoes'];

  it.each([
    ['Administrador', ['ADMINISTRADOR']],
    ['Coordenador', ['COORDENADOR']],
    ['Administrador + Coordenador', ['ADMINISTRADOR', 'COORDENADOR']],
    ['Coordenador + Catequista', ['COORDENADOR', 'CATEQUISTA']],
  ])('%s carrega os três indicadores (200)', async (_nome, perfis) => {
    for (const rota of rotas) {
      await http().get(rota).set('Authorization', como('1', perfis)).expect(200);
    }
  });

  it('acompanhamento recebe o papel da coordenação, nunca o de catequista', async () => {
    await http().get('/frequencia/acompanhamento').set('Authorization', como('1', ['COORDENADOR', 'CATEQUISTA'])).expect(200);
    expect(frequencia.acompanhamento).toHaveBeenCalledWith('COORDENADOR');
    await http().get('/frequencia/acompanhamento').set('Authorization', como('2', ['ADMINISTRADOR', 'COORDENADOR'])).expect(200);
    expect(frequencia.acompanhamento).toHaveBeenLastCalledWith('ADMINISTRADOR');
  });

  it('secretaria lê rematrículas, mas não acompanhamento nem configuração', async () => {
    await http().get('/renovacoes').set('Authorization', como('3', ['SECRETARIA'])).expect(200);
    await http().get('/frequencia/acompanhamento').set('Authorization', como('3', ['SECRETARIA'])).expect(403);
    await http().get('/configuracoes/frequencia').set('Authorization', como('3', ['SECRETARIA'])).expect(403);
  });

  it('catequista + responsável recebe 403 nas três rotas; sem login, 401', async () => {
    for (const rota of rotas) {
      await http().get(rota).set('Authorization', como('4', ['CATEQUISTA', 'RESPONSAVEL'])).expect(403);
      await http().get(rota).expect(401);
    }
  });

  it('falha interna do serviço continua sendo 500 (não é mascarada)', async () => {
    frequencia.acompanhamento.mockRejectedValueOnce(new Error('relation "frequencia_configuracao" does not exist'));
    await http().get('/frequencia/acompanhamento').set('Authorization', como('1', ['ADMINISTRADOR'])).expect(500);
  });
});
