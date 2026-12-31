import {
  BadRequestException,
  ForbiddenException,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { USER_ROLES } from '../../common/constants/user-roles';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { AgendaResponsavelController, ComunicacaoV1Controller } from './area-responsavel.controller';
import { AreaResponsavelService } from './area-responsavel.service';

describe('Área do responsável', () => {
  const prisma = {
    evento: { findMany: jest.fn() },
    usuario: { findMany: jest.fn(), findFirst: jest.fn() },
    mensagem: { findMany: jest.fn(), count: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
  };
  let service: AreaResponsavelService;
  const responsavel = { id: '1', perfis: [USER_ROLES.RESPONSAVEL] };
  const catequista = { id: '2', perfis: [USER_ROLES.CATEQUISTA] };
  const admin = { id: '3', perfis: [USER_ROLES.ADMINISTRADOR] };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [AreaResponsavelService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(AreaResponsavelService);
  });
  beforeEach(() => jest.resetAllMocks());

  it('publica somente os seis próximos eventos gerais, com IDs serializados', async () => {
    const dataEvento = new Date('2030-01-01T10:00:00Z');
    prisma.evento.findMany.mockResolvedValue([
      { id: 9007199254740993n, titulo: 'Celebração', descricao: null, dataEvento },
    ]);
    expect(await service.eventosPublicos()).toEqual({
      eventos: [{ id: '9007199254740993', titulo: 'Celebração', descricao: null, dataEvento }],
    });
    expect(prisma.evento.findMany).toHaveBeenCalledWith({
      where: { turmaId: null, dataEvento: { gte: expect.any(Date) } },
      select: { id: true, titulo: true, descricao: true, dataEvento: true },
      orderBy: [{ dataEvento: 'asc' }, { id: 'asc' }],
      take: 6,
    });
  });

  it('limita eventos a gerais e turmas dos catequizandos do responsável', async () => {
    prisma.evento.findMany.mockResolvedValue([{ id: 8n, titulo: 'Encontro' }]);
    expect(await service.eventos('1')).toEqual({ eventos: [{ id: '8', titulo: 'Encontro' }] });
    expect(prisma.evento.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ turmaId: null }, { turma: { catequizandos: { some: { responsavel: { usuarioId: 1n } } } } }] },
      }),
    );
  });

  it('restringe contatos aos vínculos de turma e administradores', async () => {
    prisma.usuario.findMany.mockResolvedValue([]);
    await service.contatos(responsavel);
    expect(prisma.usuario.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          id: { not: 1n },
          ativo: true,
          OR: [
            { perfis: { some: { perfil: { nome: { in: [USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR] } } } } },
            {
              perfis: { some: { perfil: { nome: USER_ROLES.SECRETARIA } } },
              mensagensEnviadas: { some: { destinatarioId: 1n } },
            },
            {
              perfis: { some: { perfil: { nome: USER_ROLES.CATEQUISTA } } },
              catequista: {
                turmas: { some: { turma: { catequizandos: { some: { responsavel: { usuarioId: 1n } } } } } },
              },
            },
          ],
        },
      }),
    );
    await service.contatos(catequista);
    expect(prisma.usuario.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { perfis: { some: { perfil: { nome: { in: [USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR] } } } } },
            {
              perfis: { some: { perfil: { nome: USER_ROLES.RESPONSAVEL } } },
              responsavel: {
                catequizandos: { some: { turma: { catequistas: { some: { catequista: { usuarioId: 2n } } } } } },
              },
            },
          ],
        }),
      }),
    );
    await service.contatos(admin);
    expect(prisma.usuario.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [{ perfis: { some: { perfil: { nome: { in: [USER_ROLES.RESPONSAVEL, USER_ROLES.CATEQUISTA] } } } } }],
        }),
      }),
    );
  });

  it('Secretaria alcança só responsáveis com matrícula/rematrícula ou que já lhe escreveram, sem outros perfis', async () => {
    prisma.usuario.findMany.mockResolvedValue([]);
    await service.contatos({ id: '5', perfis: [USER_ROLES.SECRETARIA] } as never);
    expect(prisma.usuario.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          id: { not: 5n },
          ativo: true,
          OR: [
            {
              perfis: { some: { perfil: { nome: USER_ROLES.RESPONSAVEL } } },
              OR: [
                { responsavel: { OR: [{ matriculas: { some: {} } }, { renovacoes: { some: {} } }] } },
                { mensagensEnviadas: { some: { destinatarioId: 5n } } },
              ],
            },
          ],
        },
      }),
    );
  });

  it('Secretaria só envia a destinatário que passa pelo filtro de contatos', async () => {
    prisma.usuario.findFirst.mockResolvedValue(null);
    await expect(
      service.enviar({ id: '5', perfis: [USER_ROLES.SECRETARIA] } as never, '9', 'Olá'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.mensagem.create).not.toHaveBeenCalled();
    prisma.usuario.findFirst.mockResolvedValue({ id: 9n });
    prisma.mensagem.create.mockResolvedValue({ id: 3n });
    await expect(service.enviar({ id: '5', perfis: [USER_ROLES.SECRETARIA] } as never, '9', 'Olá')).resolves.toEqual({
      id: '3',
    });
    expect(prisma.mensagem.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { remetenteId: 5n, destinatarioId: 9n, texto: 'Olá', lida: false } }),
    );
  });

  it('Coordenador alcança responsáveis e catequistas', async () => {
    prisma.usuario.findMany.mockResolvedValue([]);
    await service.contatos({ id: '4', perfis: [USER_ROLES.COORDENADOR] } as never);
    expect(prisma.usuario.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [{ perfis: { some: { perfil: { nome: { in: [USER_ROLES.RESPONSAVEL, USER_ROLES.CATEQUISTA] } } } } }],
        }),
      }),
    );
  });

  it('Responsável e Catequista podem escrever ao Coordenador, sempre com o remetente autenticado', async () => {
    prisma.usuario.findFirst.mockResolvedValue({ id: 4n });
    prisma.mensagem.create.mockResolvedValue({ id: 8n });
    for (const [remetente, id] of [
      [responsavel, 1n],
      [catequista, 2n],
    ] as const) {
      await expect(service.enviar(remetente, '4', 'Resposta')).resolves.toEqual({ id: '8' });
      expect(prisma.usuario.findFirst).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: [
              expect.objectContaining({
                OR: expect.arrayContaining([
                  {
                    perfis: { some: { perfil: { nome: { in: [USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR] } } } },
                  },
                ]),
              }),
              { id: 4n },
            ],
          }),
        }),
      );
      expect(prisma.mensagem.create).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: { remetenteId: id, destinatarioId: 4n, texto: 'Resposta', lida: false } }),
      );
    }
  });

  it('verifica autorização antes de enviar e não envia para outro destinatário', async () => {
    prisma.usuario.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 2n });
    await expect(service.enviar(responsavel, '9', 'Olá')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.mensagem.create).not.toHaveBeenCalled();
    prisma.mensagem.create.mockResolvedValue({ id: 7n });
    await expect(service.enviar(responsavel, '2', 'Olá')).resolves.toEqual({ id: '7' });
    expect(prisma.usuario.findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ AND: [expect.objectContaining({ ativo: true }), { id: 2n }] }),
      }),
    );
    expect(prisma.mensagem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { remetenteId: 1n, destinatarioId: 2n, texto: 'Olá', lida: false },
      }),
    );
  });

  it('lista apenas mensagens próprias e pagina sem perder precisão dos IDs', async () => {
    prisma.mensagem.findMany.mockResolvedValue([
      {
        id: 9007199254740993n,
        texto: 'Olá',
        lida: null,
        dataEnvio: null,
        remetenteId: 2n,
        destinatarioId: 1n,
        remetente: { nome: 'Ana' },
        destinatario: { nome: 'Bia' },
      },
    ]);
    prisma.mensagem.count.mockResolvedValue(51);
    expect(await service.mensagens('1', '2')).toEqual({
      page: 2,
      total: 51,
      mensagens: [
        {
          id: '9007199254740993',
          texto: 'Olá',
          lida: false,
          dataEnvio: null,
          recebida: true,
          contato: 'Ana',
        },
      ],
    });
    const where = { OR: [{ remetenteId: 1n }, { destinatarioId: 1n }] };
    expect(prisma.mensagem.findMany).toHaveBeenCalledWith(expect.objectContaining({ where, skip: 50, take: 50 }));
    expect(prisma.mensagem.count).toHaveBeenCalledWith({ where });
    await expect(service.mensagens('1', '0')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.mensagens('9223372036854775808')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('conta mensagens não lidas e restringe leitura ao destinatário', async () => {
    prisma.mensagem.count.mockResolvedValue(2);
    expect(await service.naoLidas('1')).toEqual({ total: 2 });
    expect(prisma.mensagem.count).toHaveBeenCalledWith({
      where: { destinatarioId: 1n, OR: [{ lida: false }, { lida: null }] },
    });
    prisma.mensagem.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    await expect(service.marcarLida('1', '4')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.marcarLida('1', '4')).resolves.toEqual({ lida: true });
    expect(prisma.mensagem.updateMany).toHaveBeenCalledWith({
      where: { id: 4n, destinatarioId: 1n },
      data: { lida: true },
    });
  });
});

describe('Permissões dos endpoints da área do responsável', () => {
  let app: INestApplication;
  const service = {
    eventos: jest.fn().mockResolvedValue({ eventos: [] }),
    eventosPublicos: jest.fn().mockResolvedValue({ eventos: [] }),
    contatos: jest.fn().mockResolvedValue([]),
    mensagens: jest.fn().mockResolvedValue({ mensagens: [], page: 1, total: 0 }),
    naoLidas: jest.fn().mockResolvedValue({ total: 0 }),
    enviar: jest.fn().mockResolvedValue({ id: '1' }),
    marcarLida: jest.fn().mockResolvedValue({ lida: true }),
  };
  const jwt = new JwtService();
  const token = (perfil: string) =>
    `Bearer ${jwt.sign(
      { sub: '1', email: 'teste@example.invalid', perfis: [perfil], tokenUse: 'access' },
      { secret: 'test-secret' },
    )}`;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AgendaResponsavelController, ComunicacaoV1Controller],
      providers: [
        { provide: AreaResponsavelService, useValue: service },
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

  it('protege agenda e comunicação por perfil e autenticação', async () => {
    service.eventosPublicos.mockResolvedValueOnce({ eventos: [] });
    await request(app.getHttpServer()).get('/cronograma/eventos/publicos').expect(200, { eventos: [] });
    await request(app.getHttpServer()).get('/cronograma/eventos').expect(401);
    await request(app.getHttpServer()).get('/cronograma/eventos').set('Authorization', token('CATEQUISTA')).expect(403);
    await request(app.getHttpServer())
      .get('/cronograma/eventos')
      .set('Authorization', token('RESPONSAVEL'))
      .expect(200);
    for (const role of ['RESPONSAVEL', 'CATEQUISTA', 'ADMINISTRADOR', 'COORDENADOR', 'SECRETARIA']) {
      await request(app.getHttpServer()).get('/comunicacao/recipients').set('Authorization', token(role)).expect(200);
      await request(app.getHttpServer()).get('/comunicacao/unread-count').set('Authorization', token(role)).expect(200);
    }
    await request(app.getHttpServer()).get('/comunicacao/messages').expect(401);
  });

  it('valida o texto enviado e mantém o usuário autenticado no serviço', async () => {
    await request(app.getHttpServer())
      .post('/comunicacao/send')
      .set('Authorization', token('RESPONSAVEL'))
      .send({ destinatarioId: '2', texto: '   ' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/comunicacao/send')
      .set('Authorization', token('RESPONSAVEL'))
      .send({ destinatarioId: '2', texto: '  Olá  ' })
      .expect(201);
    expect(service.enviar).toHaveBeenCalledWith(
      expect.objectContaining({ id: '1', perfis: ['RESPONSAVEL'] }),
      '2',
      'Olá',
    );
    await request(app.getHttpServer())
      .patch('/comunicacao/messages/4/read')
      .set('Authorization', token('RESPONSAVEL'))
      .expect(200);
    expect(service.marcarLida).toHaveBeenCalledWith('1', '4');
  });
});
