import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { Public } from '../auth/decorators/public.decorator';
import { CompraDto, DoacaoDto } from './dto/portal.dto';
import { PortalConteudoService } from './portal-conteudo.service';
import { OrigemPagamento, PortalPagamentosService } from './portal-pagamentos.service';
import { urlFrontPublica } from './portal.config';

/** Conteúdo e fluxos públicos do portal (sem login). Nada aqui expõe credenciais, arquivos privados ou rascunhos. */
@Controller('portal')
@Public()
export class PortalPublicoController {
  constructor(
    private readonly conteudo: PortalConteudoService,
    private readonly pagamentos: PortalPagamentosService,
    private readonly config: ConfigService,
  ) {}

  @Get('matricula/periodo')
  periodo() {
    return this.conteudo.periodoPublico();
  }

  @Get('parceiros')
  parceiros() {
    return this.conteudo.parceirosPublicos();
  }

  @Get('parceiros/:id')
  parceiro(@Param('id') id: string) {
    return this.conteudo.parceiroPublico(id);
  }

  @Get('produtos/:id')
  produto(@Param('id') id: string) {
    return this.conteudo.produtoPublico(id);
  }

  @Get('pagamentos/status')
  statusPagamentos() {
    return this.pagamentos.statusCheckout();
  }

  @Post('produtos/:id/comprar')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  comprar(@Param('id') id: string, @Body() dto: CompraDto) {
    return this.pagamentos.iniciarCompra(id, dto);
  }

  @Get('doacoes/config')
  doacaoConfig() {
    return this.pagamentos.doacaoPublica();
  }

  @Post('doacoes')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  doar(@Body() dto: DoacaoDto) {
    return this.pagamentos.iniciarDoacao(dto);
  }

  @Get('pagamentos/:origem/:ref')
  statusDoPagamento(@Param('origem') origem: string, @Param('ref') ref: string) {
    return this.pagamentos.statusPublico(this.origem(origem), ref);
  }

  /** Confirma consultando o Mercado Pago; o retorno do navegador sozinho nunca aprova um pagamento. */
  @Post('pagamentos/:origem/:ref/verificar')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  verificar(@Param('origem') origem: string, @Param('ref') ref: string) {
    return this.pagamentos.sincronizar(this.origem(origem), ref);
  }

  @Get('galeria')
  albuns() {
    return this.conteudo.albunsPublicos();
  }

  @Get('galeria/:id')
  album(@Param('id') id: string) {
    return this.conteudo.albumPublico(id);
  }

  @Get('musicas')
  musicas(@Query('etapaId') etapaId?: string, @Query('q') q?: string) {
    return this.conteudo.musicasPublicas({ etapaId, q });
  }

  @Get('etapas')
  etapas() {
    return this.conteudo.etapasPublicas();
  }

  @Post('mp/webhook')
  @HttpCode(200)
  async webhook(
    @Query() query: Record<string, string>,
    @Headers('x-signature') xSignature?: string,
    @Headers('x-request-id') xRequestId?: string,
  ) {
    const origem = this.origem(query.origem);
    const r = await this.pagamentos.receberNotificacao({
      origem,
      parceiroId: query.parceiro,
      dataId: query['data.id'],
      xSignature,
      xRequestId,
    });
    return { recebido: true, duplicado: !!r.duplicado };
  }

  @Get('mp/oauth/callback')
  async callbackOAuth(@Query('code') code: string, @Query('state') state: string, @Res() res: Response) {
    const base = urlFrontPublica(this.config);
    try {
      await this.pagamentos.concluirOAuth(code, state);
      return res.redirect(`${base}/gestao-portal/parceiros?mp=conectado`);
    } catch {
      return res.redirect(`${base}/gestao-portal/parceiros?mp=erro`);
    }
  }

  private origem(valor: string): OrigemPagamento {
    return valor === 'doacao' ? 'doacao' : 'venda';
  }
}
