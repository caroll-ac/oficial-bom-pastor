import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { StatusPagamentoPortal } from '@prisma/client';

/** Converte o status do Mercado Pago para o status interno. Status desconhecido nunca vira APROVADO. */
export function mapearStatusMp(statusMp: string): StatusPagamentoPortal {
  switch (statusMp) {
    case 'approved':
      return 'APROVADO';
    case 'pending':
    case 'in_process':
    case 'authorized':
    case 'in_mediation':
      return 'PENDENTE';
    case 'rejected':
      return 'REJEITADO';
    case 'cancelled':
    case 'expired':
      return 'CANCELADO';
    case 'refunded':
    case 'charged_back':
      return 'REEMBOLSADO';
    default:
      return 'PENDENTE';
  }
}

const ORDEM: Record<StatusPagamentoPortal, number> = {
  CRIADO: 0,
  PENDENTE: 1,
  REJEITADO: 2,
  CANCELADO: 2,
  APROVADO: 3,
  REEMBOLSADO: 4,
};

/** Notificações podem chegar fora de ordem: um pagamento aprovado só pode ir a reembolsado, nunca "voltar". */
export function transicaoPermitida(atual: StatusPagamentoPortal, novo: StatusPagamentoPortal): boolean {
  if (atual === novo) return false;
  if (atual === 'REEMBOLSADO') return false;
  if (atual === 'APROVADO') return novo === 'REEMBOLSADO';
  return ORDEM[novo] >= ORDEM[atual];
}

export interface AssinaturaMp {
  xSignature?: string;
  xRequestId?: string;
  dataId?: string;
}

/**
 * Valida o cabeçalho x-signature do Mercado Pago: HMAC-SHA256 de `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`
 * com o segredo do webhook. Comparação em tempo constante e tolerância de relógio opcional.
 */
export function assinaturaMpValida(
  { xSignature, xRequestId, dataId }: AssinaturaMp,
  segredo: string | undefined,
  agora = Date.now(),
  toleranciaMs = 10 * 60 * 1000,
): boolean {
  if (!segredo || !xSignature || !dataId) return false;
  const partes = Object.fromEntries(
    xSignature.split(',').map((p) => {
      const [k, ...v] = p.trim().split('=');
      return [k, v.join('=')];
    }),
  );
  const ts = partes['ts'];
  const v1 = partes['v1'];
  if (!ts || !v1 || !/^\d+$/.test(ts)) return false;
  const tsMs = ts.length > 11 ? Number(ts) : Number(ts) * 1000;
  if (Math.abs(agora - tsMs) > toleranciaMs) return false;

  const manifesto = `id:${dataId.toLowerCase()};${xRequestId ? `request-id:${xRequestId};` : ''}ts:${ts};`;
  const esperado = createHmac('sha256', segredo).update(manifesto).digest('hex');
  const a = Buffer.from(esperado);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

function chave(base: string | undefined): Buffer {
  if (!base) throw new Error('PORTAL_CRYPTO_KEY não configurada.');
  const buf = /^[0-9a-fA-F]{64}$/.test(base) ? Buffer.from(base, 'hex') : Buffer.from(base, 'base64');
  if (buf.length !== 32) throw new Error('PORTAL_CRYPTO_KEY deve ter 32 bytes (64 hex ou base64).');
  return buf;
}

/** AES-256-GCM: formato `v1.<iv>.<tag>.<dados>` em base64url. Credenciais nunca vão ao banco em texto puro. */
export function cifrar(texto: string, base: string | undefined): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', chave(base), iv);
  const dados = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), dados.toString('base64url')].join(
    '.',
  );
}

export function decifrar(valor: string, base: string | undefined): string {
  const [versao, iv, tag, dados] = valor.split('.');
  if (versao !== 'v1' || !iv || !tag || !dados) throw new Error('Credencial em formato inválido.');
  const decipher = createDecipheriv('aes-256-gcm', chave(base), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(dados, 'base64url')), decipher.final()]).toString('utf8');
}

/** `state` do OAuth assinado: impede que o callback vincule credenciais a um parceiro escolhido pelo atacante. */
export function assinarState(parceiroId: string, segredo: string, agora = Date.now()): string {
  const corpo = `${parceiroId}.${agora}`;
  const mac = createHmac('sha256', segredo).update(corpo).digest('base64url');
  return `${corpo}.${mac}`;
}

export function lerState(
  state: string,
  segredo: string,
  agora = Date.now(),
  validadeMs = 30 * 60 * 1000,
): string | null {
  const [id, ts, mac] = state.split('.');
  if (!id || !ts || !mac || !/^\d+$/.test(id) || !/^\d+$/.test(ts)) return null;
  const esperado = createHmac('sha256', segredo).update(`${id}.${ts}`).digest('base64url');
  const a = Buffer.from(esperado);
  const b = Buffer.from(mac);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (agora - Number(ts) > validadeMs || agora < Number(ts)) return null;
  return id;
}
