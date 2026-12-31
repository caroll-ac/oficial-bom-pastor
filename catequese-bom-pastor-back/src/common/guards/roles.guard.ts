import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { USER_ROLES, UserRole, resolveEffectiveRole } from '../constants/user-roles';
import { IS_PUBLIC_KEY } from '../../modules/auth/decorators/public.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const authDisabled = process.env.DISABLE_AUTH === 'true' && process.env.NODE_ENV !== 'production';

    if (authDisabled) {
      return true;
    }

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const { user } = context.switchToHttp().getRequest();

    if (!requiredRoles) {
      // Rota sem @Roles: o serviço decide o escopo pelo papel. Usuário com vários perfis recebe o mais
      // privilegiado entre os perfis que ele realmente possui (nunca um perfil que não tenha).
      if (user && Array.isArray(user.perfis) && !user.role) {
        user.role = resolveEffectiveRole(user.perfis, Object.values(USER_ROLES));
      }
      return true;
    }

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    const effectiveRole = Array.isArray(user.perfis) ? resolveEffectiveRole(user.perfis, requiredRoles) : undefined;

    if (!effectiveRole) {
      throw new ForbiddenException(`User does not have required role. Required: ${requiredRoles.join(', ')}`);
    }

    // O papel da requisição é sempre um perfil que o usuário realmente possui E que a rota aceita.
    user.role = effectiveRole;
    return true;
  }
}
