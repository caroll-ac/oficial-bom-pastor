import { BadRequestException } from '@nestjs/common';

const MAX_INT64 = 9223372036854775807n;

/** Converte um identificador textual em BigInt, recusando valores fora de int64 com 400 em vez de erro 500. */
export function parseId(value: unknown, message = 'Identificador inválido.'): bigint {
  if (typeof value !== 'string' || !/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > MAX_INT64) {
    throw new BadRequestException(message);
  }
  return BigInt(value);
}
