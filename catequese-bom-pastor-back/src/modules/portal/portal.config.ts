import { ConfigService } from '@nestjs/config';

/** Pagamentos reais só existem com MP_CHECKOUT_ATIVO=true. Por padrão tudo fica desligado. */
export function checkoutAtivo(config: ConfigService): boolean {
  return config.get<string>('MP_CHECKOUT_ATIVO') === 'true';
}

export function urlApiPublica(config: ConfigService): string {
  return (config.get<string>('PUBLIC_API_URL') ?? '').replace(/\/$/, '');
}

export function urlFrontPublica(config: ConfigService): string {
  return (config.get<string>('FRONTEND_URL') ?? config.get<string>('PUBLIC_FRONT_URL') ?? '').replace(/\/$/, '');
}
