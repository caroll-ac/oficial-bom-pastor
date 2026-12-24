export const USER_ROLES = {
  ADMINISTRADOR: 'ADMINISTRADOR',
  COORDENADOR: 'COORDENADOR',
  SECRETARIA: 'SECRETARIA',
  RESPONSAVEL: 'RESPONSAVEL',
  CATEQUISTA: 'CATEQUISTA',
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export function isUserRole(value: string): value is UserRole {
  return Object.values(USER_ROLES).some((role) => role === value);
}

// Do mais para o menos privilegiado. Usado só para escolher, entre os perfis REAIS do usuário
// que a rota aceita, qual deles vale na requisição.
const ROLE_PRECEDENCE: UserRole[] = [
  USER_ROLES.ADMINISTRADOR,
  USER_ROLES.COORDENADOR,
  USER_ROLES.SECRETARIA,
  USER_ROLES.CATEQUISTA,
  USER_ROLES.RESPONSAVEL,
];

/**
 * Para operações cujo resultado depende de um escopo específico: devolve o primeiro papel da lista `ordem`
 * (a ordem é da própria operação, não uma hierarquia geral) que o usuário realmente possui. Sem nenhum deles,
 * mantém o papel já resolvido pela requisição. Nunca devolve um papel que o usuário não tenha.
 */
export function papelParaOperacao(
  perfis: readonly string[] | undefined,
  ordem: readonly UserRole[],
  padrao: UserRole | undefined,
): UserRole | undefined {
  return ordem.find((papel) => perfis?.includes(papel)) ?? padrao;
}

export function resolveEffectiveRole(userRoles: readonly string[], allowed: readonly UserRole[]): UserRole | undefined {
  return ROLE_PRECEDENCE.find((role) => allowed.includes(role) && userRoles.includes(role));
}
