import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';

@Injectable()
export class ResponsaveisService {
  constructor(private prisma: PrismaService) {}

  async findAll(limit: number = 20, offset: number = 0) {
    const [responsaveis, total] = await Promise.all([
      this.prisma.responsavel.findMany({
        include: {
          _count: {
            select: {
              catequizandos: true,
            },
          },
        },
        take: limit,
        skip: offset,
        orderBy: { id: 'desc' },
      }),
      this.prisma.responsavel.count(),
    ]);

    return { total, responsaveis };
  }

  async findOne(id: string, userId?: string, userRole?: UserRole) {
    const responsavel = await this.prisma.responsavel.findUnique({
      where: { id: BigInt(id) },
      include: {
        catequizandos: {
          include: {
            turma: true,
          },
        },
      },
    });

    if (!responsavel) {
      throw new NotFoundException('Responsavel not found');
    }

    // RESPONSAVEL só pode ver próprios dados
    if (userRole === USER_ROLES.RESPONSAVEL && BigInt(responsavel.id) !== BigInt(userId)) {
      throw new ForbiddenException('You can only view your own data');
    }

    return responsavel;
  }

  async getFilhos(responsavelId: string) {
    const filhos = await this.prisma.catequizando.findMany({
      where: { responsavelId: BigInt(responsavelId) },
      select: {
        id: true,
        nome: true,
        dataNascimento: true,
        turmaId: true,
        situacao: true,
        turma: {
          select: {
            id: true,
            nome: true,
          },
        },
      },
      orderBy: { nome: 'asc' },
    });

    return filhos;
  }

  async remove(id: string, userRole: UserRole) {
    if (userRole !== USER_ROLES.ADMINISTRADOR) {
      throw new ForbiddenException('Only admins can delete responsaveis');
    }

    const responsavel = await this.prisma.responsavel.findUnique({ where: { id: BigInt(id) } });

    if (!responsavel) {
      throw new NotFoundException('Responsavel not found');
    }

    await this.prisma.responsavel.delete({ where: { id: BigInt(id) } });

    return { message: 'Responsavel deleted successfully' };
  }
}
