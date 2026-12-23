import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RegistrarFrequenciaDto, AtualizarFrequenciaDto, StatusFrequencia } from './dto/frequencia.dto';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';
import { parseId } from '../../common/utils/parse-id';
import { avaliarFrequencia, carregarConfiguracaoFrequencia } from './alerta-frequencia';
import { ENCONTRO_NAO_CANCELADO, PREFIXO_CANCELADO, estaCancelado, resumoChamada } from './chamada';

const toId = parseId;

function toPage(limit: unknown, offset: unknown) {
  const take = Math.min(Math.max(Math.trunc(Number(limit)) || 20, 1), 100);
  const skip = Math.max(Math.trunc(Number(offset)) || 0, 0);
  return { take, skip };
}

@Injectable()
export class FrequenciaService {
  constructor(private prisma: PrismaService) {}

  async listarEncontros(usuarioId: string, turmaId?: string, limit: number = 20, offset: number = 0) {
    // Obter turmas do catequista
    const turmasCatequista = await this.prisma.turmaCatequista.findMany({
      where: { catequista: { usuarioId: BigInt(usuarioId) } },
      select: { turmaId: true },
    });

    if (turmasCatequista.length === 0) {
      throw new ForbiddenException('Catequista não está vinculado a nenhuma turma');
    }

    const turmaIds = turmasCatequista.map((t) => t.turmaId);
    const filtroTurma = turmaId ? toId(turmaId) : undefined;
    const { take, skip } = toPage(limit, offset);

    // Validar se turma filtrada pertence ao catequista
    if (filtroTurma && !turmaIds.includes(filtroTurma)) {
      throw new ForbiddenException('Sem acesso a esta turma');
    }

    const where: any = {
      turmaId: filtroTurma || { in: turmaIds },
    };

    const [encontros, total] = await Promise.all([
      this.prisma.encontroCatequetico.findMany({
        where,
        include: {
          turma: {
            select: {
              id: true,
              nome: true,
              catequizandos: { select: { id: true, nome: true }, orderBy: { nome: 'asc' } },
            },
          },
          conteudo: { select: { id: true, titulo: true } },
          frequencias: { select: { id: true, status: true, catequizandoId: true } },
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
        // Sem registro = chamada pendente para o catequizando (presenca null); AUSENTE é falta registrada.
        const registros = new Map(enc.frequencias.map((f) => [f.catequizandoId.toString(), f.status]));
        const catequizandos = enc.turma.catequizandos.map((c) => ({
          id: c.id.toString(),
          nome: c.nome,
          presenca: registros.get(c.id.toString()) ?? null,
        }));
        const registrados = catequizandos.filter((c) => c.presenca !== null).length;
        return {
          id: enc.id.toString(),
          turmaId: enc.turmaId.toString(),
          data: enc.data,
          tema: enc.tema,
          turma: { id: enc.turma.id, nome: enc.turma.nome },
          conteudo: enc.conteudo,
          catequizandos,
          totalCatequizandos: catequizandos.length,
          chamada: resumoChamada(registrados, catequizandos.length),
        };
      }),
    };
  }

  async registrarFrequencia(usuarioId: string, dto: RegistrarFrequenciaDto) {
    const encontroId = toId(dto.encontroId);
    const usuario = toId(usuarioId);
    if (!Array.isArray(dto.presencas) || dto.presencas.length === 0) {
      throw new BadRequestException('Informe ao menos uma presença.');
    }
    const presencas = dto.presencas.map((p) => ({ catequizandoId: toId(p.catequizandoId), status: p.status }));
    if (new Set(presencas.map((p) => p.catequizandoId.toString())).size !== presencas.length) {
      throw new BadRequestException('Existem registros duplicados');
    }
    const ids = presencas.map((p) => p.catequizandoId);

    for (let tentativa = 1; ; tentativa++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            const encontro = await tx.encontroCatequetico.findFirst({
              where: { id: encontroId, turma: { catequistas: { some: { catequista: { usuarioId: usuario } } } } },
              select: { turmaId: true, observacoes: true },
            });
            if (!encontro) {
              throw new ForbiddenException('Sem acesso a este encontro');
            }
            if (estaCancelado(encontro.observacoes)) {
              throw new BadRequestException('Encontro cancelado: não é possível registrar frequência');
            }
            const validos = await tx.catequizando.count({ where: { id: { in: ids }, turmaId: encontro.turmaId } });
            if (validos !== ids.length) {
              throw new BadRequestException('Alguns catequizandos não pertencem a esta turma');
            }
            const agora = new Date();
            for (const presenca of presencas) {
              await tx.frequencia.upsert({
                where: { catequizandoId_encontroId: { catequizandoId: presenca.catequizandoId, encontroId } },
                create: {
                  catequizandoId: presenca.catequizandoId,
                  encontroId,
                  status: presenca.status,
                  dataRegistro: agora,
                },
                update: { status: presenca.status, dataRegistro: agora },
              });
            }
            const [registrados, esperados] = await Promise.all([
              tx.frequencia.count({ where: { encontroId, catequizando: { turmaId: encontro.turmaId } } }),
              tx.catequizando.count({ where: { turmaId: encontro.turmaId } }),
            ]);
            return {
              encontroId: dto.encontroId,
              registradas: presencas.length,
              chamada: resumoChamada(registrados, esperados),
              mensagem: 'Frequência registrada com sucesso',
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        // P2034: conflito de serialização; P2002: registro criado ao mesmo tempo por outra chamada.
        const codigo = (error as { code?: string } | null)?.code;
        if (codigo !== 'P2034' && codigo !== 'P2002') throw error;
        if (tentativa >= 3) {
          throw new ConflictException('Outro registro simultâneo alterou esta chamada. Tente novamente.');
        }
      }
    }
  }

  async listarFrequenciaTurma(turmaId: string, userRole: UserRole, limit: number = 20, offset: number = 0) {
    if (userRole === USER_ROLES.SECRETARIA || userRole === USER_ROLES.RESPONSAVEL) {
      throw new ForbiddenException('Sem permissão para visualizar frequência');
    }

    const id = toId(turmaId);
    const { take, skip } = toPage(limit, offset);
    const encontros = await this.prisma.encontroCatequetico.findMany({
      where: { turmaId: id },
      include: {
        turma: { select: { id: true, nome: true, _count: { select: { catequizandos: true } } } },
        frequencias: {
          include: {
            catequizando: { select: { id: true, nome: true } },
          },
        },
      },
      orderBy: { data: 'desc' },
      take,
      skip,
    });

    const total = await this.prisma.encontroCatequetico.count({ where: { turmaId: id } });

    return {
      total,
      frequencias: encontros.map((enc) => {
        const presentes = enc.frequencias.filter((f) => f.status === StatusFrequencia.PRESENTE).length;
        const ausentes = enc.frequencias.filter((f) => f.status === StatusFrequencia.AUSENTE).length;
        const justificados = enc.frequencias.filter((f) => f.status === StatusFrequencia.JUSTIFICADO).length;
        const total = enc.frequencias.length;
        const percentual = total > 0 ? Math.round((presentes / total) * 100) : 0;

        return {
          encontroId: enc.id.toString(),
          data: enc.data,
          tema: enc.tema,
          total,
          presentes,
          ausentes,
          justificados,
          percentual,
          chamada: resumoChamada(total, enc.turma?._count?.catequizandos ?? total),
        };
      }),
    };
  }

  private exigirCoordenacao(userRole: UserRole) {
    if (userRole !== USER_ROLES.COORDENADOR && userRole !== USER_ROLES.ADMINISTRADOR) {
      throw new ForbiddenException('Sem permissão para visualizar frequência da turma');
    }
  }

  /**
   * Acompanhamento para o Dashboard (Coordenador/Administrador), com os mesmos critérios das estatísticas da turma:
   * encontros cancelados ficam de fora; chamada PENDENTE = nenhum registro, PARCIAL = parte da turma.
   * Só entram encontros que já aconteceram (data anterior a agora): encontro futuro não é chamada pendente.
   * Turma sem catequizandos não tem chamada a fazer.
   */
  async acompanhamento(userRole: UserRole, agora: Date = new Date()) {
    this.exigirCoordenacao(userRole);
    // limite e mínimo vêm do banco a cada consulta: salvar a configuração reflete nos alertas na hora
    const { limitePercentual: limite, minimoRegistros } = await carregarConfiguracaoFrequencia(this.prisma);

    const turmas = await this.prisma.turma.findMany({
      select: { id: true, nome: true, _count: { select: { catequizandos: true } } },
      orderBy: [{ nome: 'asc' }, { id: 'asc' }],
    });
    const comAlunos = turmas.filter((t) => t._count.catequizandos > 0);
    const ids = comAlunos.map((t) => t.id);
    // mesmo critério de ENCONTRO_NAO_CANCELADO, sem `as const` (o Prisma não aceita o tipo readonly)
    const naoCancelados = { OR: [{ observacoes: null }, { NOT: { observacoes: { startsWith: PREFIXO_CANCELADO } } }] };

    const [encontros, porCatequizando] = ids.length
      ? await Promise.all([
          this.prisma.encontroCatequetico.findMany({
            where: { turmaId: { in: ids }, data: { lt: agora }, AND: [naoCancelados] },
            select: { id: true, turmaId: true, _count: { select: { frequencias: true } } },
          }),
          this.prisma.frequencia.groupBy({
            by: ['catequizandoId', 'status'],
            where: { encontro: { turmaId: { in: ids }, ...naoCancelados }, catequizando: { turmaId: { in: ids } } },
            _count: { _all: true },
          }),
        ])
      : [[], []];

    const resumoTurma = new Map(
      comAlunos.map((t) => [t.id.toString(), { turmaId: t.id.toString(), nome: t.nome, pendentes: 0, parciais: 0, abaixoDoLimite: 0 }]),
    );
    const esperadosPorTurma = new Map(comAlunos.map((t) => [t.id.toString(), t._count.catequizandos]));
    for (const e of encontros) {
      const chave = e.turmaId.toString();
      const situacao = resumoChamada(e._count.frequencias, esperadosPorTurma.get(chave) ?? 0).situacao;
      const resumo = resumoTurma.get(chave);
      if (!resumo) continue;
      if (situacao === 'PENDENTE') resumo.pendentes++;
      else if (situacao === 'PARCIAL') resumo.parciais++;
    }

    const contagem = new Map<string, { presentes: number; total: number }>();
    for (const g of porCatequizando) {
      const chave = g.catequizandoId.toString();
      const atual = contagem.get(chave) ?? { presentes: 0, total: 0 };
      atual.total += g._count._all;
      if (g.status === StatusFrequencia.PRESENTE) atual.presentes += g._count._all;
      contagem.set(chave, atual);
    }
    const alunos = contagem.size
      ? await this.prisma.catequizando.findMany({
          where: { id: { in: [...contagem.keys()].map((k) => BigInt(k)) } },
          select: { id: true, nome: true, turmaId: true },
        })
      : [];
    const abaixo = alunos
      .map((a) => {
        const c = contagem.get(a.id.toString()) ?? { presentes: 0, total: 0 };
        return { a, c, ...avaliarFrequencia(c.presentes, c.total, limite, minimoRegistros) };
      })
      .filter((x) => x.abaixoDoLimite && x.a.turmaId)
      .sort((x, y) => x.percentualPresenca - y.percentualPresenca || x.a.nome.localeCompare(y.a.nome, 'pt-BR'));
    for (const x of abaixo) {
      const resumo = resumoTurma.get(x.a.turmaId!.toString());
      if (resumo) resumo.abaixoDoLimite++;
    }

    const turmasAcompanhadas = [...resumoTurma.values()].filter((t) => t.pendentes || t.parciais || t.abaixoDoLimite);
    return {
      limitePercentual: limite,
      minimoRegistros,
      geradoEm: agora.toISOString(),
      catequizandosAbaixoDoLimite: {
        total: abaixo.length,
        itens: abaixo.slice(0, 10).map((x) => ({
          catequizandoId: x.a.id.toString(),
          nome: x.a.nome,
          turmaId: x.a.turmaId!.toString(),
          turmaNome: resumoTurma.get(x.a.turmaId!.toString())?.nome ?? '',
          percentualPresenca: x.percentualPresenca,
          registros: x.c.total,
        })),
      },
      chamadas: {
        pendentes: [...resumoTurma.values()].reduce((n, t) => n + t.pendentes, 0),
        parciais: [...resumoTurma.values()].reduce((n, t) => n + t.parciais, 0),
        turmasComPendencia: [...resumoTurma.values()].filter((t) => t.pendentes || t.parciais).length,
      },
      turmas: turmasAcompanhadas,
    };
  }

  /** Registros individuais de frequência da turma (uma linha por catequizando/encontro), para análise da coordenação. */
  async listarRegistrosTurma(turmaId: string, userRole: UserRole, limit: number = 50, offset: number = 0) {
    this.exigirCoordenacao(userRole);
    const id = toId(turmaId);
    const { take, skip } = toPage(limit, offset);
    const where = { encontro: { turmaId: id } };

    const [registros, total] = await Promise.all([
      this.prisma.frequencia.findMany({
        where,
        include: {
          catequizando: { select: { id: true, nome: true } },
          encontro: { select: { id: true, data: true, tema: true } },
        },
        orderBy: [{ encontro: { data: 'desc' } }, { id: 'asc' }],
        take,
        skip,
      }),
      this.prisma.frequencia.count({ where }),
    ]);

    return {
      total,
      frequencias: registros.map((f) => ({
        id: f.id.toString(),
        catequizandoId: f.catequizandoId.toString(),
        catequizandoNome: f.catequizando.nome,
        encontroId: f.encontroId.toString(),
        encontroData: f.encontro.data,
        tema: f.encontro.tema,
        status: f.status,
        dataRegistro: f.dataRegistro,
      })),
    };
  }

  /** Estatísticas consolidadas de frequência da turma. Encontros cancelados não entram nas contagens de chamada. */
  async estatisticasTurma(turmaId: string, userRole: UserRole) {
    this.exigirCoordenacao(userRole);
    const id = toId(turmaId);

    const turma = await this.prisma.turma.findUnique({
      where: { id },
      select: { id: true, nome: true, _count: { select: { catequizandos: true } } },
    });
    if (!turma) {
      throw new NotFoundException('Turma não encontrada');
    }

    // observacoes é opcional: NOT LIKE descartaria as linhas NULL, por isso o OR explícito.
    const naoCancelados = {
      turmaId: id,
      OR: [{ observacoes: null }, { NOT: { observacoes: { startsWith: PREFIXO_CANCELADO } } }],
    };

    const [encontros, porStatus, porCatequizando] = await Promise.all([
      this.prisma.encontroCatequetico.findMany({
        where: { turmaId: id },
        select: { id: true, observacoes: true, _count: { select: { frequencias: true } } },
      }),
      this.prisma.frequencia.groupBy({
        by: ['status'],
        where: { encontro: naoCancelados },
        _count: { _all: true },
      }),
      this.prisma.frequencia.groupBy({
        by: ['catequizandoId', 'status'],
        where: { encontro: naoCancelados },
        _count: { _all: true },
      }),
    ]);

    const esperados = turma._count.catequizandos;
    const ativos = encontros.filter((e) => !estaCancelado(e.observacoes));
    const chamadas = { pendentes: 0, parciais: 0, concluidas: 0 };
    for (const e of ativos) {
      const situacao = resumoChamada(e._count.frequencias, esperados).situacao;
      if (situacao === 'PENDENTE') chamadas.pendentes++;
      else if (situacao === 'PARCIAL') chamadas.parciais++;
      else chamadas.concluidas++;
    }

    const contar = (status: string) => porStatus.find((g) => g.status === status)?._count._all ?? 0;
    const presentes = contar(StatusFrequencia.PRESENTE);
    const ausentes = contar(StatusFrequencia.AUSENTE);
    const justificados = contar(StatusFrequencia.JUSTIFICADO);
    const totalRegistros = presentes + ausentes + justificados;
    const percentual = (parte: number, todo: number) => (todo > 0 ? Math.round((parte / todo) * 100) : 0);

    const acumulado = new Map<string, { presentes: number; ausentes: number; justificados: number }>();
    for (const g of porCatequizando) {
      const chave = g.catequizandoId.toString();
      const atual = acumulado.get(chave) ?? { presentes: 0, ausentes: 0, justificados: 0 };
      if (g.status === StatusFrequencia.PRESENTE) atual.presentes += g._count._all;
      else if (g.status === StatusFrequencia.AUSENTE) atual.ausentes += g._count._all;
      else atual.justificados += g._count._all;
      acumulado.set(chave, atual);
    }
    const nomes = acumulado.size
      ? await this.prisma.catequizando.findMany({
          where: { id: { in: [...acumulado.keys()].map((k) => BigInt(k)) } },
          select: { id: true, nome: true },
        })
      : [];
    const nomePorId = new Map<string, string>(
      nomes.map((c: { id: bigint; nome: string }) => [c.id.toString(), c.nome]),
    );

    return {
      turma: { id: turma.id.toString(), nome: turma.nome, totalCatequizandos: esperados },
      totalEncontros: ativos.length,
      encontrosCancelados: encontros.length - ativos.length,
      chamadas,
      totalRegistros,
      presentes,
      ausentes,
      justificados,
      percentualPresenca: percentual(presentes, totalRegistros),
      percentualFaltas: percentual(ausentes, totalRegistros),
      percentualJustificados: percentual(justificados, totalRegistros),
      porCatequizando: [...acumulado.entries()]
        .map(([catequizandoId, c]) => {
          const total = c.presentes + c.ausentes + c.justificados;
          return {
            catequizandoId,
            nome: nomePorId.get(catequizandoId) ?? '',
            ...c,
            total,
            percentualPresenca: percentual(c.presentes, total),
          };
        })
        .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')),
    };
  }

  async listarFrequenciaCatequizando(
    catequizandoId: string,
    userRole: UserRole,
    usuarioId: string,
    turmaId?: string,
    limit: number = 20,
    offset: number = 0,
  ) {
    const id = toId(catequizandoId);
    const { take, skip } = toPage(limit, offset);

    // Validar permissão
    if (userRole === USER_ROLES.RESPONSAVEL) {
      // responsavelId guarda o id do Responsável, não o do usuário: a checagem é pelo usuário dono do cadastro.
      const filho = await this.prisma.catequizando.findFirst({
        where: { id, responsavel: { usuarioId: BigInt(usuarioId) } },
        select: { id: true },
      });

      if (!filho) {
        throw new ForbiddenException('Sem acesso a este catequizando');
      }
    } else if (userRole === USER_ROLES.SECRETARIA) {
      throw new ForbiddenException('Sem permissão para visualizar frequência');
    }

    const catequizando = await this.prisma.catequizando.findUnique({
      where: { id },
      select: { id: true, nome: true, turmaId: true },
    });

    if (!catequizando) {
      throw new NotFoundException('Catequizando não encontrado');
    }

    // Somente registros válidos: encontros cancelados não contam. Chamada pendente = sem registro (nunca vira ausência).
    const filtroTurma = turmaId ? { turmaId: toId(turmaId) } : catequizando.turmaId ? { turmaId: catequizando.turmaId } : {};
    const where: any = {
      catequizandoId: id,
      encontro: { AND: [filtroTurma, ENCONTRO_NAO_CANCELADO] },
    };

    const [frequencias, total, presentes, ausentes, justificados] = await Promise.all([
      this.prisma.frequencia.findMany({
        where,
        include: {
          encontro: { select: { id: true, data: true, tema: true, turma: { select: { id: true, nome: true } } } },
          justificativas: { select: { id: true, status: true, motivo: true } },
        },
        orderBy: { encontro: { data: 'desc' } },
        take,
        skip,
      }),
      this.prisma.frequencia.count({ where }),
      // Totais sobre TODOS os registros válidos, não só sobre a página devolvida.
      this.prisma.frequencia.count({ where: { ...where, status: StatusFrequencia.PRESENTE } }),
      this.prisma.frequencia.count({ where: { ...where, status: StatusFrequencia.AUSENTE } }),
      this.prisma.frequencia.count({ where: { ...where, status: StatusFrequencia.JUSTIFICADO } }),
    ]);

    const percentual = total > 0 ? Math.round((presentes / total) * 100) : 0;

    return {
      total,
      catequizando: {
        id: catequizando.id.toString(),
        nome: catequizando.nome,
        turmaId: catequizando.turmaId?.toString(),
        totalEncontros: total,
        presentes,
        ausentes,
        justificados,
        percentual,
      },
      frequencias: frequencias.map((f) => ({
        id: f.id.toString(),
        data: f.encontro.data,
        tema: f.encontro.tema,
        turma: f.encontro.turma ? { id: f.encontro.turma.id.toString(), nome: f.encontro.turma.nome } : null,
        status: f.status,
        justificativa: f.justificativas.length > 0 ? f.justificativas[0] : null,
      })),
    };
  }

  async atualizarFrequencia(frequenciaId: string, userRole: UserRole, usuarioId: string, dto: AtualizarFrequenciaDto) {
    const id = toId(frequenciaId);

    const frequencia = await this.prisma.frequencia.findUnique({
      where: { id },
      include: {
        encontro: {
          include: {
            turma: { include: { catequistas: { include: { catequista: { select: { usuarioId: true } } } } } },
          },
        },
      },
    });

    if (!frequencia) {
      throw new NotFoundException('Frequência não encontrada');
    }

    // Validar permissão
    const temAcesso =
      userRole === USER_ROLES.ADMINISTRADOR ||
      userRole === USER_ROLES.COORDENADOR ||
      (userRole === USER_ROLES.CATEQUISTA &&
        frequencia.encontro.turma.catequistas.some((c) => c.catequista.usuarioId === BigInt(usuarioId)));

    if (!temAcesso) {
      throw new ForbiddenException('Sem permissão para atualizar frequência');
    }

    const atualizada = await this.prisma.frequencia.update({
      where: { id },
      data: { status: dto.status, dataRegistro: new Date() },
      include: { justificativas: true },
    });

    // Se foi para JUSTIFICADO e tem motivo, criar justificativa
    if (dto.status === StatusFrequencia.JUSTIFICADO && dto.motivo) {
      await this.prisma.justificativa.create({
        data: {
          frequenciaId: id,
          motivo: dto.motivo,
          status: 'PENDENTE',
        },
      });
    }

    return {
      id: atualizada.id.toString(),
      status: atualizada.status,
      dataRegistro: atualizada.dataRegistro,
    };
  }
}
