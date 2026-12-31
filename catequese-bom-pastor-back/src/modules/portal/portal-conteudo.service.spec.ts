import '../../common/utils/bigint-json';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { PortalConteudoService, validarImagem } from './portal-conteudo.service';
import { MatriculaPeriodoGuard } from './periodo.guard';
import { situacaoPeriodo } from './periodo';
import { PortalGestaoController } from './portal-gestao.controller';
import { PortalPublicoController } from './portal.controller';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';

function montar() {
  const prisma: any = {
    albumGaleria: { findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    fotoAlbum: { findMany: jest.fn() },
    parceiro: { findUnique: jest.fn(), findMany: jest.fn(), delete: jest.fn() },
    produtoParceiro: { findUnique: jest.fn(), delete: jest.fn() },
    musicaPortal: { create: jest.fn(), findMany: jest.fn() },
    etapaCatequetica: { count: jest.fn() },
    matriculaPeriodo: { findUnique: jest.fn(), upsert: jest.fn() },
  };
  const storage: any = {
    getPrivateFileUrl: jest.fn().mockResolvedValue('https://signed'),
    deleteObject: jest.fn().mockResolvedValue(undefined),
    uploadPrivateBufferDocument: jest.fn(),
  };
  return { prisma, storage, service: new PortalConteudoService(prisma, storage) };
}

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);

describe('período de matrícula', () => {
  const agora = new Date('2027-02-10T12:00:00Z');
  const cfg = (extra = {}) => ({
    ativo: true,
    dataAbertura: new Date('2027-02-01T00:00:00Z'),
    dataEncerramento: new Date('2027-02-28T00:00:00Z'),
    ...extra,
  });
  it('situações', () => {
    expect(situacaoPeriodo(null, agora)).toBe('NAO_CONFIGURADO');
    expect(situacaoPeriodo(cfg(), agora)).toBe('ABERTO');
    expect(situacaoPeriodo(cfg({ ativo: false }), agora)).toBe('ENCERRADO');
    expect(situacaoPeriodo(cfg({ dataAbertura: new Date('2027-03-01') }), agora)).toBe('AGUARDANDO_ABERTURA');
    expect(situacaoPeriodo(cfg({ dataEncerramento: new Date('2027-02-05') }), agora)).toBe('ENCERRADO');
    expect(situacaoPeriodo(cfg({ dataAbertura: null, dataEncerramento: null }), agora)).toBe('ABERTO');
  });

  it('guard libera período aberto e bloqueia (403 com a mensagem configurada) fora dele', async () => {
    const prisma: any = { matriculaPeriodo: { findUnique: jest.fn() } };
    const guard = new MatriculaPeriodoGuard(prisma);
    prisma.matriculaPeriodo.findUnique.mockResolvedValue({ ativo: true, dataAbertura: null, dataEncerramento: null });
    await expect(guard.canActivate()).resolves.toBe(true);
    prisma.matriculaPeriodo.findUnique.mockResolvedValue({ ativo: false, mensagemEncerramento: 'Voltamos em março.' });
    await expect(guard.canActivate()).rejects.toMatchObject({ status: 403, message: 'Voltamos em março.' });
    prisma.matriculaPeriodo.findUnique.mockResolvedValue(null);
    await expect(guard.canActivate()).rejects.toMatchObject({ status: 403 });
  });

  it('API pública esconde orientações quando fechado e mensagem quando aberto', async () => {
    const { service, prisma } = montar();
    prisma.matriculaPeriodo.findUnique.mockResolvedValue({
      ativo: false,
      dataAbertura: null,
      dataEncerramento: null,
      orientacoes: 'Traga RG',
      mensagemEncerramento: 'Encerrado',
    });
    expect(await service.periodoPublico()).toMatchObject({
      aberta: false,
      orientacoes: null,
      mensagemEncerramento: 'Encerrado',
    });
    prisma.matriculaPeriodo.findUnique.mockResolvedValue({
      ativo: true,
      dataAbertura: null,
      dataEncerramento: null,
      orientacoes: 'Traga RG',
      mensagemEncerramento: 'Encerrado',
    });
    expect(await service.periodoPublico()).toMatchObject({
      aberta: true,
      orientacoes: 'Traga RG',
      mensagemEncerramento: null,
    });
  });

  it('recusa encerramento antes da abertura', async () => {
    const { service } = montar();
    await expect(
      service.salvarPeriodo(
        { ativo: true, dataAbertura: '2027-03-01T00:00:00Z', dataEncerramento: '2027-02-01T00:00:00Z' },
        1n,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('galeria', () => {
  const album = (extra = {}) => ({
    id: 1n,
    status: 'RASCUNHO',
    autorizacaoImagem: 'NAO_INFORMADA',
    fotos: [{ id: 1n, chave: 'k', legenda: null, ordem: 0 }],
    ...extra,
  });

  it('não publica sem autorização de uso de imagem nem sem fotos', async () => {
    const { service, prisma } = montar();
    prisma.albumGaleria.findUnique.mockResolvedValue(album());
    await expect(service.publicarAlbum('1')).rejects.toBeInstanceOf(BadRequestException);
    prisma.albumGaleria.findUnique.mockResolvedValue(album({ autorizacaoImagem: 'ADULTOS_AUTORIZADOS', fotos: [] }));
    await expect(service.publicarAlbum('1')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.albumGaleria.update).not.toHaveBeenCalled();
  });

  it('publica com autorização e ao menos uma foto', async () => {
    const { service, prisma } = montar();
    prisma.albumGaleria.findUnique.mockResolvedValue(album({ autorizacaoImagem: 'MENORES_AUTORIZADOS_RESPONSAVEIS' }));
    await service.publicarAlbum('1');
    expect(prisma.albumGaleria.update.mock.calls[0][0].data).toMatchObject({ status: 'PUBLICADO' });
  });

  it('álbum novo sempre nasce como rascunho', async () => {
    const { service, prisma } = montar();
    await service.criarAlbum({ titulo: 'Primeira Eucaristia', categoria: 'CELEBRACOES' });
    expect(prisma.albumGaleria.create.mock.calls[0][0].data).toMatchObject({
      status: 'RASCUNHO',
      autorizacaoImagem: 'NAO_INFORMADA',
    });
  });

  it('listagem pública só busca álbuns publicados', async () => {
    const { service, prisma } = montar();
    prisma.albumGaleria.findMany.mockResolvedValue([]);
    await service.albunsPublicos();
    expect(prisma.albumGaleria.findMany.mock.calls[0][0].where).toEqual({ status: 'PUBLICADO' });
  });

  it('valida imagem por tipo, tamanho e assinatura', () => {
    expect(() => validarImagem({ buffer: JPG, mimetype: 'image/jpeg', size: 10 })).not.toThrow();
    expect(() => validarImagem({ buffer: JPG, mimetype: 'application/pdf', size: 10 })).toThrow(BadRequestException);
    expect(() => validarImagem({ buffer: JPG, mimetype: 'image/jpeg', size: 9 * 1024 * 1024 })).toThrow(
      BadRequestException,
    );
    expect(() => validarImagem({ buffer: Buffer.from('<?php'), mimetype: 'image/png', size: 5 })).toThrow(
      BadRequestException,
    );
    expect(() => validarImagem(undefined)).toThrow(BadRequestException);
  });
});

describe('músicas, parceiros e produtos', () => {
  it('rejeita link que não é do YouTube e aceita o oficial', async () => {
    const { service, prisma } = montar();
    await expect(
      service.criarMusica({ titulo: 'Canto', artista: 'Coral', youtube: 'https://evil.com/watch?v=dQw4w9WgXcQ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    prisma.musicaPortal.create.mockResolvedValue({
      id: 1n,
      titulo: 'Canto',
      artista: 'Coral',
      tema: null,
      descricao: null,
      youtubeId: 'dQw4w9WgXcQ',
      etapas: [],
    });
    const r = await service.criarMusica({ titulo: 'Canto', artista: 'Coral', youtube: 'https://youtu.be/dQw4w9WgXcQ' });
    expect(prisma.musicaPortal.create.mock.calls[0][0].data).toMatchObject({
      youtubeId: 'dQw4w9WgXcQ',
      publicada: false,
    });
    expect(r.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('não remove parceiro/produto com vendas (preserva histórico)', async () => {
    const { service, prisma } = montar();
    prisma.parceiro.findUnique.mockResolvedValue({ id: 1n, logoChave: null, _count: { produtos: 1, vendas: 3 } });
    await expect(service.removerParceiro('1')).rejects.toBeInstanceOf(ConflictException);
    prisma.produtoParceiro.findUnique.mockResolvedValue({ id: 1n, imagens: [], _count: { vendas: 1 } });
    await expect(service.removerProduto('1')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.parceiro.delete).not.toHaveBeenCalled();
    expect(prisma.produtoParceiro.delete).not.toHaveBeenCalled();
  });
});

describe('capa dos parceiros', () => {
  const base = { descricao: null, site: null, destaque: false, _count: { produtos: 1 } };

  it('listagem pública usa a capa própria e marca parceiro novo só nos últimos 30 dias', async () => {
    const { service, prisma, storage } = montar();
    const recente = new Date();
    const antigo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    prisma.parceiro.findMany.mockResolvedValue([
      {
        ...base,
        id: 1n,
        nome: 'Com capa',
        logoChave: null,
        capaChave: 'portal/parceiros/capa-a.jpg',
        criadoEm: recente,
      },
      { ...base, id: 2n, nome: 'Sem capa', logoChave: null, capaChave: null, criadoEm: antigo },
    ]);
    const r = await service.parceirosPublicos();
    expect(r[0]).toMatchObject({ nome: 'Com capa', capaUrl: 'https://signed', novo: true });
    expect(r[1]).toMatchObject({ nome: 'Sem capa', capaUrl: null, novo: false });
    expect(storage.getPrivateFileUrl).toHaveBeenCalledTimes(1);
    expect(r[0]).not.toHaveProperty('criadoEm');
    expect(r[0]).not.toHaveProperty('capaChave');
  });

  it('envio troca a capa e apaga a anterior; sem imagem válida não grava nada', async () => {
    const { service, prisma, storage } = montar();
    prisma.parceiro.findUnique.mockResolvedValue({ id: 1n, capaChave: 'antiga.jpg' });
    prisma.parceiro.update = jest.fn();
    storage.uploadPrivateBufferDocument.mockResolvedValue('nova.jpg');
    const r = await service.enviarCapa('1', {
      buffer: JPG,
      mimetype: 'image/jpeg',
      size: JPG.length,
      originalname: 'c.jpg',
    } as any);
    expect(r).toEqual({ capaUrl: 'https://signed' });
    expect(prisma.parceiro.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ capaChave: 'nova.jpg' }) }),
    );
    expect(storage.deleteObject).toHaveBeenCalledWith('antiga.jpg');
    await expect(service.enviarCapa('1', undefined)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.parceiro.update).toHaveBeenCalledTimes(1);
  });

  it('remoção limpa a coluna e apaga o arquivo', async () => {
    const { service, prisma, storage } = montar();
    prisma.parceiro.findUnique.mockResolvedValue({ id: 1n, capaChave: 'antiga.jpg' });
    prisma.parceiro.update = jest.fn();
    await expect(service.removerCapa('1')).resolves.toEqual({ capaUrl: null });
    expect(prisma.parceiro.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ capaChave: null }) }),
    );
    expect(storage.deleteObject).toHaveBeenCalledWith('antiga.jpg');
  });
});

describe('permissões do portal', () => {
  it('gestão: apenas Administrador e Coordenador', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, PortalGestaoController) as string[];
    expect([...roles].sort()).toEqual(['ADMINISTRADOR', 'COORDENADOR']);
    for (const r of ['SECRETARIA', 'CATEQUISTA', 'RESPONSAVEL']) expect(roles).not.toContain(r);
  });

  it('o token de integração só pode ser desligado pelo Administrador', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, PortalGestaoController.prototype.desconectarMp) as string[];
    expect(roles).toEqual(['ADMINISTRADOR']);
  });

  it('rotas públicas são públicas e a gestão não é', () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, PortalPublicoController)).toBe(true);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, PortalGestaoController)).toBeUndefined();
  });
});
