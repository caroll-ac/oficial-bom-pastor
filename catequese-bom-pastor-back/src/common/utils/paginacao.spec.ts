import { normalizarPaginacao } from './paginacao';

describe('normalizarPaginacao', () => {
  it('sem parâmetros usa o padrão', () => {
    expect(normalizarPaginacao()).toEqual({ take: 20, skip: 0 });
    expect(normalizarPaginacao('', '', '')).toEqual({ take: 20, skip: 0 });
  });
  it('page=1 e limit=20', () => {
    expect(normalizarPaginacao('20', undefined, '1')).toEqual({ take: 20, skip: 0 });
    expect(normalizarPaginacao(20, undefined, 3)).toEqual({ take: 20, skip: 40 });
  });
  it('offset válido tem prioridade sobre page', () => {
    expect(normalizarPaginacao('10', '5', '9')).toEqual({ take: 10, skip: 5 });
  });
  it.each(['abc', 'NaN', 'Infinity', '-Infinity', {}, true])('page/limit/offset inválidos (%p) viram padrão', (v) => {
    expect(normalizarPaginacao(v, v, v)).toEqual({ take: 20, skip: 0 });
  });
  it('page negativa ou zero é ignorada; offset negativo vira 0', () => {
    expect(normalizarPaginacao(undefined, undefined, '-2')).toEqual({ take: 20, skip: 0 });
    expect(normalizarPaginacao(undefined, undefined, '0')).toEqual({ take: 20, skip: 0 });
    expect(normalizarPaginacao(undefined, '-5')).toEqual({ take: 20, skip: 0 });
  });
  it('limit zero ou negativo vira padrão; acima do máximo é limitado a 100', () => {
    expect(normalizarPaginacao('0').take).toBe(20);
    expect(normalizarPaginacao('-1').take).toBe(20);
    expect(normalizarPaginacao('101').take).toBe(100);
    expect(normalizarPaginacao('1e9').take).toBe(100);
  });
  it('skip nunca ultrapassa o limite de Int do Prisma', () => {
    expect(normalizarPaginacao('100', '99999999999').skip).toBe(2_000_000_000);
    expect(normalizarPaginacao('100', undefined, '1e15').skip).toBe(2_000_000_000);
  });
});
