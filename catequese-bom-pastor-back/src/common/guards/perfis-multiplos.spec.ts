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
import { EncontrosController } from '../../modules/encontros/encontros.controller';
import { EncontrosService } from '../../modules/encontros/encontros.service';
import { CatequizandosController } from '../../modules/alunos/alunos.controller';
import { CatequizandosService } from '../../modules/alunos/alunos.service';
import { ResponsaveisController } from '../../modules/responsaveis/responsaveis.controller';
import { ResponsaveisService } from '../../modules/responsaveis/responsaveis.service';

// Guards reais (JWT + CurrentUserGuard + RolesGuard); só os serviços e o banco são simulados.
// O backend relê os perfis do banco: o que o token afirma sobre perfis não concede nada.
describe('Autorização com múltiplos perfis (guards reais)', () => {
  let app: INestApplication;
  const originalSecret = process.env.JWT_SECRET;
  const usuarios = new Map<string, string[]>();
  const jwt = new JwtService();

  const frequencia = {
    registrarFrequencia: jest.fn().mockResolvedValue({ registradas: 1 }),
    listarFrequenciaTurma: jest.fn().mockResolvedValue({ total: 0, frequencias: [] }),
    listarRegistrosTurma: jest.fn().mockResolvedValue({ total: 0, frequencias: [] }),
    estatisticasTurma: jest.fn().mockResolvedValue({}),
    listarFrequenciaCatequizando: jest.fn().mockResolvedValue({}),
    atualizarFrequencia: jest.fn().mockResolvedValue({}),
    listarEncontros: jest.fn().mockResolvedValue({}),
  };
  const encontros = {
    listarEncontros: jest.fn().mockResolvedValue({ total: 0, encontros: [] }),
    criarEncontro: jest.fn().mockResolvedValue({ id: '1' }),
    cancelarEncontro: jest.fn().mockResolvedValue({}),
    obterEstatisticas: jest.fn().mockResolvedValue({}),
  };
  const catequizandos = {
    findAll: jest.fn().mockResolvedValue({ total: 0, catequizandos: [] }),
    updateTurma: jest.fn().mockResolvedValue({}),
  };
  const responsaveis = { getFilhos: jest.fn().mockResolvedValue([]), getTurmaDoFilho: jest.fn().mockResolvedValue({}) };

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

  // Token com perfis arbitrários no payload: a autorização não pode depender deles.
  const token = (id: string, perfisNoToken: string[]) =>
    `Bearer ${jwt.sign({ sub: id, email: 'u@example.invalid', perfis: perfisNoToken, tokenUse: 'access' }, { secret: 'test-secret' })}`;
  const como = (id: string, perfisNoBanco: string[], perfisNoToken = perfisNoBanco) => {
    usuarios.set(id, perfisNoBanco);
    return token(id, perfisNoToken);
  };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret';
    const module = await Test.createTestingModule({
      controllers: [FrequenciaController, EncontrosController, CatequizandosController, ResponsaveisController],
      providers: [
        { provide: FrequenciaService, useValue: frequencia },
        { provide: EncontrosService, useValue: encontros },
        { provide: CatequizandosService, useValue: catequizandos },
        { provide: ResponsaveisService, useValue: responsaveis },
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

  const chamada = { encontroId: '3', presencas: [{ catequizandoId: '2', status: 'PRESENTE' }] };

  it('catequista + responsável registra chamada como CATEQUISTA (antes: 403 por perfil indefinido)', async () => {
    await http()
      .post('/frequencia/registrar')
      .set('Authorization', como('7', ['RESPONSAVEL', 'CATEQUISTA']))
      .send(chamada)
      .expect(201);
    expect(frequencia.registrarFrequencia).toHaveBeenCalledWith('7', expect.anything());
  });

  it('o mesmo usuário NÃO acessa rotas da coordenação (sem elevação de privilégio)', async () => {
    const auth = como('7', ['RESPONSAVEL', 'CATEQUISTA']);
    await http().get('/frequencia/turma/3').set('Authorization', auth).expect(403);
    await http().get('/frequencia/turma/3/estatisticas').set('Authorization', auth).expect(403);
    await http().get('/frequencia/turma/3/registros').set('Authorization', auth).expect(403);
    await http().put('/catequizandos/5/turma').set('Authorization', auth).send({ turmaId: '2' }).expect(403);
    await http().delete('/encontros/1').set('Authorization', auth).send({ motivo: 'x' }).expect(403);
    expect(frequencia.listarFrequenciaTurma).not.toHaveBeenCalled();
    expect(catequizandos.updateTurma).not.toHaveBeenCalled();
  });

  it('token afirmando ADMINISTRADOR, mas com perfis reais de responsável, é recusado', async () => {
    const auth = como('8', ['RESPONSAVEL'], ['ADMINISTRADOR']);
    await http().get('/frequencia/turma/3/estatisticas').set('Authorization', auth).expect(403);
    await http().put('/catequizandos/5/turma').set('Authorization', auth).send({ turmaId: '2' }).expect(403);
    expect(catequizandos.updateTurma).not.toHaveBeenCalled();
  });

  it('coordenador + responsável usa o papel COORDENADOR nas rotas da coordenação e RESPONSAVEL nas de família', async () => {
    const auth = como('9', ['RESPONSAVEL', 'COORDENADOR']);
    await http().get('/frequencia/turma/3/estatisticas').set('Authorization', auth).expect(200);
    expect(frequencia.estatisticasTurma).toHaveBeenCalledWith('3', 'COORDENADOR');

    await http().put('/catequizandos/5/turma').set('Authorization', auth).send({ turmaId: '2' }).expect(200);
    expect(catequizandos.updateTurma).toHaveBeenCalledWith('5', '2', '9', 'COORDENADOR');

    // rota exclusiva do responsável: o papel é RESPONSAVEL, e não o mais alto
    await http().get('/responsaveis/filhos/meus-filhos').set('Authorization', auth).expect(200);
    expect(responsaveis.getFilhos).toHaveBeenCalledWith('9');
  });

  it('coordenador puro não usa rotas de responsável nem registra chamada', async () => {
    const auth = como('10', ['COORDENADOR']);
    await http().get('/responsaveis/filhos/meus-filhos').set('Authorization', auth).expect(403);
    await http().get('/responsaveis/filhos/5/turma').set('Authorization', auth).expect(403);
    await http().post('/frequencia/registrar').set('Authorization', auth).send(chamada).expect(403);
  });

  it('rotas sem @Roles recebem o perfil mais privilegiado que o usuário realmente possui', async () => {
    await http()
      .get('/catequizandos')
      .set('Authorization', como('11', ['RESPONSAVEL', 'CATEQUISTA']))
      .expect(200);
    expect(catequizandos.findAll.mock.calls[0][3]).toBe('CATEQUISTA');

    catequizandos.findAll.mockClear();
    await http()
      .get('/catequizandos')
      .set('Authorization', como('12', ['RESPONSAVEL']))
      .expect(200);
    expect(catequizandos.findAll.mock.calls[0][3]).toBe('RESPONSAVEL');
  });

  it('usuário de perfil único mantém o comportamento anterior em cada perfil', async () => {
    await http()
      .post('/frequencia/registrar')
      .set('Authorization', como('20', ['CATEQUISTA']))
      .send(chamada)
      .expect(201);
    await http()
      .get('/frequencia/turma/3')
      .set('Authorization', como('21', ['ADMINISTRADOR']))
      .expect(200);
    await http()
      .get('/frequencia/catequizando/5')
      .set('Authorization', como('22', ['RESPONSAVEL']))
      .expect(200);
    expect(frequencia.listarFrequenciaCatequizando.mock.calls[0].slice(1, 3)).toEqual(['RESPONSAVEL', '22']);
    await http()
      .get('/frequencia/catequizando/5')
      .set('Authorization', como('23', ['CATEQUISTA']))
      .expect(403);
    await http()
      .get('/encontros')
      .set('Authorization', como('24', ['SECRETARIA']))
      .expect(403);
  });

  it('usuário inexistente ou sem perfis no banco é recusado', async () => {
    await http()
      .get('/encontros')
      .set('Authorization', token('99', ['COORDENADOR']))
      .expect(401);
    await http()
      .get('/encontros')
      .set('Authorization', como('98', [], ['COORDENADOR']))
      .expect(401);
    await http().get('/encontros').expect(401);
  });
});
