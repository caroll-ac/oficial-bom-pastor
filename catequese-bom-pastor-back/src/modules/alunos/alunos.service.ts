import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { parseId } from '../../common/utils/parse-id';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateCatequizandoDto, UpdateCatequizandoDto } from './dto/aluno.dto';
import { UpdateCatequizandoDocumentoDto } from './dto/aluno-documento.dto';
import { DesvincularTurmaDto } from './dto/desvincular-turma.dto';
import { USER_ROLES, UserRole, papelParaOperacao } from '../../common/constants/user-roles';
import { DocumentoService } from '../documento/documento.service';
import { VinculoTurmaService } from '../vinculos-turma/vinculo-turma.service';

export interface FiltrosCatequizandos {
  busca?: string;
  etapaId?: string;
  situacao?: string;
  /** Situação cadastral do catequizando (ATIVO ou INATIVO), diferente da situação da matrícula. */
  situacaoCatequizando?: string;
}

@Injectable()
export class CatequizandosService {
  constructor(
    private prisma: PrismaService,
    private documentos: DocumentoService,
    private vinculos: VinculoTurmaService,
  ) {}

  /**
   * Escopo de leitura. Perfis com alcance total (equipe) não são restringidos. Quem é só Responsável e/ou Catequista
   * enxerga a SOMA dos escopos que realmente possui (os próprios filhos e os catequizandos das suas turmas),
   * em vez de perder um deles por causa de uma hierarquia de perfis.
   */
  private escopo(
    userId: string | undefined,
    role: UserRole | undefined,
    perfis?: readonly UserRole[],
  ): Prisma.CatequizandoWhereInput | null {
    if (!role) return { id: -1n };
    if (this.equipe.includes(role)) return null;
    const papeis = new Set<UserRole>([role, ...(perfis ?? [])]);
    const escopos: Prisma.CatequizandoWhereInput[] = [];
    if (papeis.has(USER_ROLES.RESPONSAVEL)) escopos.push({ responsavel: { usuarioId: parseId(userId) } });
    if (papeis.has(USER_ROLES.CATEQUISTA)) {
      escopos.push({ turma: { catequistas: { some: { catequista: { usuarioId: parseId(userId) } } } } });
    }
    if (escopos.length === 0) return null;
    return escopos.length === 1 ? escopos[0] : { OR: escopos };
  }

  /** Cadastro e edição: vale o papel de maior alcance desta operação (equipe, depois Responsável); Catequista nunca edita. */
  private papelCadastro(role: UserRole | undefined, perfis?: readonly UserRole[]): UserRole | undefined {
    return papelParaOperacao(perfis, [...this.equipe, USER_ROLES.RESPONSAVEL], role);
  }

  private readonly incluir = {
    turma: {
      select: {
        id: true,
        nome: true,
        ano: true,
        horario: true,
        local: true,
        etapa: { select: { id: true, nome: true } },
      },
    },
    matricula: { select: { id: true, status: true, etapa: { select: { id: true, nome: true } } } },
    responsavel: { select: { id: true, usuario: { select: { nome: true, email: true, telefone: true } } } },
  } satisfies Prisma.CatequizandoInclude;

  private formatar<
    T extends {
      responsavel: { id: bigint; usuario: { nome: string; email: string; telefone: string | null } };
      turma: { etapa: { id: bigint; nome: string } } | null;
      matricula: { id: bigint; status: string; etapa: { id: bigint; nome: string } } | null;
    },
  >(c: T) {
    const { usuario, ...resto } = c.responsavel;
    const { matricula, ...base } = c;
    // Etapa de referência: a da turma atual; sem turma, a da matrícula (é ela que define as turmas compatíveis).
    const etapa = c.turma?.etapa ?? matricula?.etapa ?? null;
    return {
      ...base,
      etapa,
      matriculaId: matricula?.id ?? null,
      situacaoMatricula: matricula?.status ?? null,
      responsavel: { ...resto, ...usuario },
    };
  }

  async findAll(
    turmaId?: string,
    responsavelId?: string,
    userId?: string,
    userRole?: UserRole,
    limit: number = 20,
    offset: number = 0,
    semTurma?: boolean,
    filtrosExtras: FiltrosCatequizandos = {},
    perfis?: readonly UserRole[],
  ) {
    const filtros: Prisma.CatequizandoWhereInput[] = [];
    const escopo = this.escopo(userId, userRole, perfis);
    if (escopo) filtros.push(escopo);

    if (semTurma) filtros.push({ turmaId: null });
    else if (turmaId) filtros.push({ turmaId: parseId(turmaId, 'Identificador da turma inválido.') });

    // Filtros opcionais da listagem administrativa (busca por nome, etapa de referência e situação da matrícula).
    const busca = filtrosExtras.busca?.trim();
    if (busca) filtros.push({ nome: { contains: busca.slice(0, 100), mode: 'insensitive' } });
    if (filtrosExtras.etapaId) {
      const etapaId = parseId(filtrosExtras.etapaId, 'Identificador da etapa inválido.');
      // mesma etapa de referência exibida: a da turma atual; sem turma, a da matrícula
      filtros.push({ OR: [{ turma: { etapaId } }, { turmaId: null, matricula: { etapaId } }] });
    }
    if (filtrosExtras.situacao) filtros.push({ matricula: { status: filtrosExtras.situacao.slice(0, 40) } });
    if (filtrosExtras.situacaoCatequizando) {
      const situacaoCadastral = filtrosExtras.situacaoCatequizando.slice(0, 40);
      // cadastro sem situação preenchida (legado) conta como ativo
      filtros.push(
        situacaoCadastral === 'ATIVO'
          ? { OR: [{ situacao: 'ATIVO' }, { situacao: null }] }
          : { situacao: situacaoCadastral },
      );
    }

    // Responsável só enxerga os próprios filhos: o filtro por responsavelId só vale para os demais perfis.
    if (responsavelId && responsavelId !== 'me' && userRole !== USER_ROLES.RESPONSAVEL) {
      filtros.push({ responsavelId: parseId(responsavelId, 'Identificador do responsável inválido.') });
    }

    const where: Prisma.CatequizandoWhereInput = { AND: filtros };
    const take = Math.min(Math.max(Number.isFinite(limit) ? limit : 20, 1), 100);
    const skip = Math.max(Number.isFinite(offset) ? offset : 0, 0);

    const [catequizandos, total] = await Promise.all([
      this.prisma.catequizando.findMany({
        where,
        include: this.incluir,
        take,
        skip,
        orderBy: [{ nome: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.catequizando.count({ where }),
    ]);

    return { total, catequizandos: catequizandos.map((c) => this.formatar(c)) };
  }

  async findOne(id: string, userId?: string, userRole?: UserRole, perfis?: readonly UserRole[]) {
    const catId = parseId(id, 'Identificador do catequizando inválido.');
    const escopo = this.escopo(userId, userRole, perfis);

    const catequizando = await this.prisma.catequizando.findFirst({
      where: { id: catId, ...(escopo ?? {}) },
      include: this.incluir,
    });

    if (!catequizando) {
      // Perfis com escopo recebem o mesmo erro para "não existe" e "não é seu", sem revelar existência.
      if (escopo) throw new ForbiddenException('Sem acesso a este catequizando');
      throw new NotFoundException('Catequizando não encontrado');
    }

    return this.formatar(catequizando);
  }

  private readonly equipe: UserRole[] = [USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR, USER_ROLES.SECRETARIA];

  /** Responsavel.id do usuário autenticado. O JWT carrega Usuario.id, nunca Responsavel.id. */
  private async responsavelDoUsuario(userId?: string) {
    if (!userId) throw new ForbiddenException('Usuário não identificado');
    const responsavel = await this.prisma.responsavel.findUnique({
      where: { usuarioId: parseId(userId, 'Identificador do usuário inválido.') },
      select: { id: true },
    });
    if (!responsavel) throw new ForbiddenException('Usuário sem perfil de responsável');
    return responsavel;
  }

  private parseData(valor: string, campo: string) {
    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) throw new BadRequestException(`${campo} inválida.`);
    return data;
  }

  async create(dto: CreateCatequizandoDto, userId?: string, papelRequisicao?: UserRole, perfis?: readonly UserRole[]) {
    const userRole = this.papelCadastro(papelRequisicao, perfis);
    const ehResponsavel = userRole === USER_ROLES.RESPONSAVEL;
    if (!ehResponsavel && !(userRole && this.equipe.includes(userRole))) {
      throw new ForbiddenException('Sem permissão para cadastrar catequizandos');
    }

    let responsavelId: bigint;
    if (ehResponsavel) {
      // Responsável só cadastra filhos da própria família; a família vem da sessão, não do corpo.
      const proprio = await this.responsavelDoUsuario(userId);
      if (
        dto.responsavelId !== undefined &&
        parseId(dto.responsavelId, 'Identificador do responsável inválido.') !== proprio.id
      ) {
        throw new ForbiddenException('Você só pode cadastrar filhos para si mesmo');
      }
      if (dto.turmaId !== undefined) {
        throw new ForbiddenException('A turma é atribuída pela coordenação');
      }
      responsavelId = proprio.id;
    } else {
      if (dto.responsavelId === undefined) throw new BadRequestException('Informe o responsável do catequizando.');
      responsavelId = parseId(dto.responsavelId, 'Identificador do responsável inválido.');
      const existe = await this.prisma.responsavel.findUnique({ where: { id: responsavelId }, select: { id: true } });
      if (!existe) throw new NotFoundException('Responsável não encontrado');
    }

    let turmaId: bigint | undefined;
    if (dto.turmaId !== undefined) {
      turmaId = parseId(dto.turmaId, 'Identificador da turma inválido.');
      const turma = await this.prisma.turma.findUnique({ where: { id: turmaId }, select: { ativa: true } });
      if (!turma) throw new NotFoundException('Turma não encontrada');
      if (turma.ativa === false) throw new BadRequestException('A turma informada está inativa');
    }

    // A turma inicial nasce junto com o vínculo histórico, na mesma transação (nunca turmaId sem histórico).
    if (turmaId !== undefined && !userId) throw new ForbiddenException('Usuário não identificado');
    const dados = {
      nome: dto.nome,
      dataNascimento: this.parseData(dto.dataNascimento, 'Data de nascimento'),
      sexo: dto.sexo,
      endereco: dto.endereco,
      telefoneEmergencia: dto.telefoneEmergencia,
      situacao: dto.situacao,
      dataIngresso: dto.dataIngresso ? this.parseData(dto.dataIngresso, 'Data de ingresso') : undefined,
      responsavelId,
    };
    const criado =
      turmaId === undefined
        ? await this.prisma.catequizando.create({ data: dados, select: { id: true } })
        : await this.prisma.$transaction(async (tx) => {
            const novo = await tx.catequizando.create({ data: dados, select: { id: true } });
            await this.vinculos.abrir(tx, {
              catequizandoId: novo.id,
              turmaId,
              origem: 'ATRIBUICAO',
              usuarioId: parseId(userId as string),
            });
            return novo;
          });

    return this.findOne(criado.id.toString(), userId, userRole, perfis);
  }

  async update(
    id: string,
    dto: UpdateCatequizandoDto,
    userId?: string,
    papelRequisicao?: UserRole,
    perfis?: readonly UserRole[],
  ) {
    const userRole = this.papelCadastro(papelRequisicao, perfis);
    const catId = parseId(id, 'Identificador do catequizando inválido.');
    // Catequista não edita cadastro; responsável só os próprios filhos (por usuarioId); equipe, qualquer um.
    if (userRole !== USER_ROLES.RESPONSAVEL && !(userRole && this.equipe.includes(userRole))) {
      throw new ForbiddenException('Sem permissão para atualizar catequizandos');
    }
    const escopo = this.escopo(userId, userRole);

    const existente = await this.prisma.catequizando.findFirst({
      where: escopo ? { AND: [{ id: catId }, escopo] } : { id: catId },
      select: { id: true },
    });
    if (!existente) {
      if (escopo) throw new ForbiddenException('Você só pode atualizar seus próprios filhos');
      throw new NotFoundException('Catequizando não encontrado');
    }

    // A situação (ativo/inativo) é decisão da coordenação; a turma só muda por PUT :id/turma.
    if (dto.situacao !== undefined && userRole === USER_ROLES.RESPONSAVEL) {
      throw new ForbiddenException('A situação é definida pela coordenação');
    }

    await this.prisma.catequizando.update({
      where: { id: catId },
      data: {
        ...(dto.nome !== undefined && { nome: dto.nome }),
        ...(dto.dataNascimento !== undefined && {
          dataNascimento: this.parseData(dto.dataNascimento, 'Data de nascimento'),
        }),
        ...(dto.sexo !== undefined && { sexo: dto.sexo }),
        ...(dto.endereco !== undefined && { endereco: dto.endereco }),
        ...(dto.telefoneEmergencia !== undefined && { telefoneEmergencia: dto.telefoneEmergencia }),
        ...(dto.situacao !== undefined && { situacao: dto.situacao }),
        ...(dto.dataIngresso !== undefined && { dataIngresso: this.parseData(dto.dataIngresso, 'Data de ingresso') }),
      },
    });

    return this.findOne(id, userId, userRole);
  }

  async updateTurma(id: string, turmaId: string | null, userId?: string, userRole?: UserRole) {
    // Atribuir/transferir turma é decisão da coordenação (ou administração). Responsável e catequista não alteram.
    if (userRole !== USER_ROLES.ADMINISTRADOR && userRole !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException('Apenas coordenação ou administração podem alterar a turma do catequizando');
    }

    const catId = parseId(id, 'Identificador do catequizando inválido.');
    const catequizando = await this.prisma.catequizando.findUnique({
      where: { id: catId },
      select: {
        id: true,
        turmaId: true,
        turma: { select: { etapaId: true } },
        matricula: { select: { etapaId: true } },
      },
    });

    if (!catequizando) {
      throw new NotFoundException('Catequizando não encontrado');
    }

    // Tirar o catequizando da turma exige justificativa e fica registrado: use desvincularTurma.
    if (turmaId === null || turmaId === undefined) {
      throw new BadRequestException('Para deixar o catequizando sem turma, use a desvinculação com justificativa.');
    }
    const destinoId = parseId(turmaId, 'Identificador da turma inválido.');
    const destino = await this.prisma.turma.findUnique({
      where: { id: destinoId },
      select: { id: true, ativa: true, etapaId: true },
    });
    if (!destino) throw new NotFoundException('Turma não encontrada');
    if (destino.ativa === false) throw new BadRequestException('A turma de destino está inativa');

    // Compatível = mesma etapa da turma atual; sem turma, a etapa da matrícula (quando existir).
    const etapaReferencia = catequizando.turma?.etapaId ?? catequizando.matricula?.etapaId ?? null;
    if (etapaReferencia !== null && etapaReferencia !== destino.etapaId) {
      throw new BadRequestException('Turma incompatível: pertence a outra etapa catequética');
    }

    // As presenças já registradas continuam ligadas aos encontros da turma anterior: nada é apagado ou reescrito.
    if (catequizando.turmaId !== destinoId) {
      if (!userId) throw new ForbiddenException('Usuário não identificado');
      const usuarioId = parseId(userId);
      await this.prisma.$transaction(async (tx) => {
        // Relê dentro da transação: a decisão de abrir ou remanejar vale para o estado atual, não para o lido antes.
        const atual = await tx.catequizando.findUnique({ where: { id: catId }, select: { turmaId: true } });
        if (!atual) throw new NotFoundException('Catequizando não encontrado');
        if (atual.turmaId === destinoId) return;
        if (atual.turmaId === null) {
          await this.vinculos.abrir(tx, { catequizandoId: catId, turmaId: destinoId, origem: 'ATRIBUICAO', usuarioId });
        } else {
          await this.vinculos.remanejar(tx, {
            catequizandoId: catId,
            turmaDestinoId: destinoId,
            origem: 'REMANEJAMENTO',
            usuarioId,
          });
        }
      });
    }

    return this.findOne(id, userId, userRole);
  }

  /**
   * Documentos pertencem à matrícula (tabela documento). Esta rota só revisa (aprova/pendencia) um documento
   * já enviado pelo fluxo de matrícula; o envio de arquivos continua em POST /matriculas/:id/documentos.
   */
  async upsertDocumento(id: string, dto: UpdateCatequizandoDocumentoDto, userId?: string, userRole?: UserRole) {
    if (!userRole || !this.equipe.includes(userRole)) {
      throw new ForbiddenException('Apenas a equipe pode revisar documentos');
    }
    if (!userId) throw new ForbiddenException('Usuário não identificado');
    const catId = parseId(id, 'Identificador do catequizando inválido.');
    const catequizando = await this.prisma.catequizando.findUnique({
      where: { id: catId },
      select: { matriculaId: true },
    });
    if (!catequizando) throw new NotFoundException('Catequizando não encontrado');
    if (!catequizando.matriculaId)
      throw new NotFoundException('Catequizando sem matrícula: não há documentos vinculados');

    const documento = await this.prisma.documento.findFirst({
      where: { matriculaId: catequizando.matriculaId, tipoDocumento: dto.tipo },
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    if (!documento) {
      throw new NotFoundException('Documento não enviado. Envie o arquivo em POST /matriculas/:id/documentos');
    }

    return this.documentos.atualizar(catequizando.matriculaId.toString(), documento.id.toString(), userId, {
      status: dto.aprovado ? 'APROVADO' : 'PENDENTE',
    });
  }

  /**
   * Remove somente o vínculo atual (Catequizando.turmaId = null). Matrícula, etapa, responsável, documentos,
   * encontros e frequências já registradas não são alterados. A justificativa, a turma anterior e o responsável pela
   * ação ficam em MatriculaDecisao (histórico existente da matrícula), na mesma transação da desvinculação.
   */
  async desvincularTurma(id: string, dto: DesvincularTurmaDto, userId?: string, userRole?: UserRole) {
    if (userRole !== USER_ROLES.ADMINISTRADOR && userRole !== USER_ROLES.COORDENADOR) {
      throw new ForbiddenException('Apenas coordenação ou administração podem desvincular o catequizando da turma');
    }
    if (!userId) throw new ForbiddenException('Usuário não identificado');
    const justificativa = (dto.justificativa ?? '').trim();
    if (justificativa.length < 5) {
      throw new BadRequestException('Informe a justificativa (mínimo de 5 caracteres).');
    }
    const usuarioId = parseId(userId);
    const catId = parseId(id, 'Identificador do catequizando inválido.');

    await this.prisma.$transaction(
      async (tx) => {
        const catequizando = await tx.catequizando.findUnique({
          where: { id: catId },
          select: { id: true, turmaId: true, matriculaId: true, turma: { select: { id: true, nome: true } } },
        });
        if (!catequizando) throw new NotFoundException('Catequizando não encontrado');
        if (!catequizando.turmaId || !catequizando.turma) {
          throw new ConflictException('O catequizando já está sem turma');
        }
        if (!catequizando.matriculaId) {
          // Sem matrícula não há onde registrar a auditoria; não desvinculamos sem registro.
          throw new BadRequestException('Catequizando sem matrícula: não é possível registrar a desvinculação.');
        }
        // Encerra o vínculo histórico e zera a turma atual juntos; só vale se a turma ainda for a lida acima
        // (evita corrida com um remanejamento simultâneo).
        await this.vinculos.encerrar(tx, {
          catequizandoId: catId,
          encerramento: 'DESVINCULO',
          motivo: justificativa,
          usuarioId,
        });
        await tx.matriculaDecisao.create({
          data: {
            matriculaId: catequizando.matriculaId,
            usuarioId,
            etapa: 'COORDENADOR',
            resultado: 'DESVINCULO_TURMA',
            parecer: `Turma anterior: ${catequizando.turma.nome} (#${catequizando.turma.id}). Justificativa: ${justificativa}`,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return this.findOne(id, userId, userRole);
  }

  /** Exclusão definitiva só de cadastro sem nenhum histórico; caso contrário, inativar via PATCH situacao. */
  async remove(id: string, userId?: string, userRole?: UserRole) {
    if (userRole !== USER_ROLES.ADMINISTRADOR) {
      throw new ForbiddenException('Apenas administradores podem excluir catequizandos');
    }
    const catId = parseId(id, 'Identificador do catequizando inválido.');
    const catequizando = await this.prisma.catequizando.findUnique({
      where: { id: catId },
      select: {
        matriculaId: true,
        _count: {
          select: {
            frequencias: true,
            reposicoes: true,
            participacoes: true,
            sacramentos: true,
            renovacoes: true,
            vinculosTurma: true,
          },
        },
      },
    });
    if (!catequizando) throw new NotFoundException('Catequizando não encontrado');

    const temHistorico = catequizando.matriculaId !== null || Object.values(catequizando._count).some((n) => n > 0);
    if (temHistorico) {
      throw new ConflictException(
        'Catequizando possui histórico (matrícula, turma, frequência, reposição, evento, sacramento ou renovação) e não pode ser excluído. Altere a situação para inativo.',
      );
    }

    await this.prisma.catequizando.delete({ where: { id: catId } });
    return { message: 'Catequizando excluído com sucesso' };
  }
}
