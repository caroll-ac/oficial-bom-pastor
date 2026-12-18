import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RegistrarFrequenciaDto, AtualizarFrequenciaDto, StatusFrequencia } from './dto/frequencia.dto';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';

@Injectable()
export class FrequenciaService {
  constructor(private prisma: PrismaService) {}

  async listarEncontros(usuarioId: string, turmaId?: string, limit: number = 20, offset: number = 0) {
    // Obter turmas do catequista
    const turmasCatequista = await this.prisma.turmaCatequista.findMany({
      where: { catequistaId: BigInt(usuarioId) },
      select: { turmaId: true },
    });

    if (turmasCatequista.length === 0) {
      throw new ForbiddenException('Catequista não está vinculado a nenhuma turma');
    }

    const turmaIds = turmasCatequista.map((t) => t.turmaId);
    const filtroTurma = turmaId ? BigInt(turmaId) : undefined;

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
        data: enc.data,
        tema: enc.tema,
        turma: enc.turma,
        conteudo: enc.conteudo,
        catequizandos: enc.frequencias.map((f) => ({
          id: f.catequizandoId.toString(),
          nome: f.catequizando.nome,
          presenca: f.status,
        })),
        totalCatequizandos: enc._count.frequencias,
      })),
    };
  }

  async registrarFrequencia(usuarioId: string, dto: RegistrarFrequenciaDto) {
    const encontroId = BigInt(dto.encontroId);

    // Verificar se catequista tem acesso ao encontro
    const encontro = await this.prisma.encontroCatequetico.findFirst({
      where: {
        id: encontroId,
        turma: {
          catequistas: {
            some: { catequistaId: BigInt(usuarioId) },
          },
        },
      },
      include: { turma: { select: { id: true } } },
    });

    if (!encontro) {
      throw new ForbiddenException('Sem acesso a este encontro');
    }

    // Validar catequizandos
    const catequizandoIds = dto.presencas.map((p) => BigInt(p.catequizandoId));
    const catequizandosValidos = await this.prisma.catequizando.findMany({
      where: {
        id: { in: catequizandoIds },
        turmaId: encontro.turma.id,
      },
      select: { id: true },
    });

    if (catequizandosValidos.length !== catequizandoIds.length) {
      throw new BadRequestException('Alguns catequizandos não pertencem a esta turma');
    }

    // Validar duplicatas
    const catequizandosUnicos = new Set(dto.presencas.map((p) => p.catequizandoId));
    if (catequizandosUnicos.size !== dto.presencas.length) {
      throw new BadRequestException('Existem registros duplicados');
    }

    // Registrar frequências
    const registradas = await this.prisma.$transaction(
      dto.presencas.map((presenca) =>
        this.prisma.frequencia.upsert({
          where: {
            catequizandoId_encontroId: {
              catequizandoId: BigInt(presenca.catequizandoId),
              encontroId,
            },
          },
          create: {
            catequizandoId: BigInt(presenca.catequizandoId),
            encontroId,
            status: presenca.status,
          },
          update: {
            status: presenca.status,
          },
        }),
      ),
    );

    return {
      encontroId: dto.encontroId,
      registradas: registradas.length,
      mensagem: 'Frequência registrada com sucesso',
    };
  }

  async listarFrequenciaTurma(turmaId: string, userRole: UserRole, limit: number = 20, offset: number = 0) {
    if (userRole === USER_ROLES.SECRETARIA || userRole === USER_ROLES.RESPONSAVEL) {
      throw new ForbiddenException('Sem permissão para visualizar frequência');
    }

    const id = BigInt(turmaId);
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
      take: limit,
      skip: offset,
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
        };
      }),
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
    const id = BigInt(catequizandoId);

    // Validar permissão
    if (userRole === USER_ROLES.RESPONSAVEL) {
      const catequizando = await this.prisma.catequizando.findUnique({
        where: { id },
        select: { responsavelId: true },
      });

      if (!catequizando || catequizando.responsavelId !== BigInt(usuarioId)) {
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

    const where: any = {
      catequizandoId: id,
    };

    if (turmaId) {
      where.encontro = { turmaId: BigInt(turmaId) };
    } else if (catequizando.turmaId) {
      where.encontro = { turmaId: catequizando.turmaId };
    }

    const [frequencias, total] = await Promise.all([
      this.prisma.frequencia.findMany({
        where,
        include: {
          encontro: { select: { id: true, data: true, tema: true } },
          justificativas: { select: { id: true, status: true } },
        },
        orderBy: { encontro: { data: 'desc' } },
        take: limit,
        skip: offset,
      }),
      this.prisma.frequencia.count({ where }),
    ]);

    const presentes = frequencias.filter((f) => f.status === StatusFrequencia.PRESENTE).length;
    const ausentes = frequencias.filter((f) => f.status === StatusFrequencia.AUSENTE).length;
    const justificados = frequencias.filter((f) => f.status === StatusFrequencia.JUSTIFICADO).length;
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
        status: f.status,
        justificativa: f.justificativas.length > 0 ? f.justificativas[0] : null,
      })),
    };
  }

  async atualizarFrequencia(frequenciaId: string, userRole: UserRole, usuarioId: string, dto: AtualizarFrequenciaDto) {
    const id = BigInt(frequenciaId);

    const frequencia = await this.prisma.frequencia.findUnique({
      where: { id },
      include: {
        encontro: { include: { turma: { include: { catequistas: true } } } },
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
        frequencia.encontro.turma.catequistas.some((c) => c.catequistaId === BigInt(usuarioId)));

    if (!temAcesso) {
      throw new ForbiddenException('Sem permissão para atualizar frequência');
    }

    const atualizada = await this.prisma.frequencia.update({
      where: { id },
      data: { status: dto.status },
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
