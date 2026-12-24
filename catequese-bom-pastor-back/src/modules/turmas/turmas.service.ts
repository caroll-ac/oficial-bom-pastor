import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateTurmaDto, UpdateTurmaDto } from './dto/turma.dto';
import { USER_ROLES, UserRole, papelParaOperacao } from '../../common/constants/user-roles';

@Injectable()
export class TurmasService {
  constructor(private prisma: PrismaService) {}

  /** Leitura de turmas: só Administrador, Coordenador (todas) e Catequista (as suas) enxergam; vale o papel de maior alcance DESTA operação. */
  private papelLeitura(papelRequisicao: UserRole, perfis?: readonly UserRole[]): UserRole {
    return (
      papelParaOperacao(
        perfis,
        [USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR, USER_ROLES.CATEQUISTA],
        papelRequisicao,
      ) ?? papelRequisicao
    );
  }

  async findAll(
    limit: number = 20,
    offset: number = 0,
    papelRequisicao: UserRole,
    userId: string,
    perfis?: readonly UserRole[],
  ) {
    const userRole = this.papelLeitura(papelRequisicao, perfis);
    // Secretaria e Responsável não têm acesso
    if (userRole === USER_ROLES.SECRETARIA || userRole === USER_ROLES.RESPONSAVEL) {
      throw new ForbiddenException('Sem permissão para listar turmas');
    }

    const where: any = { ativa: true };

    // Catequista vê apenas suas turmas
    if (userRole === USER_ROLES.CATEQUISTA) {
      where.catequistas = {
        some: {
          catequista: { usuarioId: BigInt(userId) },
        },
      };
    }
    // Administrador e Coordenador veem todas

    const [turmas, total] = await Promise.all([
      this.prisma.turma.findMany({
        where,
        include: {
          catequistas: {
            include: {
              catequista: true,
            },
          },
          catequizandos: {
            include: {
              // sem CPF: catequista e coordenação não precisam do documento do responsável para trabalhar com a turma
              responsavel: {
                select: {
                  id: true,
                  parentesco: true,
                  usuario: { select: { nome: true, email: true, telefone: true } },
                },
              },
            },
          },
          etapa: true,
          _count: {
            select: {
              catequizandos: true,
              encontros: true,
              eventos: true,
            },
          },
        },
        take: limit,
        skip: offset,
        orderBy: { nome: 'asc' },
      }),
      this.prisma.turma.count({ where }),
    ]);

    return { total, turmas };
  }

  async findOne(id: string, papelRequisicao: UserRole, userId: string, perfis?: readonly UserRole[]) {
    const userRole = this.papelLeitura(papelRequisicao, perfis);
    // Secretaria e Responsável não têm acesso
    if (userRole === USER_ROLES.SECRETARIA || userRole === USER_ROLES.RESPONSAVEL) {
      throw new ForbiddenException('Sem permissão para visualizar turma');
    }

    const turma = await this.prisma.turma.findUnique({
      where: { id: BigInt(id) },
      include: {
        catequistas: {
          include: {
            catequista: true,
          },
        },
        catequizandos: {
          include: {
            // sem CPF: catequista e coordenação não precisam do documento do responsável para trabalhar com a turma
            responsavel: {
              select: { id: true, parentesco: true, usuario: { select: { nome: true, email: true, telefone: true } } },
            },
          },
        },
        etapa: true,
        encontros: true,
        eventos: true,
        _count: {
          select: {
            catequizandos: true,
            encontros: true,
            eventos: true,
          },
        },
      },
    });

    if (!turma) {
      throw new NotFoundException('Turma não encontrada');
    }

    if (!turma.ativa) {
      throw new NotFoundException('Turma inativada');
    }

    // Se Catequista, valida se é dele
    if (userRole === USER_ROLES.CATEQUISTA) {
      const esCatequistaDaTurma = turma.catequistas.some((c) => c.catequista.usuarioId === BigInt(userId));
      if (!esCatequistaDaTurma) {
        throw new ForbiddenException('Você não é catequista desta turma');
      }
    }

    return turma;
  }

  async create(dto: CreateTurmaDto, createdById: string, userRole: UserRole) {
    if (userRole !== USER_ROLES.ADMINISTRADOR && userRole !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException('Only admins or coordinators can create turmas');
    }

    // Validar se etapa existe
    const etapa = await this.prisma.etapaCatequetica.findUnique({
      where: { id: BigInt(dto.etapaId) },
    });

    if (!etapa) {
      throw new BadRequestException('Etapa catequética não encontrada');
    }

    const turma = await this.prisma.turma.create({
      data: {
        nome: dto.nome,
        ano: dto.ano,
        etapaId: BigInt(dto.etapaId),
        horario: dto.horario,
        local: dto.local,
        ativa: true,
      },
      include: {
        etapa: true,
      },
    });

    return turma;
  }

  async update(id: string, dto: UpdateTurmaDto, userRole: UserRole) {
    if (userRole !== USER_ROLES.ADMINISTRADOR && userRole !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException('Only admins or coordinators can update turmas');
    }

    const turma = await this.prisma.turma.findUnique({
      where: { id: BigInt(id) },
    });

    if (!turma) {
      throw new NotFoundException('Turma não encontrada');
    }

    const updated = await this.prisma.turma.update({
      where: { id: BigInt(id) },
      data: {
        ...(dto.nome && { nome: dto.nome }),
        ...(dto.ano && { ano: dto.ano }),
        ...(dto.horario !== undefined && { horario: dto.horario }),
        ...(dto.local !== undefined && { local: dto.local }),
      },
      include: {
        etapa: true,
      },
    });

    return updated;
  }

  async remove(id: string, userRole: UserRole) {
    if (userRole !== USER_ROLES.ADMINISTRADOR) {
      throw new ForbiddenException('Only admins can delete turmas');
    }

    const turma = await this.prisma.turma.findUnique({
      where: { id: BigInt(id) },
    });

    if (!turma) {
      throw new NotFoundException('Turma não encontrada');
    }

    // Soft delete - apenas marca como inativa
    const inativada = await this.prisma.turma.update({
      where: { id: BigInt(id) },
      data: { ativa: false },
    });

    return { message: 'Turma inativada com sucesso', turma: inativada };
  }

  async getCatequizandos(id: string, papelRequisicao: UserRole, userId: string, perfis?: readonly UserRole[]) {
    const userRole = this.papelLeitura(papelRequisicao, perfis);
    // Secretaria e Responsável não têm acesso
    if (userRole === USER_ROLES.SECRETARIA || userRole === USER_ROLES.RESPONSAVEL) {
      throw new ForbiddenException('Sem permissão para listar catequizandos');
    }

    const turma = await this.prisma.turma.findUnique({
      where: { id: BigInt(id) },
      include: {
        catequizandos: {
          include: {
            // sem CPF: catequista e coordenação não precisam do documento do responsável para trabalhar com a turma
            responsavel: {
              select: { id: true, parentesco: true, usuario: { select: { nome: true, email: true, telefone: true } } },
            },
          },
        },
        catequistas: {
          select: {
            catequista: { select: { usuarioId: true } },
          },
        },
      },
    });

    if (!turma) {
      throw new NotFoundException('Turma não encontrada');
    }

    // Se Catequista, valida se é dele
    if (userRole === USER_ROLES.CATEQUISTA) {
      const esCatequistaDaTurma = turma.catequistas.some((c) => c.catequista.usuarioId === BigInt(userId));
      if (!esCatequistaDaTurma) {
        throw new ForbiddenException('Você não é catequista desta turma');
      }
    }

    return turma.catequizandos;
  }
}
