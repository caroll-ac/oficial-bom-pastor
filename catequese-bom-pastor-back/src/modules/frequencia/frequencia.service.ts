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
import { ENCONTRO_NAO_CANCELADO, PREFIXO_CANCELADO, estaCancelado } from './chamada';
import { avaliarEncontros, paraResposta } from './composicao-historica';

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
          turma: { select: { id: true, nome: true } },
          conteudo: { select: { id: true, titulo: true } },
          frequencias: {
            select: {
              id: true,
              status: true,
              catequizandoId: true,
              justificativas: { select: { motivo: true }, orderBy: { id: 'desc' }, take: 1 },
            },
          },
        },
        orderBy: { data: 'desc' },
        take,
        skip,
      }),
      this.prisma.encontroCatequetico.count({ where }),
    ]);

    // Participantes = quem tinha vínculo com a turma NA DATA do encontro (mesma regra da gravação em registrarFrequencia).
    const historicas = await avaliarEncontros(this.prisma, encontros);
    const idsNecessarios = new Set<string>();
    for (const enc of encontros) {
      historicas.get(enc.id.toString())!.esperadosIds.forEach((id) => idsNecessarios.add(id));
      enc.frequencias.forEach((f) => idsNecessarios.add(f.catequizandoId.toString()));
    }
    const nomes = idsNecessarios.size
      ? await this.prisma.catequizando.findMany({
          where: { id: { in: [...idsNecessarios].map((id) => BigInt(id)) } },
          select: { id: true, nome: true },
        })
      : [];
    const nomePorId = new Map<string, string>(nomes.map((c) => [c.id.toString(), c.nome]));
    const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR');

    // Entradas e saídas da turma (só datas e tipo, sem nome de outra turma): rótulos "Entrou em" / "Transferido em".
    const turmasListadas = [...new Set(encontros.map((enc) => enc.turmaId))];
    const periodos = turmasListadas.length
      ? await this.prisma.catequizandoTurmaVinculo.findMany({
          where: { turmaId: { in: turmasListadas } },
          select: { catequizandoId: true, turmaId: true, inicioEm: true, fimEm: true, encerramento: true },
          orderBy: { id: 'asc' },
        })
      : [];
    const movimentacoes = (Array.isArray(periodos) ? periodos : []).map((p) => ({
      catequizandoId: p.catequizandoId.toString(),
      turmaId: p.turmaId.toString(),
      entrouEm: p.inicioEm ?? null,
      saiuEm: p.fimEm ?? null,
      saida: p.encerramento ?? null,
    }));

    return {
      total,
      movimentacoes,
      encontros: encontros.map((enc) => {
        // Sem registro = chamada pendente para o catequizando (presenca null); AUSENTE é falta registrada.
        const registros = new Map(enc.frequencias.map((f) => [f.catequizandoId.toString(), f.status]));
        const motivos = new Map(
          enc.frequencias.map((f) => [f.catequizandoId.toString(), f.justificativas?.[0]?.motivo ?? null] as const),
        );
        const historica = historicas.get(enc.id.toString())!;
        const elegiveis = new Set(historica.esperadosIds);
        const catequizandos = historica.esperadosIds
          .map((id) => ({
            id,
            nome: nomePorId.get(id) ?? '',
            presenca: registros.get(id) ?? null,
            motivo: motivos.get(id) ?? null,
          }))
          .sort(porNome);
        // Frequência já gravada de quem não era da turma na data: preservada e visível, mas não editável.
        const registrosForaDoVinculo = enc.frequencias
          .filter((f) => !elegiveis.has(f.catequizandoId.toString()))
          .map((f) => ({
            id: f.catequizandoId.toString(),
            nome: nomePorId.get(f.catequizandoId.toString()) ?? '',
            presenca: f.status,
            motivo: motivos.get(f.catequizandoId.toString()) ?? null,
          }))
          .sort(porNome);
        return {
          id: enc.id.toString(),
          turmaId: enc.turmaId.toString(),
          data: enc.data,
          tema: enc.tema,
          // Observações do encontro (anotadas pelo catequista); no cancelado o texto guarda o marcador de cancelamento.
          observacoes: estaCancelado(enc.observacoes) ? null : (enc.observacoes ?? null),
          turma: { id: enc.turma.id, nome: enc.turma.nome },
          conteudo: enc.conteudo,
          catequizandos,
          registrosForaDoVinculo,
          totalCatequizandos: catequizandos.length,
          cancelado: estaCancelado(enc.observacoes),
          chamada: paraResposta(historica),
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
    const presencas = dto.presencas.map((p) => ({
      catequizandoId: toId(p.catequizandoId),
      status: p.status,
      motivo: typeof p.motivo === 'string' ? p.motivo.trim() : '',
    }));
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
              select: { turmaId: true, data: true, observacoes: true },
            });
            if (!encontro) {
              throw new ForbiddenException('Sem acesso a este encontro');
            }
            if (estaCancelado(encontro.observacoes)) {
              throw new BadRequestException('Encontro cancelado: não é possível registrar frequência');
            }
            // Elegíveis = quem tinha vínculo com a turma NA DATA do encontro (inicioEm <= data < fimEm): não registra
            // quem entrou depois nem quem já tinha saído. Registros existentes não são tocados.
            const avaliadas = await avaliarEncontros(tx, [
              { id: encontroId, turmaId: encontro.turmaId, data: encontro.data },
            ]);
            const elegiveis = new Set(avaliadas.get(encontroId.toString())!.esperadosIds);
            if (ids.some((id) => !elegiveis.has(id.toString()))) {
              throw new BadRequestException('Alguns catequizandos não pertenciam a esta turma na data do encontro');
            }
            // Justificar exige o motivo, salvo se a frequência já estava justificada com motivo registrado.
            const semMotivo = presencas.filter((p) => p.status === StatusFrequencia.JUSTIFICADO && !p.motivo);
            if (semMotivo.length > 0) {
              const jaJustificadas = await tx.frequencia.findMany({
                where: {
                  encontroId,
                  catequizandoId: { in: semMotivo.map((p) => p.catequizandoId) },
                  status: StatusFrequencia.JUSTIFICADO,
                  justificativas: { some: {} },
                },
                select: { catequizandoId: true },
              });
              const ok = new Set((Array.isArray(jaJustificadas) ? jaJustificadas : []).map((f) => f.catequizandoId.toString()));
              if (semMotivo.some((p) => !ok.has(p.catequizandoId.toString()))) {
                throw new BadRequestException('Informe o motivo da justificativa de cada falta justificada');
              }
            }
            const agora = new Date();
            for (const presenca of presencas) {
              const gravada = await tx.frequencia.upsert({
                where: { catequizandoId_encontroId: { catequizandoId: presenca.catequizandoId, encontroId } },
                create: {
                  catequizandoId: presenca.catequizandoId,
                  encontroId,
                  status: presenca.status,
                  dataRegistro: agora,
                },
                update: { status: presenca.status, dataRegistro: agora },
                select: { id: true },
              });
              if (presenca.status === StatusFrequencia.JUSTIFICADO && presenca.motivo) {
                const existente = await tx.justificativa.findFirst({ where: { frequenciaId: gravada.id }, select: { id: true } });
                if (existente) {
                  await tx.justificativa.update({ where: { id: existente.id }, data: { motivo: presenca.motivo } });
                } else {
                  await tx.justificativa.create({ data: { frequenciaId: gravada.id, motivo: presenca.motivo, status: 'PENDENTE' } });
                }
              }
            }
            const historica = (
              await avaliarEncontros(tx, [{ id: encontroId, turmaId: encontro.turmaId, data: encontro.data }])
            ).get(encontroId.toString())!;
            return {
              encontroId: dto.encontroId,
              registradas: presencas.length,
              chamada: paraResposta(historica),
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
        turma: { select: { id: true, nome: true } },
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
    const historicas = await avaliarEncontros(this.prisma, encontros);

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
          chamada: paraResposta(historicas.get(enc.id.toString())!),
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
    // Percentuais por catequizando seguem a turma atual (fórmula inalterada); as chamadas usam a composição histórica,
    // então turmas sem membros hoje também entram (podem ter encontros antigos com chamada pendente).
    const comAlunos = turmas.filter((t) => t._count.catequizandos > 0);
    const ids = comAlunos.map((t) => t.id);
    const todasIds = turmas.map((t) => t.id);
    // mesmo critério de ENCONTRO_NAO_CANCELADO, sem `as const` (o Prisma não aceita o tipo readonly)
    const naoCancelados = { OR: [{ observacoes: null }, { NOT: { observacoes: { startsWith: PREFIXO_CANCELADO } } }] };

    const [encontros, porCatequizando] = await Promise.all([
      todasIds.length
        ? this.prisma.encontroCatequetico.findMany({
            where: { turmaId: { in: todasIds }, data: { lt: agora }, AND: [naoCancelados] },
            select: { id: true, turmaId: true, data: true },
          })
        : [],
      ids.length
        ? this.prisma.frequencia.groupBy({
            by: ['catequizandoId', 'status'],
            where: { encontro: { turmaId: { in: ids }, ...naoCancelados }, catequizando: { turmaId: { in: ids } } },
            _count: { _all: true },
          })
        : [],
    ]);
    const historicas = await avaliarEncontros(this.prisma, encontros);

    const resumoTurma = new Map(
      turmas.map((t) => [
        t.id.toString(),
        {
          turmaId: t.id.toString(),
          nome: t.nome,
          pendentes: 0,
          parciais: 0,
          abaixoDoLimite: 0,
          legadas: 0,
          necessitamRevisao: 0,
        },
      ]),
    );
    for (const e of encontros) {
      const resumo = resumoTurma.get(e.turmaId.toString());
      const historica = historicas.get(e.id.toString());
      // Sem catequizando na turma naquela data não há chamada a fazer.
      if (!resumo || !historica || historica.semParticipantes) continue;
      if (historica.situacao === 'PENDENTE') resumo.pendentes++;
      else if (historica.situacao === 'PARCIAL') resumo.parciais++;
      if (historica.confiabilidade === 'LEGADA') resumo.legadas++;
      else if (historica.confiabilidade === 'NECESSITA_REVISAO') resumo.necessitamRevisao++;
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

    const turmasAcompanhadas = [...resumoTurma.values()].filter(
      (t) => t.pendentes || t.parciais || t.abaixoDoLimite || t.necessitamRevisao,
    );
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
        // Confiabilidade das chamadas analisadas (encontros passados, não cancelados, de turmas com participantes na data)
        legadas: [...resumoTurma.values()].reduce((n, t) => n + t.legadas, 0),
        necessitamRevisao: [...resumoTurma.values()].reduce((n, t) => n + t.necessitamRevisao, 0),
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
        select: { id: true, turmaId: true, data: true, observacoes: true },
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
    const historicas = await avaliarEncontros(this.prisma, ativos);
    const chamadas = { pendentes: 0, parciais: 0, concluidas: 0 };
    const confiabilidade = { confirmadas: 0, legadas: 0, necessitamRevisao: 0 };
    for (const e of ativos) {
      const historica = historicas.get(e.id.toString())!;
      // Sem catequizando na turma naquela data não há chamada a fazer: fica fora das três contagens.
      if (!historica.semParticipantes) {
        if (historica.situacao === 'PENDENTE') chamadas.pendentes++;
        else if (historica.situacao === 'PARCIAL') chamadas.parciais++;
        else chamadas.concluidas++;
      }
      if (historica.confiabilidade === 'CONFIRMADA') confiabilidade.confirmadas++;
      else if (historica.confiabilidade === 'LEGADA') confiabilidade.legadas++;
      else confiabilidade.necessitamRevisao++;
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
      confiabilidade,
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
    const filtroTurma = turmaId
      ? { turmaId: toId(turmaId) }
      : catequizando.turmaId
        ? { turmaId: catequizando.turmaId }
        : {};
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
