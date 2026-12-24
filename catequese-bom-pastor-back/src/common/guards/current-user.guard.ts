import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUserRole } from '../constants/user-roles';
import { PrismaService } from '../prisma/prisma.service';
import { IS_PUBLIC_KEY } from '../../modules/auth/decorators/public.decorator';

/** Marca a requisição cujo usuário e perfis já foram relidos do banco (não são os do token). */
export const USUARIO_VERIFICADO_NO_BANCO = Symbol('usuarioVerificadoNoBanco');

@Injectable()
export class CurrentUserGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    if (
      request.method === 'OPTIONS' ||
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])
    )
      return true;
    if (process.env.DISABLE_AUTH === 'true' && process.env.NODE_ENV !== 'production') return true;
    const id = request.user?.id;
    if (typeof id !== 'string' || !/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n)
      throw new UnauthorizedException('Usuário inválido.');
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: BigInt(id) },
      select: {
        email: true,
        ativo: true,
        primeiroAcesso: true,
        perfis: { select: { perfil: { select: { nome: true } } } },
      },
    });
    const perfis = usuario?.perfis.map(({ perfil }) => perfil.nome) ?? [];
    if (!usuario || usuario.ativo !== true || usuario.primeiroAcesso || !perfis.length || !perfis.every(isUserRole)) {
      throw new UnauthorizedException('Usuário indisponível.');
    }
    request.user = { id, email: usuario.email, perfis, role: perfis.length === 1 ? perfis[0] : undefined };
    request[USUARIO_VERIFICADO_NO_BANCO] = true;
    return true;
  }
}
