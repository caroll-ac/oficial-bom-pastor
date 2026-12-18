import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CriarEncontroDto, AtualizarEncontroDto, CancelarEncontroDto } from './dto/encontro.dto';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';

@Injectable()
export class EncontrosService {
  constructor(private prisma: PrismaService) {}

  async listarEncontros(usuarioId: string, role: UserRole, turmaId?: string, limit: number = 20, offset: number = 0) {
    const where: any = {};

    if (role === USER_ROLES.CATEQUISTA) {
      const turmaCatequista = await this.prisma.turmaCatequista.findMany({
        where: { catequistaId: BigInt(usuarioId) },
        select: { turmaId: true },
      });

      if (turmaCatequista.length === 0) {
        throw new ForbiddenException('Catequista não está vinculado a nenhuma turma');
      }

      const turmaIds = turmaCatequista.map((t) => t.turmaId);
      where.turmaId = { in: turmaIds };

      if (turmaId) {
        const filtroTurma = BigInt(turmaId);
        if (!turmaIds.includes(filtroTurma)) {
          throw new ForbiddenException('Sem acesso a esta turma');
        }
        where.turmaId = filtroTurma;
      }
    } else if (role === USER_ROLES.COORDENADOR || role === USER_ROLES.ADMINISTRADOR) {
      if (turmaId) {
        where.turmaId = BigInt(turmaId);
      }
    } else if (role === USER_ROLES.RESPONSAVEL) {
      const catequizandos = await this.prisma.catequizando.findMany({
        where: { responsavelId: BigInt(usuarioId) },
        select: { turmaId: true },
      });

      const turmaIds = catequizandos.filter((c) => c.turmaId !== null).map((c) => c.turmaId as bigint);

      if (turmaIds.length === 0) {
        return { total: 0, encontros: [] };
      }

      where.turmaId = { in: turmaIds };

      if (turmaId) {
        const filtroTurma = BigInt(turmaId);
        if (!turmaIds.includes(filtroTurma)) {
          throw new ForbiddenException('Sem acesso a esta turma');
        }
        where.turmaId = filtroTurma;
      }
    } else {
      throw new ForbiddenException('Sem permissão para listar encontros');
    }

    const [encontros, total] = await Promise.all([
      this.prisma.encontroCatequetico.findMany({
        where,
        include: {
          turma: {
            select: {
              id: true,
              nome: true,
              etapa: { select: { id: true, nome: true } },
            },
          },
          conteudo: { select: { id: true, titulo: true } },
          frequencias: {
            select: {
              id: true,
              status: true,
              catequizandoId: true,
              catequizando: { select: { id: true, nome: true } },
            },
          },
          _count: { select: { frequencias: true } },
        },
        orderBy: { data: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.encontroCatequetico.count({ where }),
    ]);

    return {
      total,
      encontros: encontros.map((enc) => ({
        id: enc.id.toString(),
        turmaId: enc.turmaId.toString(),
        conteudoId: enc.conteudoId.toString(),
        data: enc.data,
        tema: enc.tema,
        observacoes: enc.observacoes || null,
        turma: enc.turma,
        conteudo: enc.conteudo,
        frequencias: enc.frequencias.map((f) => ({
          id: f.id.toString(),
          catequizandoId: f.catequizandoId.toString(),
          status: f.status,
        })),
        totalParticipantes: enc._count.frequencias,
      })),
    };
  }

  async obterEncontro(id: string, usuarioId: string, role: UserRole) {
    const encontroId = BigInt(id);

    const encontro = await this.prisma.encontroCatequetico.findUnique({
      where: { id: encontroId },
      include: {
        turma: {
          select: {
            id: true,
            nome: true,
            etapa: { select: { id: true, nome: true } },
            catequistas: { select: { catequista: { select: { usuarioId: true } } } },
          },
        },
        conteudo: { select: { id: true, titulo: true } },
        frequencias: {
          include: {
            catequizando: { select: { id: true, nome: true } },
          },
        },
        _count: { select: { frequencias: true } },
      },
    });

    if (!encontro) {
      throw new NotFoundException('Encontro não encontrado');
    }

    if (role === USER_ROLES.CATEQUISTA) {
      const temAcesso = encontro.turma.catequistas.some((tc) => tc.catequista.usuarioId === BigInt(usuarioId));
      if (!temAcesso) {
        throw new ForbiddenException('Sem acesso a este encontro');
      }
    } else if (role === USER_ROLES.RESPONSAVEL) {
      const catequizandoFilho = await this.prisma.catequizando.findFirst({
        where: {
          turmaId: encontro.turmaId,
          responsavelId: BigInt(usuarioId),
        },
      });
      if (!catequizandoFilho) {
        throw new ForbiddenException('Sem acesso a este encontro');
      }
    }

    return {
      id: encontro.id.toString(),
      turmaId: encontro.turmaId.toString(),
      conteudoId: encontro.conteudoId.toString(),
      data: encontro.data,
      tema: encontro.tema,
      observacoes: encontro.observacoes,
      turma: encontro.turma,
      conteudo: encontro.conteudo,
      frequencias: encontro.frequencias.map((f) => ({
        id: f.id.toString(),
        catequizandoId: f.catequizandoId.toString(),
        nomeCatequizando: f.catequizando.nome,
        status: f.status,
      })),
      totalParticipantes: encontro._count.frequencias,
    };
  }

  async criarEncontro(usuarioId: string, role: UserRole, dto: CriarEncontroDto) {
    if (role !== USER_ROLES.ADMINISTRADOR && role !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException('Sem permissão para criar encontros');
    }

    const turmaId = BigInt(dto.turmaId);
    const conteudoId = dto.conteudoId ? BigInt(dto.conteudoId) : null;

    const turma = await this.prisma.turma.findUnique({
      where: { id: turmaId },
    });

    if (!turma) {
      throw new BadRequestException('Turma não encontrada');
    }

    if (conteudoId) {
      const conteudo = await this.prisma.conteudoCatequetico.findUnique({
        where: { id: conteudoId },
      });

      if (!conteudo) {
        throw new BadRequestException('Conteúdo não encontrado');
      }
    }

    const data = new Date(dto.data);
    if (isNaN(data.getTime())) {
      throw new BadRequestException('Data inválida');
    }

    const catequizandosTurma = await this.prisma.catequizando.findMany({
      where: { turmaId },
      select: { id: true },
    });

    const encontro = await this.prisma.encontroCatequetico.create({
      data: {
        turmaId,
        conteudoId: conteudoId || undefined,
        data,
        tema: dto.tema,
        observacoes: dto.observacoes || null,
        frequencias: {
          createMany: {
            data: catequizandosTurma.map((c) => ({
              catequizandoId: c.id,
              status: 'AUSENTE',
              dataRegistro: new Date(),
            })),
          },
        },
      },
      include: {
        turma: { select: { id: true, nome: true } },
        conteudo: { select: { id: true, titulo: true } },
        frequencias: { select: { id: true, catequizandoId: true, status: true } },
        _count: { select: { frequencias: true } },
      },
    });

    return {
      id: encontro.id.toString(),
      turmaId: encontro.turmaId.toString(),
      conteudoId: encontro.conteudoId?.toString() || null,
      data: encontro.data,
      tema: encontro.tema,
      observacoes: encontro.observacoes,
      turma: encontro.turma,
      conteudo: encontro.conteudo,
      totalParticipantes: encontro._count.frequencias,
    };
  }

  async atualizarEncontro(id: string, usuarioId: string, role: UserRole, dto: AtualizarEncontroDto) {
    if (role !== USER_ROLES.ADMINISTRADOR && role !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException('Sem permissão para editar encontros');
    }

    const encontroId = BigInt(id);

    const encontro = await this.prisma.encontroCatequetico.findUnique({
      where: { id: encontroId },
    });

    if (!encontro) {
      throw new NotFoundException('Encontro não encontrado');
    }

    if (dto.conteudoId) {
      const conteudo = await this.prisma.conteudoCatequetico.findUnique({
        where: { id: BigInt(dto.conteudoId) },
      });

      if (!conteudo) {
        throw new BadRequestException('Conteúdo não encontrado');
      }
    }

    if (dto.data) {
      const data = new Date(dto.data);
      if (isNaN(data.getTime())) {
        throw new BadRequestException('Data inválida');
      }
    }

    const encontroAtualizado = await this.prisma.encontroCatequetico.update({
      where: { id: encontroId },
      data: {
        data: dto.data ? new Date(dto.data) : undefined,
        tema: dto.tema || undefined,
        conteudoId: dto.conteudoId ? BigInt(dto.conteudoId) : undefined,
        observacoes: dto.observacoes || undefined,
      },
      include: {
        turma: { select: { id: true, nome: true } },
        conteudo: { select: { id: true, titulo: true } },
        frequencias: { select: { id: true, catequizandoId: true, status: true } },
        _count: { select: { frequencias: true } },
      },
    });

    return {
      id: encontroAtualizado.id.toString(),
      turmaId: encontroAtualizado.turmaId.toString(),
      conteudoId: encontroAtualizado.conteudoId?.toString() || null,
      data: encontroAtualizado.data,
      tema: encontroAtualizado.tema,
      observacoes: encontroAtualizado.observacoes,
      turma: encontroAtualizado.turma,
      conteudo: encontroAtualizado.conteudo,
      totalParticipantes: encontroAtualizado._count.frequencias,
    };
  }

  async cancelarEncontro(id: string, usuarioId: string, role: UserRole, dto: CancelarEncontroDto) {
    if (role !== USER_ROLES.ADMINISTRADOR && role !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException('Sem permissão para cancelar encontros');
    }

    const encontroId = BigInt(id);

    const encontro = await this.prisma.encontroCatequetico.findUnique({
      where: { id: encontroId },
    });

    if (!encontro) {
      throw new NotFoundException('Encontro não encontrado');
    }

    await this.prisma.frequencia.deleteMany({
      where: { encontroId },
    });

    const encontroCancelado = await this.prisma.encontroCatequetico.update({
      where: { id: encontroId },
      data: {
        observacoes: `[CANCELADO] Motivo: ${dto.motivo}. Original: ${encontro.observacoes || ''}`,
      },
    });

    return {
      id: encontroCancelado.id.toString(),
      status: 'CANCELADO',
      motivo: dto.motivo,
    };
  }

  async obterEstatisticas(role: UserRole, usuarioId: string) {
    const where: any = {};

    if (role === USER_ROLES.CATEQUISTA) {
      const turmaCatequista = await this.prisma.turmaCatequista.findMany({
        where: { catequistaId: BigInt(usuarioId) },
        select: { turmaId: true },
      });

      if (turmaCatequista.length === 0) {
        return {
          totalEncontros: 0,
          encontrosMes: 0,
          participacaoMedia: 0,
        };
      }

      const turmaIds = turmaCatequista.map((t) => t.turmaId);
      where.turmaId = { in: turmaIds };
    } else if (role === USER_ROLES.RESPONSAVEL) {
      const catequizandos = await this.prisma.catequizando.findMany({
        where: { responsavelId: BigInt(usuarioId) },
        select: { turmaId: true },
      });

      const turmaIds = catequizandos.filter((c) => c.turmaId !== null).map((c) => c.turmaId as bigint);

      if (turmaIds.length === 0) {
        return {
          totalEncontros: 0,
          encontrosMes: 0,
          participacaoMedia: 0,
        };
      }

      where.turmaId = { in: turmaIds };
    }

    const dataUmMesAtras = new Date();
    dataUmMesAtras.setMonth(dataUmMesAtras.getMonth() - 1);

    const [totalEncontros, encontrosMes, frequencias] = await Promise.all([
      this.prisma.encontroCatequetico.count({ where }),
      this.prisma.encontroCatequetico.count({
        where: {
          ...where,
          data: { gte: dataUmMesAtras },
        },
      }),
      this.prisma.frequencia.findMany({
        where: { encontro: where },
        select: { status: true },
      }),
    ]);

    const presentes = frequencias.filter((f) => f.status === 'PRESENTE').length;
    const participacaoMedia = frequencias.length > 0 ? Math.round((presentes / frequencias.length) * 100) : 0;

    return {
      totalEncontros,
      encontrosMes,
      participacaoMedia,
    };
  }
}
