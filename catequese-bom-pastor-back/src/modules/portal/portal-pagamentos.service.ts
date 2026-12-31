import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, StatusPagamentoPortal } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { parseId } from '../../common/utils/parse-id';
import { CompraDto, DoacaoConfigDto, DoacaoDto } from './dto/portal.dto';
import { MercadoPagoClient, PagamentoMp } from './mercado-pago.client';
import { checkoutAtivo, urlApiPublica, urlFrontPublica } from './portal.config';
import {
  assinarState,
  assinaturaMpValida,
  cifrar,
  decifrar,
  lerState,
  mapearStatusMp,
  transicaoPermitida,
} from './pagamento.util';

export type OrigemPagamento = 'venda' | 'doacao';

export interface NotificacaoMp {
  origem: OrigemPagamento;
  parceiroId?: string;
  dataId?: string;
  xSignature?: string;
  xRequestId?: string;
}

const JANELA_COMPRA_MS = 10 * 60 * 1000;
const STATUS_ABERTOS: StatusPagamentoPortal[] = ['CRIADO', 'PENDENTE'];

interface Registro {
  id: bigint;
  status: StatusPagamentoPortal;
  valorCentavos: number;
  moeda: string;
  mpPaymentId: string | null;
  parceiroId?: bigint;
}

@Injectable()
export class PortalPagamentosService {
  private readonly logger = new Logger(PortalPagamentosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly mp: MercadoPagoClient,
  ) {}

  private get chaveCripto() {
    return this.config.get<string>('PORTAL_CRYPTO_KEY');
  }

  statusCheckout() {
    return { ativo: checkoutAtivo(this.config) };
  }

  private exigirCheckoutAtivo() {
    if (!checkoutAtivo(this.config)) {
      throw new ServiceUnavailableException('Os pagamentos online ainda não estão disponíveis.');
    }
  }

  private urlNotificacao(origem: OrigemPagamento, parceiroId?: bigint) {
    const base = `${urlApiPublica(this.config)}/api/portal/mp/webhook?origem=${origem}`;
    return parceiroId ? `${base}&parceiro=${parceiroId}` : base;
  }

  private backUrls(caminho: string) {
    const base = `${urlFrontPublica(this.config)}${caminho}`;
    return { success: base, failure: base, pending: base };
  }

  // ---------------- Compra de produto de parceiro ----------------
  async iniciarCompra(produtoId: string, dto: CompraDto) {
    this.exigirCheckoutAtivo();
    const produto = await this.prisma.produtoParceiro.findFirst({
      where: { id: parseId(produtoId), publicado: true, disponivel: true, parceiro: { ativo: true } },
      include: { parceiro: { include: { credencialMp: true } } },
    });
    if (!produto) throw new NotFoundException('Produto não encontrado ou indisponível.');
    const credencial = produto.parceiro.credencialMp;
    if (!credencial) throw new ServiceUnavailableException('Este parceiro ainda não habilitou o recebimento online.');

    const email = dto.email.trim().toLowerCase();
    const janela = Math.floor(Date.now() / JANELA_COMPRA_MS);
    const idempotencyKey = createHash('sha256').update(`venda|${produto.id}|${email}|${janela}`).digest('hex');
    const token = decifrar(credencial.accessTokenCifrado, this.chaveCripto);

    // Proteção contra clique duplo / reenvio: a mesma compra aberta na janela reaproveita o registro.
    const existente = await this.prisma.vendaParceiro.findUnique({ where: { idempotencyKey } });
    if (existente) {
      if (!STATUS_ABERTOS.includes(existente.status) || !existente.mpPreferenceId) {
        throw new ConflictException('Já existe uma compra recente deste produto para este e-mail.');
      }
      return {
        externalReference: existente.externalReference,
        status: existente.status,
        ...(await this.reabrirPreferencia(token, existente.mpPreferenceId)),
      };
    }

    const venda = await this.prisma.vendaParceiro.create({
      data: {
        produtoId: produto.id,
        parceiroId: produto.parceiroId,
        compradorNome: dto.nome.trim(),
        compradorEmail: email,
        valorCentavos: produto.precoCentavos, // sempre o preço cadastrado, nunca o do navegador
        moeda: produto.moeda,
        externalReference: randomUUID(),
        idempotencyKey,
      },
    });
    const pref = await this.mp.criarPreferencia(token, {
      titulo: produto.nome,
      valorCentavos: venda.valorCentavos,
      externalReference: venda.externalReference,
      emailComprador: email,
      notificationUrl: this.urlNotificacao('venda', produto.parceiroId),
      backUrls: this.backUrls(`/pagamento/resultado?origem=venda&ref=${venda.externalReference}`),
    });
    await this.prisma.vendaParceiro.update({
      where: { id: venda.id },
      data: { mpPreferenceId: pref.id, status: 'PENDENTE', atualizadoEm: new Date() },
    });
    return { externalReference: venda.externalReference, status: 'PENDENTE' as const, checkoutUrl: pref.init_point };
  }

  private async reabrirPreferencia(_token: string, preferenceId: string) {
    // O link do checkout é reconstruído a partir da preferência já criada para este mesmo registro.
    return {
      checkoutUrl: `https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=${encodeURIComponent(preferenceId)}`,
    };
  }

  // ---------------- Doações ----------------
  private async configuracaoDoacao() {
    return this.prisma.doacaoConfiguracao.findUnique({ where: { id: 1 } });
  }

  async doacaoPublica() {
    const cfg = await this.configuracaoDoacao();
    const pronta = !!cfg?.ativa && !!cfg.accessTokenCifrado && checkoutAtivo(this.config);
    return {
      disponivel: pronta,
      finalidade: cfg?.finalidade ?? null,
      recebedor: cfg?.recebedor ?? null,
      valoresSugeridos: cfg?.valoresSugeridos?.length ? cfg.valoresSugeridos : [1000, 2500, 5000, 10000],
    };
  }

  async doacaoGestaoConfig() {
    const cfg = await this.configuracaoDoacao();
    return {
      ativa: cfg?.ativa ?? false,
      finalidade: cfg?.finalidade ?? null,
      recebedor: cfg?.recebedor ?? null,
      valoresSugeridos: cfg?.valoresSugeridos ?? [],
      contaMpConfigurada: !!cfg?.accessTokenCifrado,
      checkoutAtivo: checkoutAtivo(this.config),
    };
  }

  /** `podeIntegrar` = Administrador. O token só entra por aqui, é cifrado e nunca volta em nenhuma resposta. */
  async salvarDoacaoConfig(dto: DoacaoConfigDto, usuarioId: bigint, podeIntegrar: boolean) {
    if (dto.accessToken !== undefined && !podeIntegrar) {
      throw new UnauthorizedException('Apenas o Administrador configura a conta de recebimento.');
    }
    const dados: Prisma.DoacaoConfiguracaoUncheckedUpdateInput = {
      ...(dto.ativa !== undefined ? { ativa: dto.ativa } : {}),
      ...(dto.finalidade !== undefined ? { finalidade: dto.finalidade.trim() || null } : {}),
      ...(dto.recebedor !== undefined ? { recebedor: dto.recebedor.trim() || null } : {}),
      ...(dto.valoresSugeridos !== undefined ? { valoresSugeridos: dto.valoresSugeridos } : {}),
      ...(dto.accessToken !== undefined ? { accessTokenCifrado: cifrar(dto.accessToken, this.chaveCripto) } : {}),
      atualizadoEm: new Date(),
      atualizadoPor: usuarioId,
    };
    const atual = await this.configuracaoDoacao();
    if (dto.ativa && !(atual?.accessTokenCifrado || dto.accessToken)) {
      throw new BadRequestException('Configure a conta Mercado Pago da catequese antes de ativar as doações.');
    }
    await this.prisma.doacaoConfiguracao.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        valoresSugeridos: dto.valoresSugeridos ?? [],
        ...(dados as Prisma.DoacaoConfiguracaoUncheckedCreateInput),
      },
      update: dados,
    });
    return this.doacaoGestaoConfig();
  }

  async iniciarDoacao(dto: DoacaoDto) {
    this.exigirCheckoutAtivo();
    const cfg = await this.configuracaoDoacao();
    if (!cfg?.ativa || !cfg.accessTokenCifrado) {
      throw new ServiceUnavailableException('As doações online ainda não estão disponíveis.');
    }
    const token = decifrar(cfg.accessTokenCifrado, this.chaveCripto);
    const doacao = await this.prisma.doacao.create({
      data: {
        doadorNome: dto.anonima ? null : dto.nome?.trim() || null,
        doadorEmail: dto.email?.trim().toLowerCase() || null,
        anonima: !!dto.anonima,
        valorCentavos: dto.valorCentavos,
        externalReference: randomUUID(),
        idempotencyKey: randomUUID(),
      },
    });
    const pref = await this.mp.criarPreferencia(token, {
      titulo: 'Contribuição para a catequese',
      valorCentavos: doacao.valorCentavos,
      externalReference: doacao.externalReference,
      emailComprador: doacao.doadorEmail,
      notificationUrl: this.urlNotificacao('doacao'),
      backUrls: this.backUrls(`/pagamento/resultado?origem=doacao&ref=${doacao.externalReference}`),
    });
    await this.prisma.doacao.update({
      where: { id: doacao.id },
      data: { mpPreferenceId: pref.id, status: 'PENDENTE', atualizadoEm: new Date() },
    });
    return { externalReference: doacao.externalReference, status: 'PENDENTE' as const, checkoutUrl: pref.init_point };
  }

  // ---------------- OAuth dos parceiros ----------------
  private oauthCfg() {
    const id = this.config.get<string>('MP_CLIENT_ID');
    const secret = this.config.get<string>('MP_CLIENT_SECRET');
    const redirectUri = `${urlApiPublica(this.config)}/api/portal/mp/oauth/callback`;
    if (!id || !secret || !urlApiPublica(this.config)) {
      throw new ServiceUnavailableException(
        'A integração OAuth do Mercado Pago ainda não foi configurada no servidor.',
      );
    }
    return { id, secret, redirectUri };
  }

  async linkAutorizacaoParceiro(parceiroId: string) {
    const pid = parseId(parceiroId);
    if (!(await this.prisma.parceiro.findUnique({ where: { id: pid } })))
      throw new NotFoundException('Parceiro não encontrado.');
    const cli = this.oauthCfg();
    const state = assinarState(pid.toString(), cli.secret);
    const url = `https://auth.mercadopago.com.br/authorization?client_id=${encodeURIComponent(cli.id)}&response_type=code&platform_id=mp&state=${encodeURIComponent(state)}&redirect_uri=${encodeURIComponent(cli.redirectUri)}`;
    return { url };
  }

  async concluirOAuth(code: string, state: string) {
    const cli = this.oauthCfg();
    const parceiroId = lerState(state ?? '', cli.secret);
    if (!code || !parceiroId) throw new BadRequestException('Autorização inválida ou expirada.');
    const tokens = await this.mp.trocarCodigoOAuth(cli, code);
    const dados = {
      mpUserId: tokens.user_id ? String(tokens.user_id) : null,
      accessTokenCifrado: cifrar(tokens.access_token, this.chaveCripto),
      refreshTokenCifrado: tokens.refresh_token ? cifrar(tokens.refresh_token, this.chaveCripto) : null,
      publicKey: tokens.public_key ?? null,
      expiraEm: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null,
      atualizadoEm: new Date(),
    };
    await this.prisma.parceiroCredencialMp.upsert({
      where: { parceiroId: BigInt(parceiroId) },
      create: { parceiroId: BigInt(parceiroId), ...dados },
      update: dados,
    });
    return { parceiroId };
  }

  async desconectarParceiro(parceiroId: string) {
    await this.prisma.parceiroCredencialMp.deleteMany({ where: { parceiroId: parseId(parceiroId) } });
    return { desconectado: true };
  }

  // ---------------- Notificações e confirmação ----------------
  private async tokenDaOrigem(origem: OrigemPagamento, parceiroId?: string): Promise<string> {
    if (origem === 'doacao') {
      const cfg = await this.configuracaoDoacao();
      if (!cfg?.accessTokenCifrado) throw new ServiceUnavailableException('Conta de recebimento não configurada.');
      return decifrar(cfg.accessTokenCifrado, this.chaveCripto);
    }
    const cred = await this.prisma.parceiroCredencialMp.findUnique({ where: { parceiroId: parseId(parceiroId) } });
    if (!cred) throw new ServiceUnavailableException('Parceiro sem credencial do Mercado Pago.');
    return decifrar(cred.accessTokenCifrado, this.chaveCripto);
  }

  async receberNotificacao(n: NotificacaoMp) {
    const valida = assinaturaMpValida(
      { xSignature: n.xSignature, xRequestId: n.xRequestId, dataId: n.dataId },
      this.config.get<string>('MP_WEBHOOK_SECRET'),
    );
    if (!valida) throw new UnauthorizedException('Assinatura inválida.');
    if (!n.dataId || !/^\d{1,20}$/.test(n.dataId)) throw new BadRequestException('Notificação inválida.');
    // Nunca confiamos no corpo: o pagamento é consultado no Mercado Pago com a credencial do próprio recebedor.
    const token = await this.tokenDaOrigem(n.origem, n.parceiroId);
    const pagamento = await this.mp.buscarPagamento(token, n.dataId);
    return this.aplicarPagamento(n.origem, pagamento, n.xRequestId, n.parceiroId);
  }

  /** Redirecionamento do navegador NÃO aprova nada: aqui consultamos o Mercado Pago e aplicamos o mesmo fluxo validado. */
  async sincronizar(origem: OrigemPagamento, externalReference: string) {
    const reg = await this.buscarPorReferencia(origem, externalReference);
    if (!reg) throw new NotFoundException('Pagamento não encontrado.');
    if (reg.status === 'APROVADO' || reg.status === 'REEMBOLSADO' || !checkoutAtivo(this.config))
      return { status: reg.status };
    const token = await this.tokenDaOrigem(origem, reg.parceiroId?.toString());
    const lista = await this.mp.buscarPagamentosPorReferencia(token, externalReference);
    const ultimo = lista[0];
    if (!ultimo) return { status: reg.status };
    const r = await this.aplicarPagamento(origem, ultimo, undefined, reg.parceiroId?.toString());
    return { status: r.status };
  }

  statusPublico(origem: OrigemPagamento, externalReference: string) {
    return this.buscarPorReferencia(origem, externalReference).then((r) => {
      if (!r) throw new NotFoundException('Pagamento não encontrado.');
      return { status: r.status };
    });
  }

  private async buscarPorReferencia(origem: OrigemPagamento, externalReference: string): Promise<Registro | null> {
    if (!/^[0-9a-f-]{36}$/i.test(externalReference ?? '')) return null;
    return origem === 'venda'
      ? this.prisma.vendaParceiro.findUnique({ where: { externalReference } })
      : this.prisma.doacao.findUnique({ where: { externalReference } });
  }

  /**
   * Aplica um pagamento já consultado no Mercado Pago. Tudo (registro da notificação + atualização do pagamento)
   * acontece em UMA transação: se algo falhar, nada fica gravado e o reenvio do Mercado Pago é tratado como novo.
   * Notificações concorrentes são serializadas por travas de linha (FOR UPDATE), e a mesma notificação só é
   * aplicada uma vez (processado_em).
   */
  async aplicarPagamento(origem: OrigemPagamento, pagamento: PagamentoMp, requestId?: string, parceiroId?: string) {
    const referencia = pagamento.external_reference ?? '';
    const reg = await this.buscarPorReferencia(origem, referencia);
    if (!reg) throw new NotFoundException('Pagamento sem registro correspondente.');
    if (origem === 'venda' && parceiroId && reg.parceiroId?.toString() !== parceiroId) {
      this.logger.warn(`Pagamento ${pagamento.id} não pertence ao parceiro ${parceiroId}.`);
      throw new BadRequestException('Pagamento não pertence a este parceiro.');
    }
    const valorMp = Math.round(Number(pagamento.transaction_amount) * 100);
    if (valorMp !== reg.valorCentavos || pagamento.currency_id !== reg.moeda) {
      this.logger.warn(`Divergência de valor/moeda no pagamento ${pagamento.id}.`);
      throw new BadRequestException('Valor ou moeda do pagamento não confere com o registro.');
    }
    const paymentId = String(pagamento.id);
    const novo = mapearStatusMp(pagamento.status);
    const tabela = origem === 'venda' ? Prisma.raw('"venda_parceiro"') : Prisma.raw('"doacao"');

    try {
      return await this.prisma.$transaction(async (tx) => {
        // 1) Garante a linha da notificação sem abortar a transação em caso de duplicidade.
        await tx.pagamentoNotificacao.createMany({
          data: [{ origem, mpPaymentId: paymentId, statusMp: pagamento.status, requestId }],
          skipDuplicates: true,
        });
        // 2) Trava a notificação: uma única execução por vez processa a mesma notificação.
        const [notificacao] = await tx.$queryRaw<Array<{ processado_em: Date | null }>>`
          SELECT "processado_em" FROM "pagamento_notificacao"
          WHERE "origem" = ${origem} AND "mp_payment_id" = ${paymentId} AND "status_mp" = ${pagamento.status}
          FOR UPDATE`;
        if (notificacao?.processado_em) {
          const atual = await this.buscarPorReferencia(origem, referencia);
          return { status: (atual ?? reg).status, duplicado: true };
        }
        // 3) Trava o pagamento e relê o estado atual: notificações de status diferentes também são serializadas.
        await tx.$queryRaw`SELECT "id" FROM ${tabela} WHERE "id" = ${reg.id} FOR UPDATE`;
        const atual = (await (origem === 'venda'
          ? tx.vendaParceiro.findUnique({ where: { id: reg.id } })
          : tx.doacao.findUnique({ where: { id: reg.id } }))) as Registro | null;
        if (!atual) throw new NotFoundException('Pagamento sem registro correspondente.');

        let status = atual.status;
        let duplicado = false;
        if (atual.mpPaymentId && atual.mpPaymentId !== paymentId && atual.status === 'APROVADO') {
          // Outro pagamento para um registro já aprovado: nunca altera, nunca soma duas vezes.
          this.logger.warn(
            `Pagamento duplicado ${paymentId} ignorado: o registro já foi aprovado por ${atual.mpPaymentId}.`,
          );
          duplicado = true;
        } else if (transicaoPermitida(atual.status, novo)) {
          const dados = {
            status: novo,
            mpPaymentId: paymentId,
            atualizadoEm: new Date(),
            ...(novo === 'APROVADO' ? { aprovadoEm: new Date() } : {}),
          };
          if (origem === 'venda') await tx.vendaParceiro.update({ where: { id: reg.id }, data: dados });
          else await tx.doacao.update({ where: { id: reg.id }, data: dados });
          status = novo;
        }
        // 4) Só marca como processada junto com a atualização, na mesma transação.
        await tx.pagamentoNotificacao.update({
          where: { origem_mpPaymentId_statusMp: { origem, mpPaymentId: paymentId, statusMp: pagamento.status } },
          data: { processadoEm: new Date() },
        });
        return { status, duplicado };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        this.logger.warn(`Pagamento ${paymentId} já está vinculado a outro registro.`);
        throw new ConflictException('Pagamento já vinculado a outro registro.');
      }
      throw e;
    }
  }

  // ---------------- Painéis financeiros ----------------
  private intervalo(de?: string, ate?: string) {
    const f: Prisma.DateTimeFilter = {};
    if (de) f.gte = new Date(`${de}T00:00:00`);
    if (ate) f.lte = new Date(`${ate}T23:59:59.999`);
    if ((de && Number.isNaN(f.gte?.valueOf())) || (ate && Number.isNaN(f.lte?.valueOf())))
      throw new BadRequestException('Período inválido.');
    return Object.keys(f).length ? f : undefined;
  }

  private resumoStatus(
    grupos: Array<{ status: StatusPagamentoPortal; _count: { _all: number }; _sum: { valorCentavos: number | null } }>,
  ) {
    const base = (s: StatusPagamentoPortal[]) => {
      const sel = grupos.filter((g) => s.includes(g.status));
      return {
        quantidade: sel.reduce((a, g) => a + g._count._all, 0),
        valorCentavos: sel.reduce((a, g) => a + (g._sum.valorCentavos ?? 0), 0),
      };
    };
    return {
      confirmadas: base(['APROVADO']),
      pendentes: base(['CRIADO', 'PENDENTE']),
      rejeitadasCanceladas: base(['REJEITADO', 'CANCELADO']),
      reembolsadas: base(['REEMBOLSADO']),
    };
  }

  async financeiroVendas(de?: string, ate?: string) {
    const criadoEm = this.intervalo(de, ate);
    const where: Prisma.VendaParceiroWhereInput = criadoEm ? { criadoEm } : {};
    const [grupos, porParceiroGrupos, parceiros, aprovadas] = await Promise.all([
      this.prisma.vendaParceiro.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
        _sum: { valorCentavos: true },
      }),
      this.prisma.vendaParceiro.groupBy({
        by: ['parceiroId', 'status'],
        where,
        _count: { _all: true },
        _sum: { valorCentavos: true },
      }),
      this.prisma.parceiro.findMany({ select: { id: true, nome: true } }),
      this.prisma.vendaParceiro.findMany({
        where: { ...where, status: 'APROVADO' },
        select: { aprovadoEm: true, criadoEm: true, valorCentavos: true },
      }),
    ]);
    const nomes = new Map(parceiros.map((p) => [p.id.toString(), p.nome]));
    const ids = [...new Set(porParceiroGrupos.map((g) => g.parceiroId.toString()))];
    const porMes = new Map<string, { quantidade: number; valorCentavos: number }>();
    for (const v of aprovadas) {
      const mes = (v.aprovadoEm ?? v.criadoEm).toISOString().slice(0, 7);
      const atual = porMes.get(mes) ?? { quantidade: 0, valorCentavos: 0 };
      porMes.set(mes, { quantidade: atual.quantidade + 1, valorCentavos: atual.valorCentavos + v.valorCentavos });
    }
    return {
      aviso: 'Valores pertencem aos parceiros e não representam receita da catequese.',
      ...this.resumoStatus(grupos),
      porParceiro: ids.map((id) => ({
        parceiroId: id,
        parceiro: nomes.get(id) ?? '—',
        ...this.resumoStatus(porParceiroGrupos.filter((g) => g.parceiroId.toString() === id)),
      })),
      porMes: [...porMes.entries()].sort().map(([mes, v]) => ({ mes, ...v })),
    };
  }

  async financeiroDoacoes(de?: string, ate?: string) {
    const criadoEm = this.intervalo(de, ate);
    const where: Prisma.DoacaoWhereInput = criadoEm ? { criadoEm } : {};
    const [grupos, aprovadas, recentes] = await Promise.all([
      this.prisma.doacao.groupBy({ by: ['status'], where, _count: { _all: true }, _sum: { valorCentavos: true } }),
      this.prisma.doacao.findMany({
        where: { ...where, status: 'APROVADO' },
        select: { aprovadoEm: true, criadoEm: true, valorCentavos: true },
      }),
      this.prisma.doacao.findMany({
        where,
        orderBy: { criadoEm: 'desc' },
        take: 20,
        select: { id: true, doadorNome: true, anonima: true, valorCentavos: true, status: true, criadoEm: true },
      }),
    ]);
    const porMes = new Map<string, { quantidade: number; valorCentavos: number }>();
    for (const d of aprovadas) {
      const mes = (d.aprovadoEm ?? d.criadoEm).toISOString().slice(0, 7);
      const atual = porMes.get(mes) ?? { quantidade: 0, valorCentavos: 0 };
      porMes.set(mes, { quantidade: atual.quantidade + 1, valorCentavos: atual.valorCentavos + d.valorCentavos });
    }
    return {
      ...this.resumoStatus(grupos),
      porMes: [...porMes.entries()].sort().map(([mes, v]) => ({ mes, ...v })),
      // Privacidade: sem e-mail; doação anônima nunca mostra nome.
      recentes: recentes.map((d) => ({
        id: d.id,
        doador: d.anonima || !d.doadorNome ? 'Anônimo' : d.doadorNome,
        valorCentavos: d.valorCentavos,
        status: d.status,
        criadoEm: d.criadoEm,
      })),
    };
  }

  async resumoGestao() {
    const [parceiros, produtos, albuns, musicas, vendas, doacoesAprovadas, periodo] = await Promise.all([
      this.prisma.parceiro.count({ where: { ativo: true } }),
      this.prisma.produtoParceiro.count({ where: { publicado: true } }),
      this.prisma.albumGaleria.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.musicaPortal.count({ where: { publicada: true } }),
      this.prisma.vendaParceiro.count({ where: { status: 'APROVADO' } }),
      this.prisma.doacao.count({ where: { status: 'APROVADO' } }),
      this.prisma.matriculaPeriodo.findUnique({ where: { id: 1 } }),
    ]);
    const contar = (s: 'PUBLICADO' | 'RASCUNHO') => albuns.find((a) => a.status === s)?._count._all ?? 0;
    return {
      parceirosAtivos: parceiros,
      produtosPublicados: produtos,
      albunsPublicados: contar('PUBLICADO'),
      albunsRascunho: contar('RASCUNHO'),
      musicasPublicadas: musicas,
      vendasConfirmadas: vendas,
      doacoesConfirmadas: doacoesAprovadas,
      matriculaAtiva: periodo?.ativo ?? false,
      checkoutAtivo: checkoutAtivo(this.config),
    };
  }
}
