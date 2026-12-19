import { createParamDecorator, ExecutionContext, ForbiddenException } from '@nestjs/common';

export const GetUser = createParamDecorator((data: string | undefined, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest();
  const user = request.user;

  if (data === 'role' && !user?.role) {
    throw new ForbiddenException('Não foi possível determinar o perfil desta operação.');
  }

  return data ? user?.[data] : user;
});
