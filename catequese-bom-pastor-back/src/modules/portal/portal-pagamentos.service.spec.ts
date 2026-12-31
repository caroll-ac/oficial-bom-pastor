import '../../common/utils/bigint-json';
import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHmac, randomBytes } from 'crypto';
import { cifrar } from './pagamento.util';
import { PortalPagamentosService } from './portal-pagamentos.service';

const CHAVE = randomBytes(32).toString('hex');
const REF = '11111111-2222-3333-4444-555555555555';

function montar(env: Record<string, string> = {}) {
  const prisma: any = {
    produtoParceiro: { findFirst: jest.fn() },
    vendaParceiro: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      groupBy: jest.fn(),
      findMany: jest.fn(),
    },
    doacao: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), groupBy: jest.fn(), findMany: jest.fn() },
    doacaoConfiguracao: { findUnique: jest.fn(), upsert: jest.fn() },
    parceiroCredencialMp: { findUnique: jest.fn(), upsert: jest.fn() },
    parceiro: { findMany: jest.fn().mockResolvedValue([]) },
    pagamentoNotificacao: { create: jest.fn().mockResolvedValue({}), update: jest.fn().mockResolvedValue({}) },
  };
  const mp: any = {
    criarPreferencia: jest.fn(),
    buscarPagamento: jest.fn(),
    buscarPagamentosPorReferencia: jest.fn(),
    trocarCodigoOAuth: jest.fn(),
  };
  const cfg: Record<string, string> = {
    PORTAL_CRYPTO_KEY: CHAVE,
    PUBLIC_API_URL: 'https://api.x',
    FRONTEND_URL: 'https://x',
    ...env,
  };
  const config: any = { get: (k: string) => cfg[k] };
  return { prisma, mp, service: new PortalPagamentosService(prisma, config, mp) };
}

const produto = () => ({
  id: 7n,
  parceiroId: 3n,
  nome: 'Terço',
  precoCentavos: 2500,
  moeda: 'BRL',
  parceiro: { credencialMp: { accessTokenCifrado: cifrar('TOKEN-DO-PARCEIRO-3', CHAVE) } },
});

describe('PortalPagamentosService - compra', () => {
  it('com checkout desligado (padrão) não chama o Mercado Pago nem grava nada', async () => {
    const { service, prisma, mp } = montar();
    await expect(service.iniciarCompra('7', { nome: 'Ana', email: 'a@a.com' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(prisma.produtoParceiro.findFirst).not.toHaveBeenCalled();
    expect(mp.criarPreferencia).not.toHaveBeenCalled();
  });

  it('usa o preço cadastrado e o token do próprio parceiro, sem comissão', async () => {
    const { service, prisma, mp } = montar({ MP_CHECKOUT_ATIVO: 'true' });
    prisma.produtoParceiro.findFirst.mockResolvedValue(produto());
    prisma.vendaParceiro.findUnique.mockResolvedValue(null);
    prisma.vendaParceiro.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 1n, ...data }));
    mp.criarPreferencia.mockResolvedValue({ id: 'PREF1', init_point: 'https://mp/checkout' });

    const r = await service.iniciarCompra('7', { nome: 'Ana', email: 'ANA@a.com' });

    expect(prisma.vendaParceiro.create.mock.calls[0][0].data).toMatchObject({
      valorCentavos: 2500,
      parceiroId: 3n,
      compradorEmail: 'ana@a.com',
    });
    expect(mp.criarPreferencia).toHaveBeenCalledWith(
      'TOKEN-DO-PARCEIRO-3',
      expect.objectContaining({ valorCentavos: 2500 }),
    );
    expect(JSON.stringify(mp.criarPreferencia.mock.calls[0])).not.toContain('marketplace_fee');
    expect(r.checkoutUrl).toBe('https://mp/checkout');
  });

  it('parceiro sem credencial não vende', async () => {
    const { service, prisma } = montar({ MP_CHECKOUT_ATIVO: 'true' });
    prisma.produtoParceiro.findFirst.mockResolvedValue({ ...produto(), parceiro: { credencialMp: null } });
    await expect(service.iniciarCompra('7', { nome: 'Ana', email: 'a@a.com' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('compra repetida na mesma janela não cria outro registro', async () => {
    const { service, prisma, mp } = montar({ MP_CHECKOUT_ATIVO: 'true' });
    prisma.produtoParceiro.findFirst.mockResolvedValue(produto());
    prisma.vendaParceiro.findUnique.mockResolvedValue({
      externalReference: REF,
      status: 'PENDENTE',
      mpPreferenceId: 'PREF1',
    });
    const r = await service.iniciarCompra('7', { nome: 'Ana', email: 'a@a.com' });
    expect(prisma.vendaParceiro.create).not.toHaveBeenCalled();
    expect(mp.criarPreferencia).not.toHaveBeenCalled();
    expect(r.checkoutUrl).toContain('PREF1');
  });

  it('compra já aprovada na janela é recusada (409)', async () => {
    const { service, prisma } = montar({ MP_CHECKOUT_ATIVO: 'true' });
    prisma.produtoParceiro.findFirst.mockResolvedValue(produto());
    prisma.vendaParceiro.findUnique.mockResolvedValue({
      externalReference: REF,
      status: 'APROVADO',
      mpPreferenceId: 'P',
    });
    await expect(service.iniciarCompra('7', { nome: 'Ana', email: 'a@a.com' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

/** Banco em memória: transação serializada (como FOR UPDATE) com rollback real em caso de erro. */
function bancoFake(inicial: Record<string, unknown>, tabela: 'vendaParceiro' | 'doacao' = 'vendaParceiro') {
  const st = {
    reg: { ...inicial } as any,
    notifs: new Map<string, { processadoEm: Date | null }>(),
    updates: 0,
    falhas: 0,
  };
  const chave = (o: string, id: string, status: string) => `${o}|${id}|${status}`;
  const registro = {
    findUnique: jest.fn(async () => ({ ...st.reg })),
    update: jest.fn(async ({ data }: any) => {
      if (st.falhas > 0) {
        st.falhas--;
        throw new Error('falha transitória');
      }
      st.updates++;
      st.reg = { ...st.reg, ...data };
    }),
  };
  const tx: any = {
    vendaParceiro: tabela === 'vendaParceiro' ? registro : { findUnique: jest.fn(), update: jest.fn() },
    doacao: tabela === 'doacao' ? registro : { findUnique: jest.fn(), update: jest.fn() },
    pagamentoNotificacao: {
      createMany: jest.fn(async ({ data }: any) => {
        for (const d of data)
          if (!st.notifs.has(chave(d.origem, d.mpPaymentId, d.statusMp)))
            st.notifs.set(chave(d.origem, d.mpPaymentId, d.statusMp), { processadoEm: null });
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const w = where.origem_mpPaymentId_statusMp;
        st.notifs.get(chave(w.origem, w.mpPaymentId, w.statusMp))!.processadoEm = data.processadoEm;
      }),
    },
    $queryRaw: jest.fn(async (strings: TemplateStringsArray, ...vals: unknown[]) => {
      if (strings.join('?').includes('pagamento_notificacao')) {
        const n = st.notifs.get(chave(String(vals[0]), String(vals[1]), String(vals[2])));
        return n ? [{ processado_em: n.processadoEm }] : [];
      }
      return [{ id: 1n }];
    }),
  };
  let fila: Promise<unknown> = Promise.resolve();
  const prisma: any = {
    ...tx,
    parceiroCredencialMp: { findUnique: jest.fn() },
    $transaction: (cb: (t: any) => Promise<unknown>) => {
      const run = fila.then(async () => {
        const snap = {
          reg: { ...st.reg },
          notifs: new Map([...st.notifs].map(([k, v]) => [k, { ...v }])),
          updates: st.updates,
        };
        try {
          return await cb(tx);
        } catch (e) {
          st.reg = snap.reg;
          st.notifs = snap.notifs;
          st.updates = snap.updates;
          throw e;
        }
      });
      fila = run.catch(() => undefined);
      return run;
    },
  };
  return { st, prisma };
}

describe('PortalPagamentosService - notificações', () => {
  const venda = (extra: object = {}) => ({
    id: 1n,
    status: 'PENDENTE',
    valorCentavos: 2500,
    moeda: 'BRL',
    mpPaymentId: null,
    parceiroId: 3n,
    ...extra,
  });
  const pgto = (extra: object = {}) => ({
    id: 999,
    status: 'approved',
    external_reference: REF,
    transaction_amount: 25,
    currency_id: 'BRL',
    ...extra,
  });
  const montarFake = (
    inicial: object = venda(),
    tabela: 'vendaParceiro' | 'doacao' = 'vendaParceiro',
    env: Record<string, string> = {},
  ) => {
    const base = montar(env);
    const banco = bancoFake(inicial as Record<string, unknown>, tabela);
    const config: any = {
      get: (k: string) =>
        ({ PORTAL_CRYPTO_KEY: CHAVE, PUBLIC_API_URL: 'https://api.x', FRONTEND_URL: 'https://x', ...env })[k],
    };
    return { ...banco, mp: base.mp, service: new PortalPagamentosService(banco.prisma, config, base.mp) };
  };
  const chaveNotif = '|999|approved';

  it('primeira notificação: aprova e marca a notificação como processada', async () => {
    const { service, st } = montarFake();
    const r = await service.aplicarPagamento('venda', pgto() as any, 'r', '3');
    expect(r).toEqual({ status: 'APROVADO', duplicado: false });
    expect(st.reg).toMatchObject({ status: 'APROVADO', mpPaymentId: '999' });
    expect(st.updates).toBe(1);
    expect([...st.notifs.entries()].find(([k]) => k.endsWith(chaveNotif))?.[1].processadoEm).toBeInstanceOf(Date);
  });

  it('duplicada já processada: não aplica de novo', async () => {
    const { service, st } = montarFake();
    await service.aplicarPagamento('venda', pgto() as any, 'r', '3');
    const r = await service.aplicarPagamento('venda', pgto() as any, 'r2', '3');
    expect(r).toEqual({ status: 'APROVADO', duplicado: true });
    expect(st.updates).toBe(1);
  });

  it('falha após registrar a notificação: tudo é desfeito (nada fica "processado")', async () => {
    const { service, st } = montarFake();
    st.falhas = 1;
    await expect(service.aplicarPagamento('venda', pgto() as any, 'r', '3')).rejects.toThrow('falha transitória');
    expect(st.notifs.size).toBe(0);
    expect(st.reg.status).toBe('PENDENTE');
  });

  it('reprocessamento após falha: o reenvio do Mercado Pago aprova normalmente', async () => {
    const { service, st } = montarFake();
    st.falhas = 1;
    await expect(service.aplicarPagamento('venda', pgto() as any, 'r', '3')).rejects.toThrow();
    const r = await service.aplicarPagamento('venda', pgto() as any, 'r', '3');
    expect(r).toEqual({ status: 'APROVADO', duplicado: false });
    expect(st.updates).toBe(1);
  });

  it('notificação existente com processado_em nulo é reprocessada', async () => {
    const { service, st } = montarFake();
    st.notifs.set('venda|999|approved', { processadoEm: null });
    const r = await service.aplicarPagamento('venda', pgto() as any, 'r', '3');
    expect(r.status).toBe('APROVADO');
    expect(st.notifs.get('venda|999|approved')!.processadoEm).toBeInstanceOf(Date);
  });

  it('notificações concorrentes iguais: só uma aplica a atualização', async () => {
    const { service, st } = montarFake();
    const rs = await Promise.all(
      [1, 2, 3, 4].map((i) => service.aplicarPagamento('venda', pgto() as any, `r${i}`, '3')),
    );
    expect(st.updates).toBe(1);
    expect(rs.filter((r) => !r.duplicado)).toHaveLength(1);
    expect(rs.every((r) => r.status === 'APROVADO')).toBe(true);
  });

  it('notificações concorrentes de status diferentes: aprovado nunca é derrubado por rejeitado tardio', async () => {
    const { service, st } = montarFake();
    await Promise.all([
      service.aplicarPagamento('venda', pgto({ status: 'rejected' }) as any, 'a', '3').catch(() => undefined),
      service.aplicarPagamento('venda', pgto() as any, 'b', '3'),
    ]);
    expect(st.reg.status).toBe('APROVADO');
  });

  it('pagamento já aprovado: rejeitado/pendente tardio e segundo pagamento não alteram', async () => {
    const { service, st } = montarFake(venda({ status: 'APROVADO', mpPaymentId: '999' }));
    expect((await service.aplicarPagamento('venda', pgto({ status: 'rejected' }) as any, 'r', '3')).status).toBe(
      'APROVADO',
    );
    expect((await service.aplicarPagamento('venda', pgto({ status: 'in_process' }) as any, 'r', '3')).status).toBe(
      'APROVADO',
    );
    const outro = await service.aplicarPagamento('venda', pgto({ id: 222 }) as any, 'r', '3');
    expect(outro).toEqual({ status: 'APROVADO', duplicado: true });
    expect(st.updates).toBe(0);
    expect(st.reg.mpPaymentId).toBe('999');
  });

  it('pagamento reembolsado: aprovado vira reembolsado e nunca volta', async () => {
    const { service, st } = montarFake(venda({ status: 'APROVADO', mpPaymentId: '999' }));
    expect((await service.aplicarPagamento('venda', pgto({ status: 'refunded' }) as any, 'r', '3')).status).toBe(
      'REEMBOLSADO',
    );
    expect((await service.aplicarPagamento('venda', pgto() as any, 'r', '3')).status).toBe('REEMBOLSADO');
    expect(st.reg.status).toBe('REEMBOLSADO');
    expect(st.updates).toBe(1);
  });

  it.each([
    ['rejected', 'REJEITADO'],
    ['cancelled', 'CANCELADO'],
    ['in_process', 'PENDENTE'],
  ])('status %s vira %s', async (mpStatus, esperado) => {
    const { service } = montarFake(venda({ status: 'CRIADO' }));
    expect((await service.aplicarPagamento('venda', pgto({ status: mpStatus }) as any, 'r', '3')).status).toBe(
      esperado,
    );
  });

  it('valor/moeda divergentes ou parceiro diferente: recusa sem gravar nada', async () => {
    const { service, st } = montarFake();
    await expect(
      service.aplicarPagamento('venda', pgto({ transaction_amount: 1 }) as any, 'r', '3'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.aplicarPagamento('venda', pgto({ currency_id: 'USD' }) as any, 'r', '3'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.aplicarPagamento('venda', pgto() as any, 'r', '4')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(st.notifs.size).toBe(0);
    expect(st.updates).toBe(0);
  });

  it('pagamento já vinculado a outro registro (P2002) vira 409 e desfaz tudo', async () => {
    const { service, st } = montarFake();
    st.falhas = 0;
    const original = st as any;
    original.reg = venda();
    const { prisma } = { prisma: (service as any).prisma };
    prisma.vendaParceiro.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }),
    );
    await expect(service.aplicarPagamento('venda', pgto() as any, 'r', '3')).rejects.toBeInstanceOf(ConflictException);
    expect(st.notifs.size).toBe(0);
  });

  it('doação é aplicada só na tabela de doações', async () => {
    const { service, st, prisma } = montarFake(
      { id: 5n, status: 'PENDENTE', valorCentavos: 2500, moeda: 'BRL', mpPaymentId: null },
      'doacao',
    );
    await service.aplicarPagamento('doacao', pgto() as any);
    expect(st.reg.status).toBe('APROVADO');
    expect(prisma.vendaParceiro.update).not.toHaveBeenCalled();
  });

  describe('webhook', () => {
    const assinar = (dataId: string, segredo: string, reqId = 'r') => {
      const ts = String(Date.now());
      return `ts=${ts},v1=${createHmac('sha256', segredo).update(`id:${dataId};request-id:${reqId};ts:${ts};`).digest('hex')}`;
    };

    it('rejeita assinatura inválida e ausência de segredo sem consultar o Mercado Pago', async () => {
      const a = montarFake(venda(), 'vendaParceiro', { MP_WEBHOOK_SECRET: 'seg' });
      await expect(
        a.service.receberNotificacao({
          origem: 'venda',
          parceiroId: '3',
          dataId: '999',
          xSignature: 'ts=1,v1=abc',
          xRequestId: 'r',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      const b = montarFake();
      await expect(
        b.service.receberNotificacao({
          origem: 'venda',
          parceiroId: '3',
          dataId: '999',
          xSignature: assinar('999', ''),
          xRequestId: 'r',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(a.mp.buscarPagamento).not.toHaveBeenCalled();
      expect(b.mp.buscarPagamento).not.toHaveBeenCalled();
    });

    it('notificação válida consulta o MP com a credencial do parceiro e aprova; reenvio é duplicado', async () => {
      const f = montarFake(venda(), 'vendaParceiro', { MP_WEBHOOK_SECRET: 'seg' });
      f.prisma.parceiroCredencialMp.findUnique.mockResolvedValue({ accessTokenCifrado: cifrar('TOKEN-3', CHAVE) });
      f.mp.buscarPagamento.mockResolvedValue(pgto());
      const n = {
        origem: 'venda' as const,
        parceiroId: '3',
        dataId: '999',
        xSignature: assinar('999', 'seg'),
        xRequestId: 'r',
      };
      expect((await f.service.receberNotificacao(n)).status).toBe('APROVADO');
      expect(f.mp.buscarPagamento).toHaveBeenCalledWith('TOKEN-3', '999');
      expect((await f.service.receberNotificacao({ ...n, xSignature: assinar('999', 'seg') })).duplicado).toBe(true);
      expect(f.st.updates).toBe(1);
    });
  });

  it('redirecionamento do navegador não aprova: sem pagamento no MP o status não muda', async () => {
    const f = montarFake(venda(), 'vendaParceiro', { MP_CHECKOUT_ATIVO: 'true' });
    f.prisma.parceiroCredencialMp.findUnique.mockResolvedValue({ accessTokenCifrado: cifrar('T', CHAVE) });
    f.mp.buscarPagamentosPorReferencia.mockResolvedValue([]);
    expect(await f.service.sincronizar('venda', REF)).toEqual({ status: 'PENDENTE' });
    expect(f.st.updates).toBe(0);
  });
});

describe('PortalPagamentosService - doações e financeiro', () => {
  it('doação com checkout desligado ou conta não configurada não inicia', async () => {
    const { service, prisma } = montar();
    await expect(service.iniciarDoacao({ valorCentavos: 1000 })).rejects.toBeInstanceOf(ServiceUnavailableException);
    const ativo = montar({ MP_CHECKOUT_ATIVO: 'true' });
    ativo.prisma.doacaoConfiguracao.findUnique.mockResolvedValue({ ativa: true, accessTokenCifrado: null });
    await expect(ativo.service.iniciarDoacao({ valorCentavos: 1000 })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(prisma.doacao.create).not.toHaveBeenCalled();
  });

  it('doação usa a conta da catequese (não a de parceiros) e respeita anonimato', async () => {
    const { service, prisma, mp } = montar({ MP_CHECKOUT_ATIVO: 'true' });
    prisma.doacaoConfiguracao.findUnique.mockResolvedValue({
      ativa: true,
      accessTokenCifrado: cifrar('TOKEN-CATEQUESE', CHAVE),
    });
    prisma.doacao.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 1n, ...data }));
    mp.criarPreferencia.mockResolvedValue({ id: 'P', init_point: 'https://mp/d' });
    await service.iniciarDoacao({ valorCentavos: 1000, nome: 'Fulano', anonima: true });
    expect(mp.criarPreferencia).toHaveBeenCalledWith('TOKEN-CATEQUESE', expect.anything());
    expect(prisma.doacao.create.mock.calls[0][0].data.doadorNome).toBeNull();
  });

  it('só o Administrador grava o token da conta de recebimento', async () => {
    const { service } = montar();
    await expect(service.salvarDoacaoConfig({ accessToken: 'x'.repeat(30) }, 1n, false)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('o token é gravado cifrado e a resposta nunca o contém', async () => {
    const { service, prisma } = montar();
    prisma.doacaoConfiguracao.findUnique.mockResolvedValue({
      ativa: false,
      accessTokenCifrado: 'v1.x.y.z',
      valoresSugeridos: [],
    });
    const token = 'APP_USR-' + 'a'.repeat(30);
    const r = await service.salvarDoacaoConfig({ accessToken: token }, 1n, true);
    const gravado = JSON.stringify(prisma.doacaoConfiguracao.upsert.mock.calls[0][0]);
    expect(gravado).not.toContain(token);
    expect(JSON.stringify(r)).not.toContain('accessToken');
    expect(r.contaMpConfigurada).toBe(true);
  });

  it('financeiro de vendas só soma aprovadas como confirmadas e avisa que não é receita da catequese', async () => {
    const { service, prisma } = montar();
    const g = (status: string, n: number, v: number) => ({ status, _count: { _all: n }, _sum: { valorCentavos: v } });
    prisma.vendaParceiro.groupBy
      .mockResolvedValueOnce([
        g('APROVADO', 2, 5000),
        g('PENDENTE', 1, 900),
        g('REJEITADO', 1, 100),
        g('REEMBOLSADO', 1, 300),
      ])
      .mockResolvedValueOnce([]);
    prisma.vendaParceiro.findMany.mockResolvedValue([]);
    const r = await service.financeiroVendas();
    expect(r.confirmadas).toEqual({ quantidade: 2, valorCentavos: 5000 });
    expect(r.pendentes.valorCentavos).toBe(900);
    expect(r.reembolsadas.quantidade).toBe(1);
    expect(r.aviso).toMatch(/parceiros/);
  });

  it('painel de doações não expõe e-mail nem nome de doação anônima', async () => {
    const { service, prisma } = montar();
    prisma.doacao.groupBy.mockResolvedValue([]);
    prisma.doacao.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: 1n, doadorNome: 'Maria', anonima: true, valorCentavos: 1000, status: 'APROVADO', criadoEm: new Date() },
      { id: 2n, doadorNome: 'João', anonima: false, valorCentavos: 500, status: 'PENDENTE', criadoEm: new Date() },
    ]);
    const r = await service.financeiroDoacoes();
    expect(r.recentes.map((d) => d.doador)).toEqual(['Anônimo', 'João']);
    expect(JSON.stringify(r)).not.toContain('Maria');
    expect(JSON.stringify(r)).not.toContain('doadorEmail');
  });
});
