export const LIMITE_PADRAO = 20;
export const LIMITE_MAXIMO = 100;
const SKIP_MAXIMO = 2_000_000_000; // skip do Prisma é Int de 32 bits

function inteiro(valor: unknown): number | null {
  if (valor === undefined || valor === null || valor === '' || typeof valor === 'boolean') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? Math.trunc(numero) : null;
}

/**
 * Normaliza limit/offset/page vindos da query string. Nunca devolve NaN, Infinity, negativos nem take fora de 1..100:
 * valores inválidos (ou limit ≤ 0) caem no padrão; limit acima do máximo é limitado. `page` (1-based) só vale sem offset válido.
 */
export function normalizarPaginacao(limit?: unknown, offset?: unknown, page?: unknown) {
  const limitado = inteiro(limit);
  const take = limitado === null || limitado < 1 ? LIMITE_PADRAO : Math.min(limitado, LIMITE_MAXIMO);

  const deslocamento = inteiro(offset);
  const pagina = inteiro(page);
  let skip = 0;
  if (deslocamento !== null && deslocamento >= 0) skip = deslocamento;
  else if (pagina !== null && pagina >= 1) skip = (pagina - 1) * take;

  return { take, skip: Math.min(skip, SKIP_MAXIMO) };
}
