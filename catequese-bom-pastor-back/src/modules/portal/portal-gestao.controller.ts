import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { USER_ROLES } from '../../common/constants/user-roles';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  AlbumDto,
  AlbumPatchDto,
  DoacaoConfigDto,
  LegendaFotoDto,
  MusicaDto,
  MusicaPatchDto,
  OrdemFotosDto,
  ParceiroDto,
  ParceiroPatchDto,
  PeriodoMatriculaDto,
  ProdutoDto,
  ProdutoPatchDto,
} from './dto/portal.dto';
import { ArquivoImagem, MAX_IMAGEM, PortalConteudoService } from './portal-conteudo.service';
import { PortalPagamentosService } from './portal-pagamentos.service';

const UPLOAD = { limits: { fileSize: MAX_IMAGEM + 1, files: 1 } };

/** Gestão do Portal: somente Administrador e Coordenador. Secretaria, Catequista e Responsável recebem 403. */
@Controller('portal/gestao')
@Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR)
export class PortalGestaoController {
  constructor(
    private readonly conteudo: PortalConteudoService,
    private readonly pagamentos: PortalPagamentosService,
  ) {}

  @Get('resumo')
  resumo() {
    return this.pagamentos.resumoGestao();
  }

  // Matrícula por período
  @Get('matricula/periodo')
  periodo() {
    return this.conteudo.periodoGestao();
  }

  @Put('matricula/periodo')
  salvarPeriodo(@Body() dto: PeriodoMatriculaDto, @GetUser('id') usuarioId: bigint) {
    return this.conteudo.salvarPeriodo(dto, BigInt(usuarioId));
  }

  // Parceiros
  @Get('parceiros')
  parceiros() {
    return this.conteudo.listarParceiros();
  }

  @Post('parceiros')
  criarParceiro(@Body() dto: ParceiroDto) {
    return this.conteudo.criarParceiro(dto);
  }

  @Get('parceiros/:id')
  parceiro(@Param('id') id: string) {
    return this.conteudo.obterParceiro(id);
  }

  @Patch('parceiros/:id')
  atualizarParceiro(@Param('id') id: string, @Body() dto: ParceiroPatchDto) {
    return this.conteudo.atualizarParceiro(id, dto);
  }

  @Delete('parceiros/:id')
  removerParceiro(@Param('id') id: string) {
    return this.conteudo.removerParceiro(id);
  }

  @Post('parceiros/:id/logo')
  @UseInterceptors(FileInterceptor('arquivo', UPLOAD))
  logo(@Param('id') id: string, @UploadedFile() arquivo: ArquivoImagem) {
    return this.conteudo.enviarLogo(id, arquivo);
  }

  @Post('parceiros/:id/capa')
  @UseInterceptors(FileInterceptor('arquivo', UPLOAD))
  capa(@Param('id') id: string, @UploadedFile() arquivo: ArquivoImagem) {
    return this.conteudo.enviarCapa(id, arquivo);
  }

  @Delete('parceiros/:id/capa')
  removerCapa(@Param('id') id: string) {
    return this.conteudo.removerCapa(id);
  }

  @Get('parceiros/:id/mp/autorizacao')
  linkMp(@Param('id') id: string) {
    return this.pagamentos.linkAutorizacaoParceiro(id);
  }

  @Delete('parceiros/:id/mp')
  @Roles(USER_ROLES.ADMINISTRADOR)
  desconectarMp(@Param('id') id: string) {
    return this.pagamentos.desconectarParceiro(id);
  }

  // Produtos
  @Get('produtos')
  produtos(@Query('parceiroId') parceiroId?: string) {
    return this.conteudo.listarProdutos(parceiroId);
  }

  @Post('produtos')
  criarProduto(@Body() dto: ProdutoDto) {
    return this.conteudo.criarProduto(dto);
  }

  @Get('produtos/:id')
  produto(@Param('id') id: string) {
    return this.conteudo.obterProduto(id);
  }

  @Patch('produtos/:id')
  atualizarProduto(@Param('id') id: string, @Body() dto: ProdutoPatchDto) {
    return this.conteudo.atualizarProduto(id, dto);
  }

  @Delete('produtos/:id')
  removerProduto(@Param('id') id: string) {
    return this.conteudo.removerProduto(id);
  }

  @Post('produtos/:id/imagens')
  @UseInterceptors(FileInterceptor('arquivo', UPLOAD))
  imagemProduto(@Param('id') id: string, @UploadedFile() arquivo: ArquivoImagem) {
    return this.conteudo.enviarImagemProduto(id, arquivo);
  }

  @Delete('produtos/:id/imagens/:imagemId')
  removerImagemProduto(@Param('id') id: string, @Param('imagemId') imagemId: string) {
    return this.conteudo.removerImagemProduto(id, imagemId);
  }

  // Galeria
  @Get('albuns')
  albuns() {
    return this.conteudo.listarAlbuns();
  }

  @Post('albuns')
  criarAlbum(@Body() dto: AlbumDto) {
    return this.conteudo.criarAlbum(dto);
  }

  @Get('albuns/:id')
  album(@Param('id') id: string) {
    return this.conteudo.obterAlbum(id);
  }

  @Patch('albuns/:id')
  atualizarAlbum(@Param('id') id: string, @Body() dto: AlbumPatchDto) {
    return this.conteudo.atualizarAlbum(id, dto);
  }

  @Patch('albuns/:id/publicar')
  publicarAlbum(@Param('id') id: string) {
    return this.conteudo.publicarAlbum(id);
  }

  @Patch('albuns/:id/ocultar')
  ocultarAlbum(@Param('id') id: string) {
    return this.conteudo.ocultarAlbum(id);
  }

  @Delete('albuns/:id')
  removerAlbum(@Param('id') id: string) {
    return this.conteudo.removerAlbum(id);
  }

  @Post('albuns/:id/fotos')
  @UseInterceptors(FilesInterceptor('arquivos', 20, { limits: { fileSize: MAX_IMAGEM + 1, files: 20 } }))
  fotos(@Param('id') id: string, @UploadedFiles() arquivos: ArquivoImagem[]) {
    return this.conteudo.enviarFotos(id, arquivos);
  }

  @Put('albuns/:id/fotos/ordem')
  ordenar(@Param('id') id: string, @Body() dto: OrdemFotosDto) {
    return this.conteudo.ordenarFotos(id, dto.ids);
  }

  @Patch('albuns/:id/fotos/:fotoId')
  legenda(@Param('id') id: string, @Param('fotoId') fotoId: string, @Body() dto: LegendaFotoDto) {
    return this.conteudo.legendaFoto(id, fotoId, dto.legenda);
  }

  @Delete('albuns/:id/fotos/:fotoId')
  removerFoto(@Param('id') id: string, @Param('fotoId') fotoId: string) {
    return this.conteudo.removerFoto(id, fotoId);
  }

  // Músicas
  @Get('musicas')
  musicas() {
    return this.conteudo.listarMusicas();
  }

  @Post('musicas')
  criarMusica(@Body() dto: MusicaDto) {
    return this.conteudo.criarMusica(dto);
  }

  @Patch('musicas/:id')
  atualizarMusica(@Param('id') id: string, @Body() dto: MusicaPatchDto) {
    return this.conteudo.atualizarMusica(id, dto);
  }

  @Delete('musicas/:id')
  removerMusica(@Param('id') id: string) {
    return this.conteudo.removerMusica(id);
  }

  // Doações
  @Get('doacoes/configuracao')
  doacaoConfig() {
    return this.pagamentos.doacaoGestaoConfig();
  }

  @Put('doacoes/configuracao')
  salvarDoacaoConfig(@Body() dto: DoacaoConfigDto, @GetUser('id') usuarioId: bigint, @GetUser('role') role: string) {
    return this.pagamentos.salvarDoacaoConfig(dto, BigInt(usuarioId), role === USER_ROLES.ADMINISTRADOR);
  }

  // Financeiro
  @Get('financeiro/vendas')
  financeiroVendas(@Query('de') de?: string, @Query('ate') ate?: string) {
    return this.pagamentos.financeiroVendas(de, ate);
  }

  @Get('financeiro/doacoes')
  financeiroDoacoes(@Query('de') de?: string, @Query('ate') ate?: string) {
    return this.pagamentos.financeiroDoacoes(de, ate);
  }
}
