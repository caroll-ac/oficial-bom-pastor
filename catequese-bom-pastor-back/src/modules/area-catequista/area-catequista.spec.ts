import {
  BadRequestException,
  ConflictException,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import {
  AdministracaoConteudoController,
  AdministracaoTurmaController,
  AreaCatequistaController,
} from './area-catequista.controller';
import { EncontrosService } from '../encontros/encontros.service';
import { FrequenciaService } from '../frequencia/frequencia.service';
import { AreaCatequistaService } from './area-catequista.service';

describe('Área do catequista', () => {
  const prisma = {
    turma: { findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
    turmaCatequista: { upsert: jest.fn() },
    etapaCatequetica: { findFirst: jest.fn() },
    catequizando: { count: jest.fn(), updateMany: jest.fn() },
    catequista: { findMany: jest.fn(), findFirst: jest.fn() },
    evento: { findMany: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
    encontroCatequetico: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
    frequencia: { upsert: jest.fn(), count: jest.fn() },
    disponibilizacaoConteudo: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
    conteudoCatequetico: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
    materialApoio: { findFirst: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
  };
  const storage = { getPrivateFileUrl: jest.fn(), uploadPrivateBufferDocument: jest.fn(), deleteObject: jest.fn() };
  let service: AreaCatequistaService;
  const vinculo = { catequistas: { some: { catequista: { usuarioId: 1n } } } };
  const event = { turmaId: '4', titulo: 'Encontro', dataEvento: '2026-12-01T10:00:00Z', obrigatorio: true };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AreaCatequistaService,
        // Serviços centrais reais: a rota da área do catequista deve delegar a eles, sem regra própria.
        EncontrosService,
        FrequenciaService,
        { provide: PrismaService, useValue: prisma },
        { provide: S3StorageService, useValue: storage },
      ],
    }).compile();
    service = module.get(AreaCatequistaService);
  });
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
  });

  it('filtra turmas, eventos e encontros pelo vínculo atual', async () => {
    prisma.turma.findMany.mockResolvedValue([]);
    prisma.evento.findMany.mockResolvedValue([]);
    prisma.encontroCatequetico.findMany.mockResolvedValue([]);
    await service.turmas('1');
    await service.eventos('1');
    await service.encontros('1');
    expect(prisma.turma.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: vinculo }));
    expect(prisma.evento.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { OR: [{ turmaId: null }, { turma: vinculo }] } }),
    );
    expect(prisma.encontroCatequetico.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { turma: vinculo } }),
    );
  });

  it('não cria ou altera eventos de turma não vinculada nem altera evento geral', async () => {
    prisma.turma.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 4n });
    await expect(service.criarEvento('1', event)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.evento.create).not.toHaveBeenCalled();
    prisma.evento.create.mockResolvedValue({ id: 5n });
    await expect(service.criarEvento('1', event)).resolves.toEqual({ id: '5' });
    expect(prisma.turma.findFirst).toHaveBeenCalledWith({ where: { id: 4n, ...vinculo }, select: { id: true } });
    prisma.evento.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.editarEvento('1', '7', event)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.evento.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 7n, turmaId: 4n, turma: vinculo },
      }),
    );
  });

  it('cria encontro apenas com turma vinculada e conteúdo liberado, delegando ao serviço central', async () => {
    const dto = { turmaId: '4', conteudoId: '8', data: '2026-12-01T10:00:00Z' };
    prisma.turma.findFirst.mockResolvedValue({ id: 4n });
    prisma.disponibilizacaoConteudo.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 9n });
    await expect(service.criarEncontro('1', dto)).rejects.toThrow(new NotFoundException('Conteúdo não liberado.'));
    expect(prisma.encontroCatequetico.create).not.toHaveBeenCalled();
    prisma.encontroCatequetico.create.mockResolvedValue({
      id: 10n,
      turmaId: 4n,
      conteudoId: 8n,
      data: new Date(dto.data),
      tema: null,
      observacoes: null,
      turma: { id: 4n, nome: 'T', _count: { catequizandos: 2 } },
      conteudo: { id: 8n, titulo: 'C' },
    });
    await expect(service.criarEncontro('1', dto)).resolves.toEqual({ id: '10' });
    expect(prisma.disponibilizacaoConteudo.findFirst).toHaveBeenCalledWith({
      where: { conteudoId: 8n, ativo: true, catequista: { usuarioId: 1n } },
      select: { id: true },
    });
    // A chamada nasce pendente: nenhuma frequência é criada junto com o encontro.
    expect(prisma.encontroCatequetico.create.mock.calls[0][0].data).not.toHaveProperty('frequencias');
    prisma.turma.findFirst.mockResolvedValue(null);
    await expect(service.criarEncontro('1', dto)).rejects.toThrow(new NotFoundException('Turma não encontrada.'));
  });

  it('rejeita frequência de encontro ou catequizando de outra turma e registros duplicados', async () => {
    const presencas = [{ catequizandoId: '2', status: 'PRESENTE' as const }];
    prisma.encontroCatequetico.findFirst.mockResolvedValueOnce(null).mockResolvedValue({ turmaId: 4n });
    await expect(service.salvarFrequencia('1', '3', presencas)).rejects.toThrow(
      new NotFoundException('Encontro não encontrado.'),
    );
    prisma.catequizando.count.mockResolvedValue(0);
    await expect(service.salvarFrequencia('1', '3', presencas)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.salvarFrequencia('1', '3', [...presencas, ...presencas])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.frequencia.upsert).not.toHaveBeenCalled();
  });

  it('persiste frequência no encontro autorizado', async () => {
    prisma.encontroCatequetico.findFirst.mockResolvedValue({ turmaId: 4n });
    prisma.catequizando.count.mockResolvedValue(1);
    prisma.frequencia.count.mockResolvedValue(1);
    await expect(service.salvarFrequencia('1', '3', [{ catequizandoId: '2', status: 'AUSENTE' }])).resolves.toEqual({
      salvas: 1,
    });
    expect(prisma.encontroCatequetico.findFirst).toHaveBeenCalledWith({
      where: { id: 3n, turma: vinculo },
      select: { turmaId: true, observacoes: true },
    });
    expect(prisma.frequencia.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { catequizandoId_encontroId: { catequizandoId: 2n, encontroId: 3n } },
        create: expect.objectContaining({
          catequizandoId: 2n,
          encontroId: 3n,
          status: 'AUSENTE',
          dataRegistro: expect.any(Date),
        }),
      }),
    );
  });

  it('restringe materiais liberados e o link temporário ao destinatário', async () => {
    prisma.disponibilizacaoConteudo.findMany.mockResolvedValue([]);
    await service.materiais('1');
    expect(prisma.disponibilizacaoConteudo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ativo: true, catequista: { usuarioId: 1n } },
      }),
    );
    prisma.materialApoio.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ arquivo: 'materiais/arquivo.pdf' });
    await expect(service.arquivo('1', '2')).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.getPrivateFileUrl).not.toHaveBeenCalled();
    storage.getPrivateFileUrl.mockResolvedValue('signed-url');
    await expect(service.arquivo('1', '2')).resolves.toEqual({ url: 'signed-url' });
    expect(prisma.materialApoio.findFirst).toHaveBeenCalledWith({
      where: { id: 2n, conteudo: { disponibilizacoes: { some: { ativo: true, catequista: { usuarioId: 1n } } } } },
      select: { arquivo: true },
    });
  });

  it('evita criar liberação duplicada ativa e registra administrador', async () => {
    prisma.conteudoCatequetico.findUnique.mockResolvedValue({ id: 8n });
    prisma.catequista.findFirst.mockResolvedValue({ id: 2n });
    prisma.disponibilizacaoConteudo.findFirst.mockResolvedValueOnce({ id: 1n }).mockResolvedValueOnce(null);
    await service.liberarConteudo('3', '8', '2');
    expect(prisma.disponibilizacaoConteudo.create).not.toHaveBeenCalled();
    await service.liberarConteudo('3', '8', '2');
    expect(prisma.disponibilizacaoConteudo.create).toHaveBeenCalledWith({
      data: { conteudoId: 8n, catequistaId: 2n, usuarioLiberadorId: 3n, ativo: true },
    });
  });

  it('remove arquivo enviado se persistência do material falhar', async () => {
    prisma.conteudoCatequetico.findUnique.mockResolvedValue({ id: 8n });
    storage.uploadPrivateBufferDocument.mockResolvedValue('materiais/arquivo.pdf');
    prisma.materialApoio.create.mockRejectedValue(new Error('banco indisponível'));
    await expect(
      service.adicionarMaterial(
        '8',
        { titulo: 'Arquivo' },
        {
          buffer: Buffer.from('PDF'),
          mimetype: 'application/pdf',
          originalname: 'teste.pdf',
        },
      ),
    ).rejects.toThrow('banco indisponível');
    expect(storage.deleteObject).toHaveBeenCalledWith('materiais/arquivo.pdf');
  });

  it('guarda a chave privada no material após upload', async () => {
    prisma.conteudoCatequetico.findUnique.mockResolvedValue({ id: 8n });
    storage.uploadPrivateBufferDocument.mockResolvedValue('materiais/arquivo.pdf');
    prisma.materialApoio.create.mockResolvedValue({ id: 9n });
    await expect(
      service.adicionarMaterial(
        '8',
        { titulo: 'Arquivo', categoria: 'Apoio' },
        {
          buffer: Buffer.from('PDF'),
          mimetype: 'application/pdf',
          originalname: 'teste.pdf',
        },
      ),
    ).resolves.toEqual({ id: '9' });
    expect(prisma.materialApoio.create).toHaveBeenCalledWith({
      data: { conteudoId: 8n, titulo: 'Arquivo', categoria: 'Apoio', arquivo: 'materiais/arquivo.pdf' },
      select: { id: true },
    });
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it('cadastra turma apenas para etapa ativa e vincula catequista existente', async () => {
    prisma.etapaCatequetica.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 8n });
    const dto = { nome: 'Turma', etapaId: '8', ano: 2026 };
    await expect(service.criarTurma(dto)).rejects.toBeInstanceOf(NotFoundException);
    prisma.turma.create.mockResolvedValue({ id: 4n });
    await expect(service.criarTurma(dto)).resolves.toEqual({ id: '4' });
    prisma.turma.findUnique.mockResolvedValue({ id: 4n });
    prisma.catequista.findFirst.mockResolvedValue({ id: 2n });
    await expect(service.vincularCatequista('4', '2')).resolves.toEqual({ vinculado: true });
    expect(prisma.turmaCatequista.upsert).toHaveBeenCalledWith({
      where: { turmaId_catequistaId: { turmaId: 4n, catequistaId: 2n } },
      create: { turmaId: 4n, catequistaId: 2n },
      update: {},
    });
  });

  it('não transfere catequizando já alocado', async () => {
    prisma.turma.findUnique.mockResolvedValue({ id: 4n });
    prisma.catequizando.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    await expect(service.vincularCatequizando('4', '2')).rejects.toBeInstanceOf(ConflictException);
    await expect(service.vincularCatequizando('4', '2')).resolves.toEqual({ vinculado: true });
    expect(prisma.catequizando.updateMany).toHaveBeenCalledWith({
      where: { id: 2n, turmaId: null },
      data: { turmaId: 4n },
    });
  });
});

describe('Guards e validação da área do catequista', () => {
  let app: INestApplication;
  const service = {
    turmas: jest.fn().mockResolvedValue([]),
    materiais: jest.fn().mockResolvedValue([]),
    salvarFrequencia: jest.fn().mockResolvedValue({ salvas: 1 }),
    conteudosAdmin: jest.fn().mockResolvedValue([]),
    turmasAdmin: jest.fn().mockResolvedValue([]),
  };
  const jwt = new JwtService();
  const token = (perfil: string) =>
    `Bearer ${jwt.sign(
      { sub: '1', email: 'teste@example.invalid', perfis: [perfil], tokenUse: 'access' },
      { secret: 'test-secret' },
    )}`;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AreaCatequistaController, AdministracaoConteudoController, AdministracaoTurmaController],
      providers: [
        { provide: AreaCatequistaService, useValue: service },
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

  it('reserva área a catequistas e administração de conteúdo a administradores', async () => {
    await request(app.getHttpServer()).get('/area-catequista/turmas').expect(401);
    await request(app.getHttpServer())
      .get('/area-catequista/turmas')
      .set('Authorization', token('RESPONSAVEL'))
      .expect(403);
    await request(app.getHttpServer())
      .get('/area-catequista/turmas')
      .set('Authorization', token('CATEQUISTA'))
      .expect(200);
    await request(app.getHttpServer())
      .get('/administracao/conteudos')
      .set('Authorization', token('CATEQUISTA'))
      .expect(403);
    await request(app.getHttpServer())
      .get('/administracao/conteudos')
      .set('Authorization', token('ADMINISTRADOR'))
      .expect(200);
    await request(app.getHttpServer())
      .get('/administracao/turmas')
      .set('Authorization', token('CATEQUISTA'))
      .expect(403);
    await request(app.getHttpServer())
      .get('/administracao/turmas')
      .set('Authorization', token('ADMINISTRADOR'))
      .expect(200);
    await request(app.getHttpServer())
      .post('/administracao/turmas/4/catequizandos')
      .set('Authorization', token('CATEQUISTA'))
      .send({ catequizandoId: '2' })
      .expect(403);
    await request(app.getHttpServer())
      .post('/administracao/conteudos/8/liberacoes')
      .set('Authorization', token('RESPONSAVEL'))
      .send({ catequistaId: '2' })
      .expect(403);
  });

  it('rejeita status de frequência inválidos', async () => {
    await request(app.getHttpServer())
      .put('/area-catequista/encontros/3/frequencia')
      .set('Authorization', token('CATEQUISTA'))
      .send({ presencas: [{ catequizandoId: '2', status: 'INVALIDO' }] })
      .expect(400);
    expect(service.salvarFrequencia).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .put('/area-catequista/encontros/3/frequencia')
      .set('Authorization', token('CATEQUISTA'))
      .send({ presencas: [{ catequizandoId: '2', status: 'PRESENTE' }] })
      .expect(200);
  });
});
