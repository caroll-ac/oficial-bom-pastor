import { BadGatewayException, Injectable } from '@nestjs/common';

export interface PreferenciaMpInput {
  titulo: string;
  valorCentavos: number;
  externalReference: string;
  emailComprador?: string | null;
  notificationUrl: string;
  backUrls: { success: string; failure: string; pending: string };
}

export interface PagamentoMp {
  id: number | string;
  status: string;
  external_reference?: string | null;
  transaction_amount: number;
  currency_id: string;
}

const API = 'https://api.mercadopago.com';

/** Única porta de saída para o Mercado Pago. Nos testes é substituída por mock: nada aqui roda sem credenciais. */
@Injectable()
export class MercadoPagoClient {
  private async chamar<T>(caminho: string, token: string, init: RequestInit = {}): Promise<T> {
    let resposta: Response;
    try {
      resposta = await fetch(`${API}${caminho}`, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new BadGatewayException('Não foi possível falar com o Mercado Pago.');
    }
    if (!resposta.ok) throw new BadGatewayException(`Mercado Pago recusou a operação (HTTP ${resposta.status}).`);
    return (await resposta.json()) as T;
  }

  /** Preço vem sempre do cadastro (centavos → reais); sem marketplace_fee: o valor integral é do recebedor. */
  criarPreferencia(token: string, dados: PreferenciaMpInput): Promise<{ id: string; init_point: string }> {
    return this.chamar('/checkout/preferences', token, {
      method: 'POST',
      body: JSON.stringify({
        items: [{ title: dados.titulo, quantity: 1, currency_id: 'BRL', unit_price: dados.valorCentavos / 100 }],
        external_reference: dados.externalReference,
        payer: dados.emailComprador ? { email: dados.emailComprador } : undefined,
        notification_url: dados.notificationUrl,
        back_urls: dados.backUrls,
        auto_return: 'approved',
      }),
    });
  }

  buscarPagamento(token: string, paymentId: string): Promise<PagamentoMp> {
    return this.chamar(`/v1/payments/${encodeURIComponent(paymentId)}`, token);
  }

  async buscarPagamentosPorReferencia(token: string, externalReference: string): Promise<PagamentoMp[]> {
    const r = await this.chamar<{ results?: PagamentoMp[] }>(
      `/v1/payments/search?external_reference=${encodeURIComponent(externalReference)}&sort=date_created&criteria=desc`,
      token,
    );
    return r.results ?? [];
  }

  trocarCodigoOAuth(
    cliente: { id: string; secret: string; redirectUri: string },
    code: string,
  ): Promise<{
    access_token: string;
    refresh_token?: string;
    public_key?: string;
    user_id?: number | string;
    expires_in?: number;
  }> {
    return this.chamar('/oauth/token', cliente.secret, {
      method: 'POST',
      body: JSON.stringify({
        client_id: cliente.id,
        client_secret: cliente.secret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: cliente.redirectUri,
      }),
    });
  }
}
