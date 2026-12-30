import {
  BadRequestException,
  ConflictException,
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
import { RolesGuard } from '../../common/guards/roles.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import {
  AdministracaoConteudoController,
  AdministracaoTurmaController,
  AdministracaoEventoController,
  AreaCatequistaController,
} from './area-catequista.controller';
import { EncontrosService } from '../encontros/encontros.service';
import { FrequenciaService } from '../frequencia/frequencia.service';
import { filtroConteudoAcessivel } from '../conteudos/acesso-conteudo';
import { AreaCatequistaService } from './area-catequista.service';
import { VinculoTurmaService } from '../vinculos-turma/vinculo-turma.service';

describe('Área do catequista', () => {
  const prisma = {
    turma: { findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
    turmaCatequista: { upsert: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
    etapaCatequetica: { findFirst: jest.fn(), count: jest.fn() },
    catequizando: { count: jest.fn(), updateMany: jest.fn(), findFirst: jest.fn(), findMany: jest.fn() },
    frequenciaConfiguracao: { findUnique: jest.fn() },
    catequista: { findMany: jest.fn(), findFirst: jest.fn() },
    evento: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
    encontroCatequetico: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
    frequencia: { upsert: jest.fn(), count: jest.fn(), findMany: jest.fn(), groupBy: jest.fn() },
    disponibilizacaoConteudo: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
    conteudoCatequetico: { findMany: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
    etapaConteudo: { deleteMany: jest.fn(), createMany: jest.fn() },
    materialApoio: { findFirst: jest.fn(), create: jest.fn() },
    catequizandoTurmaVinculo: { findFirst: jest.fn(), findMany: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
    historicoVinculosMarco: { findUnique: jest.fn() },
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
        VinculoTurmaService,
        { provide: PrismaService, useValue: prisma },
        { provide: S3StorageService, useValue: storage },
      ],
    }).compile();
    service = module.get(AreaCatequistaService);
  });
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
    prisma.historicoVinculosMarco.findUnique.mockResolvedValue({ marcoEm: new Date('2026-01-01T00:00:00Z') });
    prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([]);
    prisma.frequencia.findMany.mockResolvedValue([]);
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

  it('listagem de turmas: sem telefone de emergência e com o próximo encontro não cancelado de cada turma', async () => {
    prisma.turma.findMany.mockResolvedValue([
      {
        id: 4n,
        nome: 'A',
        ano: 2026,
        horario: null,
        local: null,
        ativa: true,
        etapa: { nome: 'E' },
        catequizandos: [],
      },
      {
        id: 5n,
        nome: 'B',
        ano: 2026,
        horario: null,
        local: null,
        ativa: true,
        etapa: { nome: 'E' },
        catequizandos: [],
      },
    ]);
    prisma.encontroCatequetico.findMany.mockResolvedValue([
      { id: 20n, turmaId: 4n, data: new Date('2027-01-10T10:00:00Z'), tema: 'Primeiro' },
      { id: 21n, turmaId: 4n, data: new Date('2027-01-17T10:00:00Z'), tema: 'Segundo' },
    ]);
    prisma.frequencia.groupBy.mockResolvedValue([
      { encontroId: 20n, status: 'PRESENTE', _count: { _all: 3 } },
      { encontroId: 21n, status: 'AUSENTE', _count: { _all: 1 } },
    ]);
    const turmas = await service.turmas('1');
    expect(prisma.turma.findMany.mock.calls[0][0].select.catequizandos.select).not.toHaveProperty('telefoneEmergencia');
    expect(turmas[0].proximoEncontro).toEqual({ id: '20', data: new Date('2027-01-10T10:00:00Z'), tema: 'Primeiro' });
    expect(turmas[1].proximoEncontro).toBeNull();
    const consulta = prisma.encontroCatequetico.findMany.mock.calls[0][0];
    expect(consulta.where.turmaId).toEqual({ in: [4n, 5n] }); // uma consulta para todas as turmas
    // frequência média = presentes ÷ chamadas registradas, só de encontros não cancelados da turma
    expect(turmas[0].frequenciaMedia).toBe(75);
    expect(turmas[1].frequenciaMedia).toBeNull();
  });

  it('alertas de frequência: só turmas vinculadas, abaixo/perto do limite, sem quem tem poucos registros', async () => {
    prisma.turma.findMany.mockResolvedValue([{ id: 4n, nome: 'Crisma' }]);
    prisma.frequenciaConfiguracao.findUnique.mockResolvedValue({ limitePercentual: 75, minimoRegistros: 3 });
    prisma.catequizando.findMany.mockResolvedValue([
      { id: 1n, nome: 'Ana', turmaId: 4n }, // 2/4 = 50% → abaixo
      { id: 2n, nome: 'Bia', turmaId: 4n }, // 4/5 = 80% → perto (< 85)
      { id: 3n, nome: 'Caio', turmaId: 4n }, // 9/10 = 90% → fora
      { id: 4n, nome: 'Davi', turmaId: 4n }, // 0/2 → poucos registros
      { id: 5n, nome: 'Eva', turmaId: 4n }, // sem registros
    ]);
    prisma.frequencia.groupBy.mockResolvedValue([
      { catequizandoId: 1n, status: 'PRESENTE', _count: { _all: 2 } },
      { catequizandoId: 1n, status: 'JUSTIFICADO', _count: { _all: 2 } },
      { catequizandoId: 2n, status: 'PRESENTE', _count: { _all: 4 } },
      { catequizandoId: 2n, status: 'AUSENTE', _count: { _all: 1 } },
      { catequizandoId: 3n, status: 'PRESENTE', _count: { _all: 9 } },
      { catequizandoId: 3n, status: 'AUSENTE', _count: { _all: 1 } },
      { catequizandoId: 4n, status: 'AUSENTE', _count: { _all: 2 } },
    ]);
    const r = await service.alertasFrequencia('1');
    expect(prisma.turma.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: vinculo }));
    expect(prisma.catequizando.findMany.mock.calls[0][0].where).toEqual({ turmaId: { in: [4n] } });
    expect(r.itens.map((i) => [i.nome, i.situacao, i.percentualPresenca, i.faltas])).toEqual([
      ['Ana', 'ABAIXO', 50, 2],
      ['Bia', 'PROXIMO', 80, 1],
    ]);
    expect(r.abaixo).toBe(1);
    expect(r.proximos).toBe(1);
    expect(r.itens[0]).toMatchObject({ turmaId: '4', turmaNome: 'Crisma', registros: 4 });
  });

  it('alertas de frequência: catequista sem turma recebe lista vazia', async () => {
    prisma.turma.findMany.mockResolvedValue([]);
    prisma.frequenciaConfiguracao.findUnique.mockResolvedValue(null);
    const r = await service.alertasFrequencia('1');
    expect(r).toMatchObject({ limitePercentual: 75, minimoRegistros: 3, abaixo: 0, proximos: 0, itens: [] });
    expect(prisma.frequencia.groupBy).not.toHaveBeenCalled();
  });

  it('detalhe do catequizando (com telefone) só para turma vinculada ao catequista; senão 404', async () => {
    prisma.catequizando.findFirst.mockResolvedValue({
      id: 2n,
      nome: 'Ana',
      dataNascimento: new Date('2016-01-01'),
      telefoneEmergencia: '119',
      situacao: 'ATIVO',
    });
    await expect(service.catequizandoDaTurma('1', '4', '2')).resolves.toMatchObject({
      id: '2',
      telefoneEmergencia: '119',
    });
    expect(prisma.catequizando.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 2n, turmaId: 4n, turma: vinculo } }),
    );
    prisma.catequizando.findFirst.mockResolvedValue(null);
    await expect(service.catequizandoDaTurma('1', '9', '2')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.catequizandoDaTurma('1', 'x', '2')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('cronograma administrativo: evento geral só pelo Administrador; Coordenador cria e edita eventos de turma', async () => {
    const ADMIN = ['ADMINISTRADOR'];
    const COORD = ['COORDENADOR'];
    const geral = { titulo: ' Retiro ', dataEvento: '2027-03-10T09:00:00Z', obrigatorio: false };
    prisma.evento.create.mockResolvedValue({ id: 8n });
    await expect(service.criarEventoAdmin(ADMIN, geral)).resolves.toEqual({ id: '8' });
    expect(prisma.evento.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ turmaId: null, titulo: 'Retiro', obrigatorio: false }),
      }),
    );
    prisma.evento.create.mockClear();
    await expect(service.criarEventoAdmin(COORD, geral)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.evento.create).not.toHaveBeenCalled();
    prisma.turma.findUnique.mockResolvedValue(null);
    await expect(service.criarEventoAdmin(COORD, { ...event })).rejects.toBeInstanceOf(NotFoundException);
    prisma.turma.findUnique.mockResolvedValue({ id: 4n });
    await expect(service.criarEventoAdmin(COORD, { ...event })).resolves.toEqual({ id: '8' });

    // edição: Coordenador não altera evento geral existente nem converte evento de turma em geral
    prisma.evento.updateMany.mockResolvedValue({ count: 1 });
    prisma.evento.findUnique.mockResolvedValue({ turmaId: null });
    await expect(service.editarEventoAdmin(COORD, '7', { ...event })).rejects.toBeInstanceOf(ForbiddenException);
    prisma.evento.findUnique.mockResolvedValue({ turmaId: 4n });
    await expect(service.editarEventoAdmin(COORD, '7', geral)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.evento.updateMany).not.toHaveBeenCalled();
    await expect(service.editarEventoAdmin(COORD, '7', { ...event })).resolves.toEqual({ id: '7' });
    // Administrador edita geral e pode torná-lo geral/de turma
    prisma.evento.findUnique.mockResolvedValue({ turmaId: null });
    await expect(service.editarEventoAdmin(ADMIN, '7', { ...event })).resolves.toEqual({ id: '7' });
    await expect(service.editarEventoAdmin(ADMIN, '7', geral)).resolves.toEqual({ id: '7' });
    prisma.evento.findUnique.mockResolvedValue(null);
    await expect(service.editarEventoAdmin(ADMIN, '7', { ...event })).rejects.toBeInstanceOf(NotFoundException);

    prisma.evento.findMany.mockResolvedValue([{ id: 1n, turmaId: null, titulo: 'G', turma: null }]);
    await expect(service.eventosAdmin()).resolves.toEqual([{ id: '1', turmaId: null, titulo: 'G', turma: null }]);
    await expect(service.eventosAdmin('abc')).rejects.toThrow();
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

  it('catequista não cria encontros: a rota recusa sem consultar nem gravar nada', async () => {
    const dto = { turmaId: '4', conteudoId: '8', data: '2026-12-01T10:00:00Z' };
    await expect(service.criarEncontro('1', dto)).rejects.toThrow(ForbiddenException);
    expect(prisma.turma.findFirst).not.toHaveBeenCalled();
    expect(prisma.encontroCatequetico.create).not.toHaveBeenCalled();
  });

  it('rejeita frequência de encontro ou catequizando de outra turma e registros duplicados', async () => {
    const presencas = [{ catequizandoId: '2', status: 'PRESENTE' as const }];
    prisma.encontroCatequetico.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ turmaId: 4n, data: new Date('2026-05-01') });
    await expect(service.salvarFrequencia('1', '3', presencas)).rejects.toThrow(
      new NotFoundException('Encontro não encontrado.'),
    );
    prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([]); // ninguém elegível na data
    await expect(service.salvarFrequencia('1', '3', presencas)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.salvarFrequencia('1', '3', [...presencas, ...presencas])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.frequencia.upsert).not.toHaveBeenCalled();
  });

  it('persiste frequência no encontro autorizado', async () => {
    prisma.encontroCatequetico.findFirst.mockResolvedValue({ turmaId: 4n, data: new Date('2026-05-01') });
    prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([
      { catequizandoId: 2n, turmaId: 4n, inicioEm: null, fimEm: null },
    ]);
    await expect(service.salvarFrequencia('1', '3', [{ catequizandoId: '2', status: 'AUSENTE' }])).resolves.toEqual({
      salvas: 1,
    });
    expect(prisma.encontroCatequetico.findFirst).toHaveBeenCalledWith({
      where: { id: 3n, turma: vinculo },
      select: { turmaId: true, data: true, observacoes: true },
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
    prisma.conteudoCatequetico.findMany.mockResolvedValue([]);
    await service.materiais('1');
    expect(prisma.conteudoCatequetico.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: filtroConteudoAcessivel(1n) }),
    );
    prisma.materialApoio.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ arquivo: 'materiais/arquivo.pdf' });
    await expect(service.arquivo('1', '2')).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.getPrivateFileUrl).not.toHaveBeenCalled();
    storage.getPrivateFileUrl.mockResolvedValue('signed-url');
    await expect(service.arquivo('1', '2')).resolves.toEqual({ url: 'signed-url' });
    expect(prisma.materialApoio.findFirst).toHaveBeenCalledWith({
      where: { id: 2n, conteudo: filtroConteudoAcessivel(1n) },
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

  it('revoga a liberação individual preservando o histórico, sem duplicar efeitos e permitindo liberar de novo', async () => {
    prisma.conteudoCatequetico.findUnique.mockResolvedValue({ id: 8n });
    prisma.catequista.findFirst.mockResolvedValue({ id: 2n });
    prisma.disponibilizacaoConteudo.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    prisma.disponibilizacaoConteudo.findFirst.mockResolvedValue({ id: 1n }); // registro inativo já existe
    await expect(service.revogarConteudo('3', '8', '2')).resolves.toEqual({
      revogado: true,
      alteradas: 1,
      restringido: false,
    });
    expect(prisma.disponibilizacaoConteudo.updateMany).toHaveBeenCalledWith({
      where: { conteudoId: 8n, catequistaId: 2n, ativo: true },
      data: { ativo: false },
    });
    // segunda revogação: nada a alterar, sem novo registro nem erro
    await expect(service.revogarConteudo('3', '8', '2')).resolves.toEqual({
      revogado: true,
      alteradas: 0,
      restringido: false,
    });
    expect(prisma.disponibilizacaoConteudo.create).not.toHaveBeenCalled();
    // liberar novamente cria nova liberação ativa (a antiga permanece inativa como histórico)
    prisma.disponibilizacaoConteudo.findFirst.mockResolvedValue(null);
    await service.liberarConteudo('3', '8', '2');
    expect(prisma.disponibilizacaoConteudo.create).toHaveBeenCalledWith({
      data: { conteudoId: 8n, catequistaId: 2n, usuarioLiberadorId: 3n, ativo: true },
    });
  });

  it('revogar quem só tem acesso automático por etapa grava restrição explícita; sem acesso automático, não grava nada', async () => {
    prisma.conteudoCatequetico.findUnique.mockResolvedValue({ id: 8n });
    prisma.disponibilizacaoConteudo.updateMany.mockResolvedValue({ count: 0 });
    prisma.disponibilizacaoConteudo.findFirst.mockResolvedValue(null);
    prisma.conteudoCatequetico.findFirst.mockResolvedValueOnce({ id: 8n }).mockResolvedValueOnce(null);
    await expect(service.revogarConteudo('3', '8', '2')).resolves.toEqual({
      revogado: true,
      alteradas: 0,
      restringido: true,
    });
    expect(prisma.disponibilizacaoConteudo.create).toHaveBeenCalledWith({
      data: {
        conteudoId: 8n,
        catequistaId: 2n,
        usuarioLiberadorId: 3n,
        ativo: false,
        observacao: 'Restrição individual',
      },
    });
    prisma.disponibilizacaoConteudo.create.mockClear();
    await expect(service.revogarConteudo('3', '8', '5')).resolves.toEqual({
      revogado: true,
      alteradas: 0,
      restringido: false,
    });
    expect(prisma.disponibilizacaoConteudo.create).not.toHaveBeenCalled();
  });

  it('valida identificadores e conteúdo na revogação', async () => {
    await expect(service.revogarConteudo('3', 'abc', '2')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.revogarConteudo('3', '8', '0')).rejects.toBeInstanceOf(BadRequestException);
    prisma.conteudoCatequetico.findUnique.mockResolvedValue(null);
    await expect(service.revogarConteudo('3', '8', '2')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.disponibilizacaoConteudo.updateMany).not.toHaveBeenCalled();
  });

  it('define as etapas do conteúdo sem tocar nas liberações e valida ids, conteúdo e etapas', async () => {
    prisma.conteudoCatequetico.findUnique.mockResolvedValue({ id: 8n });
    prisma.etapaCatequetica.count.mockResolvedValue(2);
    await expect(service.definirEtapasConteudo('8', ['1', '2', '2'])).resolves.toEqual({ etapas: ['1', '2'] });
    expect(prisma.etapaConteudo.deleteMany).toHaveBeenCalledWith({ where: { conteudoId: 8n } });
    expect(prisma.etapaConteudo.createMany).toHaveBeenCalledWith({
      data: [
        { conteudoId: 8n, etapaId: 1n },
        { conteudoId: 8n, etapaId: 2n },
      ],
    });
    expect(prisma.disponibilizacaoConteudo.updateMany).not.toHaveBeenCalled();
    prisma.etapaCatequetica.count.mockResolvedValue(1);
    await expect(service.definirEtapasConteudo('8', ['1', '99'])).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.definirEtapasConteudo('8', ['x'])).rejects.toBeInstanceOf(BadRequestException);
    prisma.conteudoCatequetico.findUnique.mockResolvedValue(null);
    await expect(service.definirEtapasConteudo('8', [])).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lista catequistas com acesso automático por etapa, excluindo bloqueados e quem tem registro individual', async () => {
    prisma.conteudoCatequetico.findMany.mockResolvedValue([
      {
        id: 8n,
        titulo: 'C',
        descricao: null,
        disponibilizacoes: [
          { ativo: true, catequista: { id: 1n, usuario: { nome: 'Individual' } } },
          { ativo: false, catequista: { id: 2n, usuario: { nome: 'Bloqueado' } } },
        ],
        materiais: [],
        etapas: [{ etapa: { id: 5n, nome: 'Eucaristia I' } }],
      },
    ]);
    prisma.turmaCatequista.findMany.mockResolvedValue([
      { turma: { etapaId: 5n }, catequista: { id: 3n, usuario: { nome: 'Automático' } } },
      { turma: { etapaId: 5n }, catequista: { id: 2n, usuario: { nome: 'Bloqueado' } } },
      { turma: { etapaId: 5n }, catequista: { id: 1n, usuario: { nome: 'Individual' } } },
    ]);
    const [conteudo] = await service.conteudosAdmin();
    expect(conteudo.liberacoes).toEqual([{ id: '1', nome: 'Individual' }]);
    expect(conteudo.bloqueados).toEqual([{ id: '2', nome: 'Bloqueado' }]);
    expect(conteudo.automaticos).toEqual([{ id: '3', nome: 'Automático', etapas: ['Eucaristia I'] }]);
    expect(conteudo.etapas).toEqual([{ id: '5', nome: 'Eucaristia I' }]);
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
    prisma.catequizandoTurmaVinculo.create.mockResolvedValue({ id: 9n });
    await expect(service.vincularCatequizando('4', '2', '7')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.catequizandoTurmaVinculo.create).not.toHaveBeenCalled(); // sem turma atual alterada, sem histórico
    await expect(service.vincularCatequizando('4', '2', '7')).resolves.toEqual({ vinculado: true });
    expect(prisma.catequizando.updateMany).toHaveBeenCalledWith({
      where: { id: 2n, turmaId: null },
      data: { turmaId: 4n },
    });
    expect(prisma.catequizandoTurmaVinculo.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ catequizandoId: 2n, turmaId: 4n, origem: 'ATRIBUICAO', usuarioInicioId: 7n }),
    );
  });

  it('lista catequistas com suas turmas, em ordem alfabética', async () => {
    prisma.catequista.findMany.mockResolvedValue([
      { id: 2n, usuario: { nome: 'Zélia', email: 'z@x.com' }, turmas: [] },
      {
        id: 1n,
        usuario: { nome: 'Ana', email: 'a@x.com' },
        turmas: [
          { turma: { id: 4n, nome: 'B', ano: 2025, etapa: { nome: 'Crisma' } } },
          { turma: { id: 5n, nome: 'A', ano: 2026, etapa: { nome: 'Crisma' } } },
        ],
      },
    ]);
    const lista = await service.catequistasComTurmas();
    expect(lista.map((c) => c.nome)).toEqual(['Ana', 'Zélia']);
    expect(lista[0].turmas.map((t) => t.id)).toEqual(['5', '4']);
    expect(prisma.catequista.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { usuario: { ativo: true, perfis: { some: { perfil: { nome: 'CATEQUISTA' } } } } },
      }),
    );
  });

  it('remove somente o vínculo catequista-turma e é idempotente', async () => {
    prisma.turma.findUnique.mockResolvedValue({ id: 4n });
    prisma.turmaCatequista.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await expect(service.desvincularCatequista('4', '2')).resolves.toEqual({ removido: true });
    await expect(service.desvincularCatequista('4', '2')).resolves.toEqual({ removido: false });
    expect(prisma.turmaCatequista.deleteMany).toHaveBeenCalledWith({ where: { turmaId: 4n, catequistaId: 2n } });
    prisma.turma.findUnique.mockResolvedValue(null);
    await expect(service.desvincularCatequista('9', '2')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('Guards e validação da área do catequista', () => {
  let app: INestApplication;
  const service = {
    turmas: jest.fn().mockResolvedValue([]),
    materiais: jest.fn().mockResolvedValue([]),
    salvarFrequencia: jest.fn().mockResolvedValue({ salvas: 1 }),
    conteudosAdmin: jest.fn().mockResolvedValue([]),
    revogarConteudo: jest.fn().mockResolvedValue({ revogado: true, alteradas: 1 }),
    definirEtapasConteudo: jest.fn().mockResolvedValue({ etapas: ['1'] }),
    turmasAdmin: jest.fn().mockResolvedValue([]),
    criarConteudo: jest.fn().mockResolvedValue({ id: '9' }),
    liberarConteudo: jest.fn().mockResolvedValue({ liberado: true }),
    catequistas: jest.fn().mockResolvedValue([]),
    catequistasComTurmas: jest.fn().mockResolvedValue([]),
    desvincularCatequista: jest.fn().mockResolvedValue({ removido: true }),
    vincularCatequista: jest.fn().mockResolvedValue({ vinculado: true }),
    eventosAdmin: jest.fn().mockResolvedValue([]),
    criarEventoAdmin: jest.fn().mockResolvedValue({ id: '3' }),
    editarEventoAdmin: jest.fn().mockResolvedValue({ id: '3' }),
  };
  const jwt = new JwtService();
  const token = (perfil: string) =>
    `Bearer ${jwt.sign(
      { sub: '1', email: 'teste@example.invalid', perfis: [perfil], tokenUse: 'access' },
      { secret: 'test-secret' },
    )}`;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [
        AreaCatequistaController,
        AdministracaoConteudoController,
        AdministracaoTurmaController,
        AdministracaoEventoController,
      ],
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

  it('reserva a área do catequista e a administração a perfis autorizados', async () => {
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
      .get('/administracao/turmas')
      .set('Authorization', token('COORDENADOR'))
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

  it('administração de conteúdos aceita Administrador e Coordenador; os demais perfis recebem 403', async () => {
    for (const rota of ['/administracao/conteudos', '/administracao/conteudos/catequistas']) {
      await request(app.getHttpServer()).get(rota).expect(401);
      for (const perfil of ['CATEQUISTA', 'RESPONSAVEL', 'SECRETARIA']) {
        await request(app.getHttpServer()).get(rota).set('Authorization', token(perfil)).expect(403);
      }
      await request(app.getHttpServer()).get(rota).set('Authorization', token('ADMINISTRADOR')).expect(200);
      await request(app.getHttpServer()).get(rota).set('Authorization', token('COORDENADOR')).expect(200);
    }
    for (const perfil of ['CATEQUISTA', 'RESPONSAVEL', 'SECRETARIA']) {
      await request(app.getHttpServer())
        .post('/administracao/conteudos')
        .set('Authorization', token(perfil))
        .send({ titulo: 'Novo' })
        .expect(403);
    }
    expect(service.criarConteudo).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/administracao/conteudos')
      .set('Authorization', token('COORDENADOR'))
      .send({ titulo: 'Novo conteúdo' })
      .expect(201);
    expect(service.criarConteudo).toHaveBeenCalledTimes(1);
  });

  it('libera conteúdo para catequista: Coordenador pode; Secretaria, Catequista e Responsável recebem 403', async () => {
    const url = '/administracao/conteudos/8/liberacoes';
    for (const perfil of ['CATEQUISTA', 'RESPONSAVEL', 'SECRETARIA']) {
      await request(app.getHttpServer())
        .post(url)
        .set('Authorization', token(perfil))
        .send({ catequistaId: '2' })
        .expect(403);
    }
    expect(service.liberarConteudo).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post(url)
      .set('Authorization', token('COORDENADOR'))
      .send({ catequistaId: '2' })
      .expect(201);
    await request(app.getHttpServer())
      .post(url)
      .set('Authorization', token('ADMINISTRADOR'))
      .send({ catequistaId: '2' })
      .expect(201);
    expect(service.liberarConteudo).toHaveBeenCalledTimes(2);
  });

  it('revoga (e depois restaura) liberação: Administrador e Coordenador; demais perfis recebem 403', async () => {
    const url = '/administracao/conteudos/8/liberacoes/2';
    await request(app.getHttpServer()).delete(url).expect(401);
    for (const perfil of ['CATEQUISTA', 'RESPONSAVEL', 'SECRETARIA']) {
      await request(app.getHttpServer()).delete(url).set('Authorization', token(perfil)).expect(403);
    }
    expect(service.revogarConteudo).not.toHaveBeenCalled();
    await request(app.getHttpServer()).delete(url).set('Authorization', token('ADMINISTRADOR')).expect(200);
    await request(app.getHttpServer()).delete(url).set('Authorization', token('COORDENADOR')).expect(200);
    expect(service.revogarConteudo).toHaveBeenCalledTimes(2);
    expect(service.revogarConteudo).toHaveBeenLastCalledWith('1', '8', '2');
    // restaurar = liberar novamente (reativa o registro individual)
    await request(app.getHttpServer())
      .post('/administracao/conteudos/8/liberacoes')
      .set('Authorization', token('COORDENADOR'))
      .send({ catequistaId: '2' })
      .expect(201);
  });

  it('define etapas do conteúdo (Administrador e Coordenador) e valida o corpo', async () => {
    const url = '/administracao/conteudos/8/etapas';
    await request(app.getHttpServer())
      .put(url)
      .send({ etapaIds: ['1'] })
      .expect(401);
    for (const perfil of ['CATEQUISTA', 'SECRETARIA', 'RESPONSAVEL']) {
      await request(app.getHttpServer())
        .put(url)
        .set('Authorization', token(perfil))
        .send({ etapaIds: ['1'] })
        .expect(403);
    }
    await request(app.getHttpServer())
      .put(url)
      .set('Authorization', token('COORDENADOR'))
      .send({ etapaIds: ['x'] })
      .expect(400);
    await request(app.getHttpServer())
      .put(url)
      .set('Authorization', token('ADMINISTRADOR'))
      .send({ etapaIds: ['1'], extra: 1 })
      .expect(400);
    expect(service.definirEtapasConteudo).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .put(url)
      .set('Authorization', token('COORDENADOR'))
      .send({ etapaIds: ['1', '2'] })
      .expect(200);
    await request(app.getHttpServer())
      .put(url)
      .set('Authorization', token('ADMINISTRADOR'))
      .send({ etapaIds: ['1', '2'] })
      .expect(200);
    expect(service.definirEtapasConteudo).toHaveBeenCalledWith('8', ['1', '2']);
  });

  it('vínculos de catequistas a turmas: Administrador e Coordenador; demais perfis recebem 403', async () => {
    const rotas: Array<['get' | 'post' | 'delete', string]> = [
      ['get', '/administracao/turmas/catequistas-vinculos'],
      ['post', '/administracao/turmas/4/catequistas'],
      ['delete', '/administracao/turmas/4/catequistas/2'],
    ];
    for (const [metodo, rota] of rotas) {
      await request(app.getHttpServer())[metodo](rota).expect(401);
      for (const perfil of ['CATEQUISTA', 'RESPONSAVEL', 'SECRETARIA']) {
        await request(app.getHttpServer())
          [metodo](rota)
          .set('Authorization', token(perfil))
          .send({ catequistaId: '2' })
          .expect(403);
      }
    }
    expect(service.desvincularCatequista).not.toHaveBeenCalled();
    for (const perfil of ['ADMINISTRADOR', 'COORDENADOR']) {
      await request(app.getHttpServer()).get(rotas[0][1]).set('Authorization', token(perfil)).expect(200);
      await request(app.getHttpServer())
        .post(rotas[1][1])
        .set('Authorization', token(perfil))
        .send({ catequistaId: '2' })
        .expect(201);
      await request(app.getHttpServer()).delete(rotas[2][1]).set('Authorization', token(perfil)).expect(200);
    }
    expect(service.desvincularCatequista).toHaveBeenCalledTimes(2);
    expect(service.desvincularCatequista).toHaveBeenCalledWith('4', '2');
  });

  it('envio de material exige Administrador ou Coordenador', async () => {
    const url = '/administracao/conteudos/8/materiais';
    for (const perfil of ['CATEQUISTA', 'SECRETARIA', 'RESPONSAVEL']) {
      await request(app.getHttpServer()).post(url).set('Authorization', token(perfil)).expect(403);
    }
  });

  it('não há exclusão de conteúdos ou materiais para nenhum perfil', async () => {
    for (const perfil of ['ADMINISTRADOR', 'COORDENADOR']) {
      await request(app.getHttpServer())
        .delete('/administracao/conteudos/8')
        .set('Authorization', token(perfil))
        .expect(404);
      await request(app.getHttpServer())
        .delete('/administracao/conteudos/8/materiais/3')
        .set('Authorization', token(perfil))
        .expect(404);
    }
  });

  it('cronograma de eventos: Administrador e Coordenador consultam, criam e editam; sem login 401; demais perfis 403', async () => {
    const corpo = { titulo: 'Retiro', dataEvento: '2027-03-10T09:00:00Z', obrigatorio: false };
    await request(app.getHttpServer()).get('/administracao/eventos').expect(401);
    await request(app.getHttpServer()).post('/administracao/eventos').send(corpo).expect(401);
    await request(app.getHttpServer()).put('/administracao/eventos/3').send(corpo).expect(401);
    for (const perfil of ['CATEQUISTA', 'RESPONSAVEL', 'SECRETARIA']) {
      const auth = token(perfil);
      await request(app.getHttpServer()).get('/administracao/eventos').set('Authorization', auth).expect(403);
      await request(app.getHttpServer())
        .post('/administracao/eventos')
        .set('Authorization', auth)
        .send(corpo)
        .expect(403);
      await request(app.getHttpServer())
        .put('/administracao/eventos/3')
        .set('Authorization', auth)
        .send(corpo)
        .expect(403);
    }
    for (const perfil of ['ADMINISTRADOR', 'COORDENADOR']) {
      const auth = token(perfil);
      await request(app.getHttpServer()).get('/administracao/eventos?turmaId=4').set('Authorization', auth).expect(200);
      await request(app.getHttpServer())
        .post('/administracao/eventos')
        .set('Authorization', auth)
        .send(corpo)
        .expect(201);
      await request(app.getHttpServer())
        .put('/administracao/eventos/3')
        .set('Authorization', auth)
        .send({ ...corpo, turmaId: '4' })
        .expect(200);
    }
    expect(service.eventosAdmin).toHaveBeenLastCalledWith('4');
    expect(service.criarEventoAdmin).toHaveBeenLastCalledWith(['COORDENADOR'], corpo);
  });

  it('eventos: não há exclusão para nenhum perfil e o corpo é validado', async () => {
    for (const perfil of ['ADMINISTRADOR', 'COORDENADOR']) {
      await request(app.getHttpServer())
        .delete('/administracao/eventos/3')
        .set('Authorization', token(perfil))
        .expect(404);
    }
    const auth = token('COORDENADOR');
    await request(app.getHttpServer())
      .post('/administracao/eventos')
      .set('Authorization', auth)
      .send({ titulo: 'x', dataEvento: 'ontem', obrigatorio: true })
      .expect(400);
    await request(app.getHttpServer())
      .post('/administracao/eventos')
      .set('Authorization', auth)
      .send({ titulo: 'x', dataEvento: '2027-03-10T09:00:00Z', obrigatorio: true, extra: 1 })
      .expect(400);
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
