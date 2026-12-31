import { CanActivate, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { situacaoPeriodo } from './periodo';

export const MENSAGEM_MATRICULA_FECHADA = 'As matrículas não estão abertas no momento.';

/** Bloqueia, no backend, a criação de NOVAS matrículas fora do período. Consultas e demais fluxos não passam por aqui. */
@Injectable()
export class MatriculaPeriodoGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(): Promise<boolean> {
    const cfg = await this.prisma.matriculaPeriodo.findUnique({ where: { id: 1 } });
    if (situacaoPeriodo(cfg) === 'ABERTO') return true;
    throw new ForbiddenException(cfg?.mensagemEncerramento?.trim() || MENSAGEM_MATRICULA_FECHADA);
  }
}
