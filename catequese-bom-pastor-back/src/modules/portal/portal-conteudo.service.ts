import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { parseId } from '../../common/utils/parse-id';
import { situacaoPeriodo } from './periodo';
import { extrairYoutubeId, youtubeEmbedUrl, youtubeWatchUrl } from './youtube.util';
import {
  AlbumDto,
  AlbumPatchDto,
  MusicaDto,
  MusicaPatchDto,
  ParceiroDto,
  ParceiroPatchDto,
  PeriodoMatriculaDto,
  ProdutoDto,
  ProdutoPatchDto,
} from './dto/portal.dto';

export interface ArquivoImagem {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

export const TIPOS_IMAGEM = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGEM = 8 * 1024 * 1024;

const assinaturasImagem: Array<[string, number[]]> = [
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47]],
  ['image/webp', [0x52, 0x49, 0x46, 0x46]],
];

/** Confere tipo declarado, tamanho e os primeiros bytes (não confia só no mimetype enviado pelo navegador). */
export function validarImagem(arquivo: ArquivoImagem | undefined): ArquivoImagem {
  if (!arquivo) throw new BadRequestException('Envie uma imagem.');
  if (!TIPOS_IMAGEM.includes(arquivo.mimetype)) throw new BadRequestException('Use imagens JPEG, PNG ou WebP.');
  if (arquivo.size > MAX_IMAGEM) throw new BadRequestException('Cada imagem pode ter no máximo 8 MB.');
  const assinatura = assinaturasImagem.find(([tipo]) => tipo === arquivo.mimetype)?.[1] ?? [];
  if (!assinatura.every((byte, i) => arquivo.buffer[i] === byte)) {
    throw new BadRequestException('O conteúdo do arquivo não corresponde a uma imagem válida.');
  }
  return arquivo;
}

const inicio = (v?: string | null) => (v ? new Date(v) : null);

@Injectable()
export class PortalConteudoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
  ) {}

  private async url(chave: string | null | undefined): Promise<string | null> {
    if (!chave) return null;
    try {
      return await this.storage.getPrivateFileUrl(chave);
    } catch {
      return null;
    }
  }

  // ---------------- Período de matrícula ----------------
  async periodoPublico() {
    const cfg = await this.prisma.matriculaPeriodo.findUnique({ where: { id: 1 } });
    const situacao = situacaoPeriodo(cfg);
    return {
      situacao,
      aberta: situacao === 'ABERTO',
      dataAbertura: cfg?.dataAbertura ?? null,
      dataEncerramento: cfg?.dataEncerramento ?? null,
      orientacoes: situacao === 'ABERTO' ? (cfg?.orientacoes ?? null) : null,
      mensagemEncerramento: situacao === 'ABERTO' ? null : (cfg?.mensagemEncerramento ?? null),
    };
  }

  async periodoGestao() {
    const cfg = await this.prisma.matriculaPeriodo.findUnique({ where: { id: 1 } });
    return {
      ...(await this.periodoPublico()),
      ativo: cfg?.ativo ?? false,
      orientacoes: cfg?.orientacoes ?? null,
      mensagemEncerramento: cfg?.mensagemEncerramento ?? null,
    };
  }

  async salvarPeriodo(dto: PeriodoMatriculaDto, usuarioId: bigint) {
    const abertura = inicio(dto.dataAbertura);
    const encerramento = inicio(dto.dataEncerramento);
    if (abertura && encerramento && encerramento < abertura) {
      throw new BadRequestException('A data de encerramento não pode ser anterior à abertura.');
    }
    const dados = {
      ativo: dto.ativo,
      dataAbertura: abertura,
      dataEncerramento: encerramento,
      orientacoes: dto.orientacoes?.trim() || null,
      mensagemEncerramento: dto.mensagemEncerramento?.trim() || null,
      atualizadoEm: new Date(),
      atualizadoPor: usuarioId,
    };
    await this.prisma.matriculaPeriodo.upsert({ where: { id: 1 }, create: { id: 1, ...dados }, update: dados });
    return this.periodoGestao();
  }

  // ---------------- Parceiros e produtos ----------------
  private async parceiroDto<T extends { logoChave: string | null; capaChave?: string | null }>(p: T) {
    const { logoChave, capaChave, ...resto } = p;
    return { ...resto, logoUrl: await this.url(logoChave), capaUrl: await this.url(capaChave) };
  }

  private async produtoDto<T extends { imagens: Array<{ id: bigint; chave: string; ordem: number }> }>(p: T) {
    const imagens = await Promise.all(
      p.imagens.map(async (i) => ({ id: i.id, ordem: i.ordem, url: await this.url(i.chave) })),
    );
    return { ...p, imagens };
  }

  async parceirosPublicos() {
    const lista = await this.prisma.parceiro.findMany({
      where: { ativo: true },
      orderBy: [{ destaque: 'desc' }, { nome: 'asc' }],
      select: {
        id: true,
        nome: true,
        descricao: true,
        site: true,
        logoChave: true,
        capaChave: true,
        destaque: true,
        criadoEm: true,
        _count: { select: { produtos: { where: { publicado: true, disponivel: true } } } },
      },
    });
    const limiteNovo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return Promise.all(
      lista.map(async ({ criadoEm, ...p }) => ({
        ...(await this.parceiroDto(p)),
        novo: criadoEm.getTime() >= limiteNovo,
      })),
    );
  }

  async parceiroPublico(id: string) {
    const parceiro = await this.prisma.parceiro.findFirst({
      where: { id: parseId(id), ativo: true },
      select: {
        id: true,
        nome: true,
        descricao: true,
        contato: true,
        site: true,
        logoChave: true,
        capaChave: true,
        destaque: true,
      },
    });
    if (!parceiro) throw new NotFoundException('Parceiro não encontrado.');
    const produtos = await this.prisma.produtoParceiro.findMany({
      where: { parceiroId: parceiro.id, publicado: true, disponivel: true },
      orderBy: { nome: 'asc' },
      select: {
        id: true,
        nome: true,
        descricao: true,
        precoCentavos: true,
        moeda: true,
        imagens: { orderBy: { ordem: 'asc' }, select: { id: true, chave: true, ordem: true } },
      },
    });
    return {
      ...(await this.parceiroDto(parceiro)),
      produtos: await Promise.all(produtos.map((p) => this.produtoDto(p))),
    };
  }

  async produtoPublico(id: string) {
    const produto = await this.prisma.produtoParceiro.findFirst({
      where: { id: parseId(id), publicado: true, disponivel: true, parceiro: { ativo: true } },
      select: {
        id: true,
        nome: true,
        descricao: true,
        precoCentavos: true,
        moeda: true,
        parceiro: { select: { id: true, nome: true, logoChave: true, site: true } },
        imagens: { orderBy: { ordem: 'asc' }, select: { id: true, chave: true, ordem: true } },
      },
    });
    if (!produto) throw new NotFoundException('Produto não encontrado.');
    const { parceiro, ...resto } = produto;
    return { ...(await this.produtoDto(resto)), parceiro: await this.parceiroDto(parceiro) };
  }

  async listarParceiros() {
    const lista = await this.prisma.parceiro.findMany({
      orderBy: [{ ativo: 'desc' }, { nome: 'asc' }],
      include: { credencialMp: { select: { parceiroId: true } }, _count: { select: { produtos: true, vendas: true } } },
    });
    return Promise.all(lista.map(({ credencialMp, ...p }) => this.parceiroDto({ ...p, mpConectado: !!credencialMp })));
  }

  async obterParceiro(id: string) {
    const p = await this.prisma.parceiro.findUnique({
      where: { id: parseId(id) },
      include: { credencialMp: { select: { parceiroId: true } }, _count: { select: { produtos: true, vendas: true } } },
    });
    if (!p) throw new NotFoundException('Parceiro não encontrado.');
    const { credencialMp, ...resto } = p;
    return this.parceiroDto({ ...resto, mpConectado: !!credencialMp });
  }

  criarParceiro(dto: ParceiroDto) {
    return this.prisma.parceiro.create({ data: { ...dto, nome: dto.nome.trim() } });
  }

  async atualizarParceiro(id: string, dto: ParceiroPatchDto) {
    await this.obterParceiro(id);
    return this.prisma.parceiro.update({ where: { id: parseId(id) }, data: { ...dto, atualizadoEm: new Date() } });
  }

  async enviarLogo(id: string, arquivo: ArquivoImagem | undefined) {
    const img = validarImagem(arquivo);
    const parceiro = await this.prisma.parceiro.findUnique({ where: { id: parseId(id) } });
    if (!parceiro) throw new NotFoundException('Parceiro não encontrado.');
    const chave = await this.storage.uploadPrivateBufferDocument(img.buffer, img.mimetype, 'portal/parceiros', 'logo');
    await this.prisma.parceiro.update({
      where: { id: parceiro.id },
      data: { logoChave: chave, atualizadoEm: new Date() },
    });
    if (parceiro.logoChave) await this.storage.deleteObject(parceiro.logoChave).catch(() => undefined);
    return { logoUrl: await this.url(chave) };
  }

  async enviarCapa(id: string, arquivo: ArquivoImagem | undefined) {
    const img = validarImagem(arquivo);
    const parceiro = await this.prisma.parceiro.findUnique({ where: { id: parseId(id) } });
    if (!parceiro) throw new NotFoundException('Parceiro não encontrado.');
    const chave = await this.storage.uploadPrivateBufferDocument(img.buffer, img.mimetype, 'portal/parceiros', 'capa');
    await this.prisma.parceiro.update({
      where: { id: parceiro.id },
      data: { capaChave: chave, atualizadoEm: new Date() },
    });
    if (parceiro.capaChave) await this.storage.deleteObject(parceiro.capaChave).catch(() => undefined);
    return { capaUrl: await this.url(chave) };
  }

  async removerCapa(id: string) {
    const parceiro = await this.prisma.parceiro.findUnique({ where: { id: parseId(id) } });
    if (!parceiro) throw new NotFoundException('Parceiro não encontrado.');
    if (parceiro.capaChave) {
      await this.prisma.parceiro.update({
        where: { id: parceiro.id },
        data: { capaChave: null, atualizadoEm: new Date() },
      });
      await this.storage.deleteObject(parceiro.capaChave).catch(() => undefined);
    }
    return { capaUrl: null };
  }

  async removerParceiro(id: string) {
    const pid = parseId(id);
    const parceiro = await this.prisma.parceiro.findUnique({
      where: { id: pid },
      include: { _count: { select: { produtos: true, vendas: true } } },
    });
    if (!parceiro) throw new NotFoundException('Parceiro não encontrado.');
    if (parceiro._count.vendas > 0 || parceiro._count.produtos > 0) {
      throw new ConflictException(
        'Parceiro com produtos ou vendas não pode ser removido. Desative-o para ocultá-lo do portal.',
      );
    }
    await this.prisma.parceiro.delete({ where: { id: pid } });
    if (parceiro.logoChave) await this.storage.deleteObject(parceiro.logoChave).catch(() => undefined);
    if (parceiro.capaChave) await this.storage.deleteObject(parceiro.capaChave).catch(() => undefined);
    return { removido: true };
  }

  async listarProdutos(parceiroId?: string) {
    const lista = await this.prisma.produtoParceiro.findMany({
      where: parceiroId ? { parceiroId: parseId(parceiroId) } : undefined,
      orderBy: [{ parceiroId: 'asc' }, { nome: 'asc' }],
      include: {
        parceiro: { select: { id: true, nome: true } },
        imagens: { orderBy: { ordem: 'asc' } },
        _count: { select: { vendas: true } },
      },
    });
    return Promise.all(lista.map((p) => this.produtoDto(p)));
  }

  async obterProduto(id: string) {
    const p = await this.prisma.produtoParceiro.findUnique({
      where: { id: parseId(id) },
      include: {
        parceiro: { select: { id: true, nome: true } },
        imagens: { orderBy: { ordem: 'asc' } },
        _count: { select: { vendas: true } },
      },
    });
    if (!p) throw new NotFoundException('Produto não encontrado.');
    return this.produtoDto(p);
  }

  async criarProduto(dto: ProdutoDto) {
    const parceiro = await this.prisma.parceiro.findUnique({ where: { id: parseId(dto.parceiroId) } });
    if (!parceiro) throw new NotFoundException('Parceiro não encontrado.');
    return this.prisma.produtoParceiro.create({
      data: {
        parceiroId: parceiro.id,
        nome: dto.nome.trim(),
        descricao: dto.descricao,
        precoCentavos: dto.precoCentavos,
        disponivel: dto.disponivel ?? true,
        publicado: dto.publicado ?? false,
      },
    });
  }

  async atualizarProduto(id: string, dto: ProdutoPatchDto) {
    await this.obterProduto(id);
    return this.prisma.produtoParceiro.update({
      where: { id: parseId(id) },
      data: { ...dto, atualizadoEm: new Date() },
    });
  }

  async enviarImagemProduto(id: string, arquivo: ArquivoImagem | undefined) {
    const img = validarImagem(arquivo);
    const produto = await this.prisma.produtoParceiro.findUnique({
      where: { id: parseId(id) },
      include: { _count: { select: { imagens: true } } },
    });
    if (!produto) throw new NotFoundException('Produto não encontrado.');
    if (produto._count.imagens >= 6) throw new BadRequestException('Cada produto aceita até 6 imagens.');
    const chave = await this.storage.uploadPrivateBufferDocument(
      img.buffer,
      img.mimetype,
      'portal/produtos',
      'produto',
    );
    const criada = await this.prisma.produtoParceiroImagem.create({
      data: { produtoId: produto.id, chave, ordem: produto._count.imagens },
    });
    return { id: criada.id, url: await this.url(chave) };
  }

  async removerImagemProduto(id: string, imagemId: string) {
    const img = await this.prisma.produtoParceiroImagem.findFirst({
      where: { id: parseId(imagemId), produtoId: parseId(id) },
    });
    if (!img) throw new NotFoundException('Imagem não encontrada.');
    await this.prisma.produtoParceiroImagem.delete({ where: { id: img.id } });
    await this.storage.deleteObject(img.chave).catch(() => undefined);
    return { removida: true };
  }

  async removerProduto(id: string) {
    const pid = parseId(id);
    const produto = await this.prisma.produtoParceiro.findUnique({
      where: { id: pid },
      include: { imagens: true, _count: { select: { vendas: true } } },
    });
    if (!produto) throw new NotFoundException('Produto não encontrado.');
    if (produto._count.vendas > 0) {
      throw new ConflictException(
        'Produto com vendas registradas não pode ser removido. Oculte-o ou marque como indisponível.',
      );
    }
    await this.prisma.produtoParceiro.delete({ where: { id: pid } });
    await Promise.all(produto.imagens.map((i) => this.storage.deleteObject(i.chave).catch(() => undefined)));
    return { removido: true };
  }

  // ---------------- Galeria ----------------
  async albunsPublicos() {
    const albuns = await this.prisma.albumGaleria.findMany({
      where: { status: 'PUBLICADO' },
      orderBy: [{ dataEvento: 'desc' }, { publicadoEm: 'desc' }],
      select: {
        id: true,
        titulo: true,
        descricao: true,
        dataEvento: true,
        categoria: true,
        fotos: { orderBy: { ordem: 'asc' }, take: 1, select: { chave: true } },
        _count: { select: { fotos: true } },
      },
    });
    return Promise.all(
      albuns.map(async ({ fotos, _count, ...a }) => ({
        ...a,
        totalFotos: _count.fotos,
        capaUrl: await this.url(fotos[0]?.chave),
      })),
    );
  }

  async albumPublico(id: string) {
    const album = await this.prisma.albumGaleria.findFirst({
      where: { id: parseId(id), status: 'PUBLICADO' },
      select: {
        id: true,
        titulo: true,
        descricao: true,
        dataEvento: true,
        categoria: true,
        fotos: { orderBy: { ordem: 'asc' }, select: { id: true, chave: true, legenda: true } },
      },
    });
    if (!album) throw new NotFoundException('Álbum não encontrado.');
    const fotos = await Promise.all(
      album.fotos.map(async (f) => ({ id: f.id, legenda: f.legenda, url: await this.url(f.chave) })),
    );
    return { ...album, fotos };
  }

  async listarAlbuns() {
    const albuns = await this.prisma.albumGaleria.findMany({
      orderBy: { criadoEm: 'desc' },
      include: {
        fotos: { orderBy: { ordem: 'asc' }, take: 1, select: { chave: true } },
        _count: { select: { fotos: true } },
      },
    });
    return Promise.all(
      albuns.map(async ({ fotos, _count, ...a }) => ({
        ...a,
        totalFotos: _count.fotos,
        capaUrl: await this.url(fotos[0]?.chave),
      })),
    );
  }

  async obterAlbum(id: string) {
    const album = await this.prisma.albumGaleria.findUnique({
      where: { id: parseId(id) },
      include: { fotos: { orderBy: { ordem: 'asc' } } },
    });
    if (!album) throw new NotFoundException('Álbum não encontrado.');
    const fotos = await Promise.all(
      album.fotos.map(async (f) => ({ id: f.id, legenda: f.legenda, ordem: f.ordem, url: await this.url(f.chave) })),
    );
    return { ...album, fotos };
  }

  criarAlbum(dto: AlbumDto) {
    return this.prisma.albumGaleria.create({
      data: {
        titulo: dto.titulo.trim(),
        descricao: dto.descricao,
        dataEvento: inicio(dto.dataEvento),
        categoria: dto.categoria,
        autorizacaoImagem: dto.autorizacaoImagem ?? 'NAO_INFORMADA',
        autorizacaoObs: dto.autorizacaoObs,
        status: 'RASCUNHO',
      },
    });
  }

  async atualizarAlbum(id: string, dto: AlbumPatchDto) {
    const album = await this.obterAlbum(id);
    const { dataEvento, ...resto } = dto;
    if (album.status === 'PUBLICADO' && dto.autorizacaoImagem === 'NAO_INFORMADA') {
      throw new BadRequestException('Oculte o álbum antes de remover a autorização de uso de imagem.');
    }
    return this.prisma.albumGaleria.update({
      where: { id: album.id },
      data: {
        ...resto,
        ...(dataEvento !== undefined ? { dataEvento: inicio(dataEvento) } : {}),
        atualizadoEm: new Date(),
      },
    });
  }

  async publicarAlbum(id: string) {
    const album = await this.obterAlbum(id);
    if (album.autorizacaoImagem === 'NAO_INFORMADA') {
      throw new BadRequestException('Informe a autorização de uso de imagem antes de publicar o álbum.');
    }
    if (album.fotos.length === 0) throw new BadRequestException('Adicione ao menos uma foto antes de publicar.');
    return this.prisma.albumGaleria.update({
      where: { id: album.id },
      data: { status: 'PUBLICADO', publicadoEm: new Date(), atualizadoEm: new Date() },
    });
  }

  async ocultarAlbum(id: string) {
    const album = await this.obterAlbum(id);
    return this.prisma.albumGaleria.update({
      where: { id: album.id },
      data: { status: 'RASCUNHO', atualizadoEm: new Date() },
    });
  }

  async enviarFotos(id: string, arquivos: ArquivoImagem[] | undefined) {
    if (!arquivos?.length) throw new BadRequestException('Envie ao menos uma imagem.');
    arquivos.forEach(validarImagem);
    const album = await this.prisma.albumGaleria.findUnique({
      where: { id: parseId(id) },
      include: { _count: { select: { fotos: true } } },
    });
    if (!album) throw new NotFoundException('Álbum não encontrado.');
    if (album._count.fotos + arquivos.length > 200) throw new BadRequestException('Cada álbum aceita até 200 fotos.');
    const criadas: Array<{ id: bigint; url: string | null }> = [];
    for (const [i, a] of arquivos.entries()) {
      const chave = await this.storage.uploadPrivateBufferDocument(a.buffer, a.mimetype, 'portal/galeria', 'foto');
      const foto = await this.prisma.fotoAlbum.create({
        data: { albumId: album.id, chave, ordem: album._count.fotos + i },
      });
      criadas.push({ id: foto.id, url: await this.url(chave) });
    }
    return criadas;
  }

  async legendaFoto(id: string, fotoId: string, legenda?: string) {
    const foto = await this.prisma.fotoAlbum.findFirst({ where: { id: parseId(fotoId), albumId: parseId(id) } });
    if (!foto) throw new NotFoundException('Foto não encontrada.');
    await this.prisma.fotoAlbum.update({ where: { id: foto.id }, data: { legenda: legenda?.trim() || null } });
    return { atualizada: true };
  }

  async ordenarFotos(id: string, ids: string[]) {
    const albumId = parseId(id);
    const existentes = await this.prisma.fotoAlbum.findMany({ where: { albumId }, select: { id: true } });
    const conjunto = new Set(existentes.map((f) => f.id.toString()));
    if (ids.length !== conjunto.size || ids.some((i) => !conjunto.has(i))) {
      throw new BadRequestException('A lista de fotos deve conter exatamente as fotos do álbum.');
    }
    await this.prisma.$transaction(
      ids.map((fid, ordem) => this.prisma.fotoAlbum.update({ where: { id: BigInt(fid) }, data: { ordem } })),
    );
    return { ordenadas: true };
  }

  async removerFoto(id: string, fotoId: string) {
    const album = await this.obterAlbum(id);
    const foto = await this.prisma.fotoAlbum.findFirst({ where: { id: parseId(fotoId), albumId: album.id } });
    if (!foto) throw new NotFoundException('Foto não encontrada.');
    if (album.status === 'PUBLICADO' && album.fotos.length <= 1) {
      throw new BadRequestException('Oculte o álbum antes de remover a última foto.');
    }
    await this.prisma.fotoAlbum.delete({ where: { id: foto.id } });
    await this.storage.deleteObject(foto.chave).catch(() => undefined);
    return { removida: true };
  }

  async removerAlbum(id: string) {
    const album = await this.prisma.albumGaleria.findUnique({ where: { id: parseId(id) }, include: { fotos: true } });
    if (!album) throw new NotFoundException('Álbum não encontrado.');
    await this.prisma.albumGaleria.delete({ where: { id: album.id } });
    await Promise.all(album.fotos.map((f) => this.storage.deleteObject(f.chave).catch(() => undefined)));
    return { removido: true };
  }

  // ---------------- Músicas ----------------
  private musicaDto(m: {
    id: bigint;
    titulo: string;
    artista: string;
    tema: string | null;
    descricao: string | null;
    youtubeId: string;
    publicada?: boolean;
    etapas: Array<{ etapa: { id: bigint; nome: string } }>;
  }) {
    const { youtubeId, etapas, ...resto } = m;
    return {
      ...resto,
      youtubeId,
      embedUrl: youtubeEmbedUrl(youtubeId),
      youtubeUrl: youtubeWatchUrl(youtubeId),
      etapas: etapas.map((e) => e.etapa),
    };
  }

  async musicasPublicas(filtros: { etapaId?: string; q?: string }) {
    const where: Prisma.MusicaPortalWhereInput = { publicada: true };
    if (filtros.etapaId) where.etapas = { some: { etapaId: parseId(filtros.etapaId) } };
    if (filtros.q?.trim()) {
      const q = filtros.q.trim();
      where.OR = [
        { titulo: { contains: q, mode: 'insensitive' } },
        { artista: { contains: q, mode: 'insensitive' } },
        { tema: { contains: q, mode: 'insensitive' } },
      ];
    }
    const lista = await this.prisma.musicaPortal.findMany({
      where,
      orderBy: [{ titulo: 'asc' }],
      include: { etapas: { include: { etapa: { select: { id: true, nome: true } } } } },
    });
    return lista.map((m) => this.musicaDto(m));
  }

  async listarMusicas() {
    const lista = await this.prisma.musicaPortal.findMany({
      orderBy: { titulo: 'asc' },
      include: { etapas: { include: { etapa: { select: { id: true, nome: true } } } } },
    });
    return lista.map((m) => this.musicaDto(m));
  }

  private idYoutubeOuErro(entrada: string): string {
    const id = extrairYoutubeId(entrada);
    if (!id)
      throw new BadRequestException('Informe um link oficial do YouTube (youtube.com ou youtu.be) ou o ID do vídeo.');
    return id;
  }

  private async etapasValidas(ids: string[] | undefined): Promise<bigint[]> {
    const lista = [...new Set((ids ?? []).map((i) => parseId(i)))];
    if (lista.length) {
      const total = await this.prisma.etapaCatequetica.count({ where: { id: { in: lista } } });
      if (total !== lista.length) throw new BadRequestException('Etapa inexistente.');
    }
    return lista;
  }

  async criarMusica(dto: MusicaDto) {
    const youtubeId = this.idYoutubeOuErro(dto.youtube);
    const etapas = await this.etapasValidas(dto.etapaIds);
    const m = await this.prisma.musicaPortal.create({
      data: {
        titulo: dto.titulo.trim(),
        artista: dto.artista.trim(),
        tema: dto.tema,
        descricao: dto.descricao,
        youtubeId,
        publicada: dto.publicada ?? false,
        etapas: { create: etapas.map((etapaId) => ({ etapaId })) },
      },
      include: { etapas: { include: { etapa: { select: { id: true, nome: true } } } } },
    });
    return this.musicaDto(m);
  }

  async atualizarMusica(id: string, dto: MusicaPatchDto) {
    const mid = parseId(id);
    if (!(await this.prisma.musicaPortal.findUnique({ where: { id: mid } })))
      throw new NotFoundException('Música não encontrada.');
    const { youtube, etapaIds, ...resto } = dto;
    const etapas = etapaIds ? await this.etapasValidas(etapaIds) : null;
    const m = await this.prisma.musicaPortal.update({
      where: { id: mid },
      data: {
        ...resto,
        ...(youtube !== undefined ? { youtubeId: this.idYoutubeOuErro(youtube) } : {}),
        ...(etapas ? { etapas: { deleteMany: {}, create: etapas.map((etapaId) => ({ etapaId })) } } : {}),
        atualizadoEm: new Date(),
      },
      include: { etapas: { include: { etapa: { select: { id: true, nome: true } } } } },
    });
    return this.musicaDto(m);
  }

  async removerMusica(id: string) {
    const mid = parseId(id);
    if (!(await this.prisma.musicaPortal.findUnique({ where: { id: mid } })))
      throw new NotFoundException('Música não encontrada.');
    await this.prisma.musicaPortal.delete({ where: { id: mid } });
    return { removida: true };
  }

  async etapasPublicas() {
    return this.prisma.etapaCatequetica.findMany({
      where: { ativa: true },
      orderBy: { ordem: 'asc' },
      select: { id: true, nome: true },
    });
  }
}
