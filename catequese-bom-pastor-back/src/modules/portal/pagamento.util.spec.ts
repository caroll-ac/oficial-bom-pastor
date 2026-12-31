import { createHmac, randomBytes } from 'crypto';
import {
  assinarState,
  assinaturaMpValida,
  cifrar,
  decifrar,
  lerState,
  mapearStatusMp,
  transicaoPermitida,
} from './pagamento.util';

describe('pagamento.util', () => {
  it('mapeia status do Mercado Pago', () => {
    expect(mapearStatusMp('approved')).toBe('APROVADO');
    expect(mapearStatusMp('in_process')).toBe('PENDENTE');
    expect(mapearStatusMp('rejected')).toBe('REJEITADO');
    expect(mapearStatusMp('cancelled')).toBe('CANCELADO');
    expect(mapearStatusMp('refunded')).toBe('REEMBOLSADO');
    expect(mapearStatusMp('qualquer_coisa')).toBe('PENDENTE');
  });

  it('não permite voltar de aprovado nem sair de reembolsado', () => {
    expect(transicaoPermitida('CRIADO', 'PENDENTE')).toBe(true);
    expect(transicaoPermitida('PENDENTE', 'APROVADO')).toBe(true);
    expect(transicaoPermitida('APROVADO', 'PENDENTE')).toBe(false);
    expect(transicaoPermitida('APROVADO', 'REJEITADO')).toBe(false);
    expect(transicaoPermitida('APROVADO', 'REEMBOLSADO')).toBe(true);
    expect(transicaoPermitida('REEMBOLSADO', 'APROVADO')).toBe(false);
    expect(transicaoPermitida('APROVADO', 'APROVADO')).toBe(false);
  });

  describe('assinatura do webhook', () => {
    const segredo = 's3gredo';
    const agora = 1_800_000_000_000;
    const ts = String(agora);
    const montar = (dataId: string, reqId: string, s = segredo) =>
      `ts=${ts},v1=${createHmac('sha256', s).update(`id:${dataId};request-id:${reqId};ts:${ts};`).digest('hex')}`;

    it('aceita assinatura válida', () => {
      expect(
        assinaturaMpValida({ xSignature: montar('123', 'r1'), xRequestId: 'r1', dataId: '123' }, segredo, agora),
      ).toBe(true);
    });
    it('rejeita segredo errado, id adulterado, sem segredo e timestamp antigo', () => {
      const assinatura = montar('123', 'r1');
      expect(
        assinaturaMpValida(
          { xSignature: montar('123', 'r1', 'outro'), xRequestId: 'r1', dataId: '123' },
          segredo,
          agora,
        ),
      ).toBe(false);
      expect(assinaturaMpValida({ xSignature: assinatura, xRequestId: 'r1', dataId: '124' }, segredo, agora)).toBe(
        false,
      );
      expect(assinaturaMpValida({ xSignature: assinatura, xRequestId: 'r1', dataId: '123' }, undefined, agora)).toBe(
        false,
      );
      expect(
        assinaturaMpValida({ xSignature: assinatura, xRequestId: 'r1', dataId: '123' }, segredo, agora + 3_600_000),
      ).toBe(false);
      expect(assinaturaMpValida({ dataId: '123' }, segredo, agora)).toBe(false);
    });
  });

  describe('cifra das credenciais', () => {
    const key = randomBytes(32).toString('hex');
    it('cifra e decifra sem expor o texto puro', () => {
      const c = cifrar('APP_USR-token-secreto', key);
      expect(c).not.toContain('APP_USR');
      expect(decifrar(c, key)).toBe('APP_USR-token-secreto');
    });
    it('falha com chave errada, adulteração ou sem chave', () => {
      const c = cifrar('x', key);
      expect(() => decifrar(c, randomBytes(32).toString('hex'))).toThrow();
      expect(() => decifrar(c.slice(0, -2) + 'AA', key)).toThrow();
      expect(() => cifrar('x', undefined)).toThrow();
    });
  });

  it('state do OAuth: válido, adulterado e expirado', () => {
    const agora = 1_800_000_000_000;
    const s = assinarState('42', 'seg', agora);
    expect(lerState(s, 'seg', agora + 1000)).toBe('42');
    expect(lerState(s.replace('42', '43'), 'seg', agora + 1000)).toBeNull();
    expect(lerState(s, 'outro', agora + 1000)).toBeNull();
    expect(lerState(s, 'seg', agora + 31 * 60 * 1000)).toBeNull();
  });
});
