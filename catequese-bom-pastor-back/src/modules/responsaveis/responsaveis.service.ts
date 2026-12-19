import { normalizarPaginacao } from '../../common/utils/paginacao';
import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';
import { parseId } from '../../common/utils/parse-id';

@Injectable()
export class ResponsaveisService {
  constructor(private prisma: PrismaService) {}

  async findAll(limit?: unknown, offset?: unknown) {
    const { take, skip } = normalizarPaginacao(limit, offset);
    const [responsaveis, total] = await Promise.all([
      this.prisma.responsavel.findMany({
        include: {
          _count: {
            select: {
              catequizandos: true,
            },
          },
        },
        take,
        skip,
        orderBy: { id: 'desc' },
      }),
      this.prisma.responsavel.count(),
    ]);

    return { total, responsaveis };
  }

  async findOne(id: string, userId?: string, userRole?: UserRole) {
    const responsavelId = parseId(id, 'Identificador do responsável inválido.');
    const proprio = userRole === USER_ROLES.RESPONSAVEL;

    // Responsável só acessa o próprio cadastro: a comparação é pelo usuário dono, não pelo id do usuário contra o do responsável.
    const responsavel = await this.prisma.responsavel.findFirst({
      where: { id: responsavelId, ...(proprio && { usuarioId: parseId(userId) }) },
      include: {
        usuario: { select: { nome: true, email: true, telefone: true } },
        catequizandos: { include: { turma: true } },
      },
    });

    if (!responsavel) {
      if (proprio) throw new ForbiddenException('Você só pode ver os seus próprios dados');
      throw new NotFoundException('Responsável não encontrado');
    }

    return responsavel;
  }

  /** Filhos do responsável autenticado. O vínculo é sempre resolvido pelo usuário da sessão. */
  async getFilhos(usuarioId: string) {
    const filhos = await this.prisma.catequizando.findMany({
      where: { responsavel: { usuarioId: parseId(usuarioId) } },
      select: {
        id: true,
        nome: true,
        dataNascimento: true,
        turmaId: true,
        situacao: true,
        turma: {
          select: { id: true, nome: true, horario: true, local: true, etapa: { select: { id: true, nome: true } } },
        },
        matricula: { select: { etapa: { select: { id: true, nome: true } } } },
      },
      orderBy: [{ nome: 'asc' }, { id: 'asc' }],
    });

    // Etapa: a da turma atual; sem turma, a da matrícula.
    return filhos.map(({ matricula, ...filho }) => ({
      ...filho,
      etapa: filho.turma?.etapa ?? matricula?.etapa ?? null,
    }));
  }

  /** Turma de um filho do responsável autenticado, com catequistas e próximos encontros. */
  async getTurmaDoFilho(usuarioId: string, filhoId: string) {
    const filho = await this.prisma.catequizando.findFirst({
      where: {
        id: parseId(filhoId, 'Identificador do catequizando inválido.'),
        responsavel: { usuarioId: parseId(usuarioId) },
      },
      select: {
        id: true,
        nome: true,
        turma: {
          select: {
            id: true,
            nome: true,
            ano: true,
            horario: true,
            local: true,
            etapa: { select: { id: true, nome: true } },
            catequistas: { select: { catequista: { select: { usuario: { select: { nome: true } } } } } },
          },
        },
      },
    });

    if (!filho) {
      throw new ForbiddenException('Sem acesso a este catequizando');
    }

    if (!filho.turma) {
      return { catequizando: { id: filho.id, nome: filho.nome }, turma: null, proximosEncontros: [] };
    }

    const { catequistas, ...turma } = filho.turma;
    const proximosEncontros = await this.prisma.encontroCatequetico.findMany({
      where: { turmaId: turma.id, data: { gte: new Date() } },
      select: { id: true, data: true, tema: true },
      orderBy: [{ data: 'asc' }, { id: 'asc' }],
      take: 5,
    });

    return {
      catequizando: { id: filho.id, nome: filho.nome },
      turma: { ...turma, catequistas: catequistas.map((c) => ({ nome: c.catequista.usuario.nome })) },
      proximosEncontros,
    };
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
