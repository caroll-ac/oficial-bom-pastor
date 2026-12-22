import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CriarEncontroDto, AtualizarEncontroDto, CancelarEncontroDto } from './dto/encontro.dto';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';
import { normalizarPaginacao } from '../../common/utils/paginacao';
import { parseId } from '../../common/utils/parse-id';
import { filtroConteudoAcessivel } from '../conteudos/acesso-conteudo';
import { ENCONTRO_NAO_CANCELADO, PREFIXO_CANCELADO, estaCancelado, resumoChamada } from '../frequencia/chamada';

export const ERRO_TURMA_SEM_ACESSO = 'Sem acesso a esta turma';
export const ERRO_CONTEUDO_NAO_LIBERADO = 'Conteúdo não liberado para este catequista';
export const ERRO_CONTEUDO_INCOMPATIVEL = 'Conteúdo não compatível com a etapa desta turma';

const TURMA_COM_TOTAL = {
  select: { id: true, nome: true, local: true, _count: { select: { catequizandos: true } } },
} as const;

/** Separa a contagem de catequizandos (usada só para a situação da chamada) do objeto turma devolvido à API. */
function separarTurma(turma: any) {
  if (!turma) return { turma, esperados: 0 };
  const { _count: contagem, ...dados } = turma;
  return { turma: dados, esperados: Number(contagem?.catequizandos ?? 0) };
}

/** O responsável só enxerga registros de frequência dos próprios filhos, nunca os de outras famílias. */
function filtroFrequenciasDoResponsavel(role: UserRole, usuarioId: string) {
  return role === USER_ROLES.RESPONSAVEL
    ? { catequizando: { responsavel: { usuarioId: parseId(usuarioId) } } }
    : undefined;
}

@Injectable()
export class EncontrosService {
  constructor(private prisma: PrismaService) {}

  async listarEncontros(
    usuarioId: string,
    role: UserRole,
    turmaId?: string,
    limit?: unknown,
    offset?: unknown,
    page?: unknown,
  ) {
    const { take, skip } = normalizarPaginacao(limit, offset, page);
    const where: any = {};

    if (role === USER_ROLES.CATEQUISTA) {
      const turmaCatequista = await this.prisma.turmaCatequista.findMany({
        where: { catequista: { usuarioId: BigInt(usuarioId) } },
        select: { turmaId: true },
      });

      if (turmaCatequista.length === 0) {
        throw new ForbiddenException('Catequista não está vinculado a nenhuma turma');
      }

      const turmaIds = turmaCatequista.map((t) => t.turmaId);
      where.turmaId = { in: turmaIds };

      if (turmaId) {
        const filtroTurma = parseId(turmaId);
        if (!turmaIds.includes(filtroTurma)) {
          throw new ForbiddenException('Sem acesso a esta turma');
        }
        where.turmaId = filtroTurma;
      }
    } else if (role === USER_ROLES.COORDENADOR || role === USER_ROLES.ADMINISTRADOR) {
      if (turmaId) {
        where.turmaId = parseId(turmaId);
      }
    } else if (role === USER_ROLES.RESPONSAVEL) {
      const catequizandos = await this.prisma.catequizando.findMany({
        where: { responsavel: { usuarioId: BigInt(usuarioId) } },
        select: { turmaId: true },
      });

      const turmaIds = catequizandos.filter((c) => c.turmaId !== null).map((c) => c.turmaId as bigint);

      if (turmaIds.length === 0) {
        return { total: 0, encontros: [] };
      }

      where.turmaId = { in: turmaIds };

      if (turmaId) {
        const filtroTurma = parseId(turmaId);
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
              // O local do encontro é o local cadastrado na turma (o schema não tem local por encontro)
              local: true,
              etapa: { select: { id: true, nome: true } },
              _count: { select: { catequizandos: true } },
            },
          },
          conteudo: { select: { id: true, titulo: true } },
          frequencias: {
            // Filtro no banco: o responsável nunca recebe registros (nem nomes) de outras famílias.
            ...(role === USER_ROLES.RESPONSAVEL && { where: filtroFrequenciasDoResponsavel(role, usuarioId) }),
            select: {
              id: true,
              status: true,
              catequizandoId: true,
            },
          },
          _count: { select: { frequencias: true } },
        },
        orderBy: { data: 'desc' },
        take,
        skip,
      }),
      this.prisma.encontroCatequetico.count({ where }),
    ]);

    return {
      total,
      encontros: encontros.map((enc) => {
        const { turma, esperados } = separarTurma(enc.turma);
        return {
          id: enc.id.toString(),
          turmaId: enc.turmaId.toString(),
          conteudoId: enc.conteudoId.toString(),
          data: enc.data,
          tema: enc.tema,
          observacoes: enc.observacoes || null,
          turma,
          conteudo: enc.conteudo,
          frequencias: enc.frequencias.map((f) => ({
            id: f.id.toString(),
            catequizandoId: f.catequizandoId.toString(),
            status: f.status,
          })),
          totalParticipantes: esperados || enc._count.frequencias,
          chamada: resumoChamada(enc._count.frequencias, esperados),
          cancelado: estaCancelado(enc.observacoes),
        };
      }),
    };
  }

  /** Conteúdos que o perfil pode usar ao criar encontro: catequista só os liberados a ele; gestão, todos. */
  async listarConteudos(usuarioId: string, role: UserRole) {
    if (role === USER_ROLES.CATEQUISTA) {
      const acessiveis = await this.prisma.conteudoCatequetico.findMany({
        where: filtroConteudoAcessivel(parseId(usuarioId)),
        select: { id: true, titulo: true },
        orderBy: { titulo: 'asc' },
      });
      return acessiveis.map((conteudo) => ({ id: conteudo.id.toString(), titulo: conteudo.titulo }));
    }
    if (role === USER_ROLES.COORDENADOR || role === USER_ROLES.ADMINISTRADOR) {
      const conteudos = await this.prisma.conteudoCatequetico.findMany({
        select: { id: true, titulo: true },
        orderBy: { titulo: 'asc' },
      });
      return conteudos.map((c) => ({ id: c.id.toString(), titulo: c.titulo }));
    }
    throw new ForbiddenException('Sem permissão para listar conteúdos');
  }

  async obterEncontro(id: string, usuarioId: string, role: UserRole) {
    const encontroId = parseId(id);

    const encontro = await this.prisma.encontroCatequetico.findUnique({
      where: { id: encontroId },
      include: {
        turma: {
          select: {
            id: true,
            nome: true,
            local: true,
            etapa: { select: { id: true, nome: true } },
            catequistas: { select: { catequista: { select: { usuarioId: true } } } },
            _count: { select: { catequizandos: true } },
          },
        },
        conteudo: { select: { id: true, titulo: true } },
        frequencias: {
          // O responsável só enxerga a frequência dos próprios filhos, nunca a de outras famílias.
          ...(role === USER_ROLES.RESPONSAVEL && { where: filtroFrequenciasDoResponsavel(role, usuarioId) }),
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
          responsavel: { usuarioId: BigInt(usuarioId) },
        },
      });
      if (!catequizandoFilho) {
        throw new ForbiddenException('Sem acesso a este encontro');
      }
    } else if (role !== USER_ROLES.COORDENADOR && role !== USER_ROLES.ADMINISTRADOR) {
      // Perfil indefinido (por exemplo, usuário com vários perfis) não recebe acesso implícito.
      throw new ForbiddenException('Sem acesso a este encontro');
    }

    const { turma, esperados } = separarTurma({
      ...encontro.turma,
      catequistas: undefined,
    });

    return {
      id: encontro.id.toString(),
      turmaId: encontro.turmaId.toString(),
      conteudoId: encontro.conteudoId.toString(),
      data: encontro.data,
      tema: encontro.tema,
      observacoes: encontro.observacoes,
      turma: { ...turma, catequistas: role === USER_ROLES.RESPONSAVEL ? [] : encontro.turma.catequistas },
      conteudo: encontro.conteudo,
      frequencias: encontro.frequencias.map((f) => ({
        id: f.id.toString(),
        catequizandoId: f.catequizandoId.toString(),
        nomeCatequizando: f.catequizando.nome,
        status: f.status,
      })),
      totalParticipantes: esperados || encontro._count.frequencias,
      chamada: resumoChamada(encontro._count.frequencias, esperados),
      cancelado: estaCancelado(encontro.observacoes),
    };
  }

  async criarEncontro(usuarioId: string, role: UserRole, dto: CriarEncontroDto) {
    const gestor = role === USER_ROLES.ADMINISTRADOR || role === USER_ROLES.COORDENADOR;
    if (!gestor && role !== USER_ROLES.CATEQUISTA) {
      throw new ForbiddenException('Sem permissão para criar encontros');
    }

    const turmaId = parseId(dto.turmaId, 'Turma inválida');
    const exigirConteudo = () => {
      if (!dto.conteudoId) throw new BadRequestException('Informe o conteúdo catequético');
      return parseId(dto.conteudoId, 'Conteúdo inválido');
    };
    let conteudoId: bigint;

    if (role === USER_ROLES.CATEQUISTA) {
      // O Catequista só cria encontros em turma vinculada a ele e com conteúdo liberado a ele.
      const usuario = parseId(usuarioId);
      const turmaVinculada = await this.prisma.turma.findFirst({
        where: { id: turmaId, catequistas: { some: { catequista: { usuarioId: usuario } } } },
        select: { id: true },
      });
      if (!turmaVinculada) {
        throw new ForbiddenException(ERRO_TURMA_SEM_ACESSO);
      }
      conteudoId = exigirConteudo();
      // Liberação individual ativa, ou acesso automático pela etapa DESTA turma (sem restrição individual).
      const compativel = await this.prisma.conteudoCatequetico.findFirst({
        where: { id: conteudoId, ...filtroConteudoAcessivel(usuario, turmaId) },
        select: { id: true },
      });
      if (!compativel) {
        const acessivel = await this.prisma.conteudoCatequetico.findFirst({
          where: { id: conteudoId, ...filtroConteudoAcessivel(usuario) },
          select: { id: true },
        });
        throw new ForbiddenException(acessivel ? ERRO_CONTEUDO_INCOMPATIVEL : ERRO_CONTEUDO_NAO_LIBERADO);
      }
    } else {
      conteudoId = exigirConteudo();
      const turma = await this.prisma.turma.findUnique({ where: { id: turmaId } });
      if (!turma) {
        throw new BadRequestException('Turma não encontrada');
      }
      const conteudo = await this.prisma.conteudoCatequetico.findUnique({ where: { id: conteudoId } });
      if (!conteudo) {
        throw new BadRequestException('Conteúdo não encontrado');
      }
    }

    const data = new Date(dto.data);
    if (isNaN(data.getTime())) {
      throw new BadRequestException('Data inválida');
    }

    // Não pré-cria frequências: AUSENTE só existe quando uma falta é registrada, e a chamada nasce PENDENTE.
    const encontro = await this.prisma.encontroCatequetico.create({
      data: {
        turmaId,
        conteudoId,
        data,
        tema: dto.tema?.trim() || null,
        observacoes: dto.observacoes?.trim() || null,
      },
      include: {
        turma: TURMA_COM_TOTAL,
        conteudo: { select: { id: true, titulo: true } },
      },
    });

    const { turma, esperados } = separarTurma(encontro.turma);
    return {
      id: encontro.id.toString(),
      turmaId: encontro.turmaId.toString(),
      conteudoId: encontro.conteudoId.toString(),
      data: encontro.data,
      tema: encontro.tema,
      observacoes: encontro.observacoes,
      turma,
      conteudo: encontro.conteudo,
      totalParticipantes: esperados,
      chamada: resumoChamada(0, esperados),
    };
  }

  async atualizarEncontro(id: string, usuarioId: string, role: UserRole, dto: AtualizarEncontroDto) {
    if (role !== USER_ROLES.ADMINISTRADOR && role !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException('Sem permissão para editar encontros');
    }

    const encontroId = parseId(id);

    const encontro = await this.prisma.encontroCatequetico.findUnique({
      where: { id: encontroId },
    });

    if (!encontro) {
      throw new NotFoundException('Encontro não encontrado');
    }

    if (dto.conteudoId) {
      const conteudo = await this.prisma.conteudoCatequetico.findUnique({
        where: { id: parseId(dto.conteudoId) },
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
        conteudoId: dto.conteudoId ? parseId(dto.conteudoId) : undefined,
        observacoes: dto.observacoes || undefined,
      },
      include: {
        turma: TURMA_COM_TOTAL,
        conteudo: { select: { id: true, titulo: true } },
        frequencias: { select: { id: true, catequizandoId: true, status: true } },
        _count: { select: { frequencias: true } },
      },
    });

    const { turma, esperados } = separarTurma(encontroAtualizado.turma);
    return {
      id: encontroAtualizado.id.toString(),
      turmaId: encontroAtualizado.turmaId.toString(),
      conteudoId: encontroAtualizado.conteudoId?.toString() || null,
      data: encontroAtualizado.data,
      tema: encontroAtualizado.tema,
      observacoes: encontroAtualizado.observacoes,
      turma,
      conteudo: encontroAtualizado.conteudo,
      totalParticipantes: esperados || encontroAtualizado._count.frequencias,
      chamada: resumoChamada(encontroAtualizado._count.frequencias, esperados),
      cancelado: estaCancelado(encontroAtualizado.observacoes),
    };
  }

  async cancelarEncontro(id: string, usuarioId: string, role: UserRole, dto: CancelarEncontroDto) {
    if (role !== USER_ROLES.ADMINISTRADOR && role !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException('Sem permissão para cancelar encontros');
    }

    const encontroId = parseId(id);

    const encontro = await this.prisma.encontroCatequetico.findUnique({
      where: { id: encontroId },
    });

    if (!encontro) {
      throw new NotFoundException('Encontro não encontrado');
    }

    // Cancelar NÃO apaga a frequência já registrada: o histórico fica preservado e o encontro só é marcado como cancelado.
    if (estaCancelado(encontro.observacoes)) {
      return { id: encontro.id.toString(), status: 'CANCELADO', motivo: dto.motivo };
    }

    const encontroCancelado = await this.prisma.encontroCatequetico.update({
      where: { id: encontroId },
      data: {
        observacoes: `${PREFIXO_CANCELADO} Motivo: ${dto.motivo}. Original: ${encontro.observacoes || ''}`,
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
        where: { catequista: { usuarioId: BigInt(usuarioId) } },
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
        where: { responsavel: { usuarioId: BigInt(usuarioId) } },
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
      // Encontros cancelados não entram na participação; o responsável vê só a participação dos próprios filhos.
      this.prisma.frequencia.findMany({
        where: { encontro: { AND: [where, ENCONTRO_NAO_CANCELADO] }, ...filtroFrequenciasDoResponsavel(role, usuarioId) },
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
