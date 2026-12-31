import { BadRequestException, ConflictException, INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { CurrentUserGuard } from '../../common/guards/current-user.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('Administração de usuários', () => {
  const prisma = {
    usuario: { findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    perfil: { findMany: jest.fn() },
    usuarioPerfil: { deleteMany: jest.fn(), createMany: jest.fn() },
    catequista: { upsert: jest.fn() },
    $transaction: jest.fn(),
  };
  const auth = { sendPasswordSetupInvite: jest.fn() };
  let service: UsersService;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prisma }, { provide: AuthService, useValue: auth }],
    }).compile();
    service = module.get(UsersService);
  });
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    prisma.usuario.findFirst.mockResolvedValue(null);
    prisma.perfil.findMany.mockResolvedValue([{ id: 2n }]);
  });

  it('cria catequista com primeiro acesso e informa falha de SMTP sem descartar a conta', async () => {
    prisma.usuario.create.mockResolvedValue({ id: 9n });
    prisma.usuario.findUnique.mockResolvedValue({ id: 9n, ativo: true, primeiroAcesso: true });
    auth.sendPasswordSetupInvite.mockRejectedValue(new Error('SMTP indisponível'));
    await expect(service.criar({ nome: '  Ana  ', email: 'ANA@example.com', perfis: ['CATEQUISTA'] })).resolves.toEqual(
      { id: '9', emailEnviado: false },
    );
    expect(prisma.usuario.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nome: 'Ana',
          email: 'ana@example.com',
          primeiroAcesso: true,
          catequista: { create: {} },
        }),
      }),
    );
    auth.sendPasswordSetupInvite.mockResolvedValue({ emailSent: true });
    await expect(service.convidar('9')).resolves.toEqual({ emailEnviado: true });
  });

  it('recusa e-mail existente sem alterar a conta', async () => {
    prisma.usuario.findFirst.mockResolvedValue({ id: 4n });
    await expect(
      service.criar({ nome: 'Ana', email: 'ANA@example.com', perfis: ['SECRETARIA'] }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('impede autodesativação e exclusão do último administrador', async () => {
    await expect(service.alterar('1', '1', { ativo: false, perfis: ['ADMINISTRADOR'] })).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.alterar('1', '1', { ativo: true, perfis: ['CATEQUISTA'] })).rejects.toBeInstanceOf(
      ConflictException,
    );
    prisma.usuario.findUnique.mockResolvedValue({ ativo: true, perfis: [{ perfil: { nome: 'ADMINISTRADOR' } }] });
    prisma.usuario.count.mockResolvedValue(1);
    await expect(service.alterar('1', '2', { ativo: false, perfis: ['ADMINISTRADOR'] })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('preserva perfil responsável e cria vínculo de catequista ao atribuir perfil', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ativo: true, perfis: [{ perfil: { nome: 'RESPONSAVEL' } }] });
    await expect(service.alterar('1', '2', { ativo: true, perfis: ['CATEQUISTA'] })).resolves.toEqual({
      atualizado: true,
    });
    expect(prisma.usuarioPerfil.deleteMany).toHaveBeenCalledWith({
      where: { usuarioId: 2n, perfil: { nome: { in: ['ADMINISTRADOR', 'COORDENADOR', 'SECRETARIA', 'CATEQUISTA'] } } },
    });
    expect(prisma.catequista.upsert).toHaveBeenCalledWith({
      where: { usuarioId: 2n },
      create: { usuarioId: 2n },
      update: {},
    });
  });

  it('não deixa conta sem nenhum perfil', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ativo: true, perfis: [{ perfil: { nome: 'SECRETARIA' } }] });
    await expect(service.alterar('1', '2', { ativo: true, perfis: [] })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('Autorização com perfis atuais', () => {
  let app: INestApplication;
  const prisma = { usuario: { findUnique: jest.fn() } };
  const service = {
    listar: jest.fn().mockResolvedValue([]),
    criar: jest.fn().mockResolvedValue({ id: '5', emailEnviado: true }),
  };
  const jwt = new JwtService();
  const token = `Bearer ${jwt.sign({ sub: '1', email: 'teste@example.invalid', perfis: ['ADMINISTRADOR'], tokenUse: 'access' }, { secret: 'test-secret' })}`;
  const user = (perfis: string[], ativo = true) => ({
    email: 'teste@example.invalid',
    ativo,
    primeiroAcesso: false,
    perfis: perfis.map((nome) => ({ perfil: { nome } })),
  });
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: service },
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
  });

  it('nega perfil removido e conta inativa mesmo com JWT de administrador anterior', async () => {
    await request(app.getHttpServer()).get('/administracao/usuarios').expect(401);
    prisma.usuario.findUnique.mockResolvedValue(user(['SECRETARIA']));
    await request(app.getHttpServer()).get('/administracao/usuarios').set('Authorization', token).expect(403);
    prisma.usuario.findUnique.mockResolvedValue(user(['ADMINISTRADOR'], false));
    await request(app.getHttpServer()).get('/administracao/usuarios').set('Authorization', token).expect(401);
    prisma.usuario.findUnique.mockResolvedValue(user(['ADMINISTRADOR']));
    await request(app.getHttpServer()).get('/administracao/usuarios').set('Authorization', token).expect(200);
  });

  it('não permite atribuir responsável no cadastro administrativo', async () => {
    prisma.usuario.findUnique.mockResolvedValue(user(['ADMINISTRADOR']));
    await request(app.getHttpServer())
      .post('/administracao/usuarios')
      .set('Authorization', token)
      .send({ nome: 'Ana Teste', email: 'ana@example.invalid', perfis: ['RESPONSAVEL'] })
      .expect(400);
    expect(service.criar).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/administracao/usuarios')
      .set('Authorization', token)
      .send({ nome: 'Ana Teste', email: 'ana@example.invalid', perfis: ['CATEQUISTA'] })
      .expect(201);
  });
});
