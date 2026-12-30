import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CriarEncontroDto, AtualizarEncontroDto, CancelarEncontroDto } from './dto/encontro.dto';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';
import { normalizarPaginacao } from '../../common/utils/paginacao';
import { parseId } from '../../common/utils/parse-id';
import { filtroConteudoAcessivel } from '../conteudos/acesso-conteudo';
import { ENCONTRO_NAO_CANCELADO, PREFIXO_CANCELADO, detalhesCancelamento, estaCancelado } from '../frequencia/chamada';
import { avaliarEncontros, paraResposta } from '../frequencia/composicao-historica';

export const ERRO_CATEQUISTA_NAO_CRIA = 'Catequistas não criam encontros: solicite à coordenação.';
export const ERRO_CATEQUISTA_SO_DATA_E_OBS = 'O catequista altera apenas a data e as observações do encontro.';
export const ERRO_TURMA_SEM_ACESSO = 'Sem acesso a esta turma';
export const ERRO_CONTEUDO_NAO_LIBERADO = 'Conteúdo não liberado para este catequista';
export const ERRO_CONTEUDO_INCOMPATIVEL = 'Conteúdo não compatível com a etapa desta turma';
export const ERRO_ENCONTRO_CANCELADO = 'Encontro cancelado não pode ser editado.';
export const ERRO_EDICAO_COM_CHAMADA =
  'Com a chamada já registrada, a data e o conteúdo do encontro não podem ser alterados. Tema e observações continuam editáveis.';

const TURMA_COM_TOTAL = {
  select: { id: true, nome: true, local: true },
} as const;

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

    // Composição histórica: quem era esperado em cada encontro é quem tinha vínculo com a turma na data dele.
    const chamadas = await avaliarEncontros(this.prisma, encontros);

    return {
      total,
      encontros: encontros.map((enc) => {
        const turma = enc.turma;
        const historica = chamadas.get(enc.id.toString())!;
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
          totalParticipantes: historica.esperados || enc._count.frequencias,
          chamada: paraResposta(historica),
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
          },
        },
        conteudo: { select: { id: true, titulo: true } },
        frequencias: {
          // O responsável só enxerga a frequência dos próprios filhos, nunca a de outras famílias.
          ...(role === USER_ROLES.RESPONSAVEL && { where: filtroFrequenciasDoResponsavel(role, usuarioId) }),
          include: {
            catequizando: { select: { id: true, nome: true } },
            justificativas: { select: { motivo: true }, orderBy: { id: 'desc' }, take: 1 },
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

    const { catequistas, ...turma } = encontro.turma;
    const historica = (await avaliarEncontros(this.prisma, [encontro])).get(encontro.id.toString())!;

    return {
      id: encontro.id.toString(),
      turmaId: encontro.turmaId.toString(),
      conteudoId: encontro.conteudoId.toString(),
      data: encontro.data,
      tema: encontro.tema,
      observacoes: encontro.observacoes,
      turma: { ...turma, catequistas: role === USER_ROLES.RESPONSAVEL ? [] : catequistas },
      conteudo: encontro.conteudo,
      frequencias: encontro.frequencias.map((f) => ({
        id: f.id.toString(),
        catequizandoId: f.catequizandoId.toString(),
        nomeCatequizando: f.catequizando.nome,
        status: f.status,
        // Motivo da justificativa: informação da equipe, não é enviada ao responsável.
        motivo: role === USER_ROLES.RESPONSAVEL ? null : (f.justificativas?.[0]?.motivo ?? null),
      })),
      totalParticipantes: historica.esperados || encontro._count.frequencias,
      chamada: paraResposta(historica),
      cancelado: estaCancelado(encontro.observacoes),
      ...detalhesCancelamento(encontro.observacoes),
    };
  }

  async criarEncontro(_usuarioId: string, role: UserRole, dto: CriarEncontroDto) {
    // Só a coordenação cria encontros; o catequista remarca a data e anota observações nos que já existem.
    if (role !== USER_ROLES.ADMINISTRADOR && role !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException(ERRO_CATEQUISTA_NAO_CRIA);
    }

    const turmaId = parseId(dto.turmaId, 'Turma inválida');
    if (!dto.conteudoId) throw new BadRequestException('Informe o conteúdo catequético');
    const conteudoId = parseId(dto.conteudoId, 'Conteúdo inválido');
    const turma = await this.prisma.turma.findUnique({ where: { id: turmaId } });
    if (!turma) {
      throw new BadRequestException('Turma não encontrada');
    }
    const conteudo = await this.prisma.conteudoCatequetico.findUnique({ where: { id: conteudoId } });
    if (!conteudo) {
      throw new BadRequestException('Conteúdo não encontrado');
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

    const historica = (await avaliarEncontros(this.prisma, [encontro])).get(encontro.id.toString())!;
    return {
      id: encontro.id.toString(),
      turmaId: encontro.turmaId.toString(),
      conteudoId: encontro.conteudoId.toString(),
      data: encontro.data,
      tema: encontro.tema,
      observacoes: encontro.observacoes,
      turma: encontro.turma,
      conteudo: encontro.conteudo,
      totalParticipantes: historica.esperados,
      chamada: paraResposta(historica),
    };
  }

  async atualizarEncontro(id: string, usuarioId: string, role: UserRole, dto: AtualizarEncontroDto) {
    const gestor = role === USER_ROLES.ADMINISTRADOR || role === USER_ROLES.COORDENADOR;
    if (!gestor && role !== USER_ROLES.CATEQUISTA) {
      throw new ForbiddenException('Sem permissão para editar encontros');
    }

    const encontroId = parseId(id);

    const encontro = await this.prisma.encontroCatequetico.findUnique({
      where: { id: encontroId },
      select: {
        id: true,
        turmaId: true,
        conteudoId: true,
        data: true,
        observacoes: true,
        _count: { select: { frequencias: true } },
      },
    });

    if (!encontro) {
      throw new NotFoundException('Encontro não encontrado');
    }

    // O cancelamento vive no prefixo de `observacoes`: editar um encontro cancelado apagaria esse marcador.
    if (estaCancelado(encontro.observacoes)) {
      throw new ConflictException(ERRO_ENCONTRO_CANCELADO);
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

    if (role === USER_ROLES.CATEQUISTA) {
      await this.validarVinculoDoCatequista(usuarioId, encontro.turmaId);
      if (dto.tema !== undefined || dto.conteudoId !== undefined) {
        throw new ForbiddenException(ERRO_CATEQUISTA_SO_DATA_E_OBS);
      }
    }

    // Com chamada registrada, data e conteúdo valem para TODOS os perfis: mudá-los reescreveria o histórico de frequência.
    const conteudoMudou = !!dto.conteudoId && parseId(dto.conteudoId) !== encontro.conteudoId;
    // Compara no minuto: o campo de data e hora do formulário não envia segundos nem milissegundos.
    const minuto = (valor: Date) => Math.floor(valor.getTime() / 60000);
    const dataMudou = !!dto.data && minuto(new Date(dto.data)) !== minuto(encontro.data);
    if ((encontro._count?.frequencias ?? 0) > 0 && (conteudoMudou || dataMudou)) {
      throw new ForbiddenException(ERRO_EDICAO_COM_CHAMADA);
    }

    const encontroAtualizado = await this.prisma.encontroCatequetico.update({
      where: { id: encontroId },
      data: {
        data: dto.data ? new Date(dto.data) : undefined,
        tema: dto.tema?.trim() || undefined,
        conteudoId: dto.conteudoId ? parseId(dto.conteudoId) : undefined,
        // Texto vazio limpa as observações; campo ausente mantém o valor atual.
        observacoes: dto.observacoes === undefined ? undefined : dto.observacoes.trim() || null,
      },
      include: {
        turma: TURMA_COM_TOTAL,
        conteudo: { select: { id: true, titulo: true } },
        frequencias: { select: { id: true, catequizandoId: true, status: true } },
        _count: { select: { frequencias: true } },
      },
    });

    const historica = (await avaliarEncontros(this.prisma, [encontroAtualizado])).get(
      encontroAtualizado.id.toString(),
    )!;
    return {
      id: encontroAtualizado.id.toString(),
      turmaId: encontroAtualizado.turmaId.toString(),
      conteudoId: encontroAtualizado.conteudoId?.toString() || null,
      data: encontroAtualizado.data,
      tema: encontroAtualizado.tema,
      observacoes: encontroAtualizado.observacoes,
      turma: encontroAtualizado.turma,
      conteudo: encontroAtualizado.conteudo,
      totalParticipantes: historica.esperados || encontroAtualizado._count.frequencias,
      chamada: paraResposta(historica),
      cancelado: estaCancelado(encontroAtualizado.observacoes),
    };
  }

  /** O catequista só edita encontros de turma vinculada a ele. */
  private async validarVinculoDoCatequista(usuarioId: string, turmaId: bigint) {
    const turmaVinculada = await this.prisma.turma.findFirst({
      where: { id: turmaId, catequistas: { some: { catequista: { usuarioId: parseId(usuarioId) } } } },
      select: { id: true },
    });
    if (!turmaVinculada) {
      throw new ForbiddenException(ERRO_TURMA_SEM_ACESSO);
    }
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
        where: {
          encontro: { AND: [where, ENCONTRO_NAO_CANCELADO] },
          ...filtroFrequenciasDoResponsavel(role, usuarioId),
        },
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
