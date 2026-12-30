import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { USER_ROLES } from '../../common/constants/user-roles';
import { PrismaService } from '../../common/prisma/prisma.service';
import { DocumentUpload, validateDocumentUpload } from '../../common/storage/document-upload';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { filtroConteudoAcessivel } from '../conteudos/acesso-conteudo';
import { ERRO_CATEQUISTA_NAO_CRIA, EncontrosService } from '../encontros/encontros.service';
import { StatusFrequencia } from '../frequencia/dto/frequencia.dto';
import { avaliarFrequencia, carregarConfiguracaoFrequencia } from '../frequencia/alerta-frequencia';
import { PREFIXO_CANCELADO } from '../frequencia/chamada';
import { FrequenciaService } from '../frequencia/frequencia.service';
import { VinculoTurmaService } from '../vinculos-turma/vinculo-turma.service';

type EventoInput = {
  turmaId: string;
  titulo: string;
  dataEvento: string;
  descricao?: string;
  local?: string;
  obrigatorio: boolean;
};
type EventoAdminInput = Omit<EventoInput, 'turmaId'> & { turmaId?: string };
type EncontroInput = { turmaId: string; conteudoId: string; data: string; tema?: string; observacoes?: string };
type Presenca = { catequizandoId: string; status: 'PRESENTE' | 'AUSENTE' };

/** Pontos percentuais acima do limite em que o catequizando já aparece como "perto do limite". */
export const MARGEM_PROXIMO_LIMITE = 10;

@Injectable()
export class AreaCatequistaService {
  private readonly logger = new Logger(AreaCatequistaService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
    private readonly encontrosService: EncontrosService,
    private readonly frequenciaService: FrequenciaService,
    private readonly vinculos: VinculoTurmaService,
  ) {}

  private id(value: string): bigint {
    if (!/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n)
      throw new BadRequestException('Identificador inválido.');
    return BigInt(value);
  }

  private turmaVinculada(usuarioId: bigint): Prisma.TurmaWhereInput {
    return { catequistas: { some: { catequista: { usuarioId } } } };
  }

  private data(value: string): Date {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Data inválida.');
    return date;
  }

  async turmas(usuario: string) {
    const turmas = await this.prisma.turma.findMany({
      where: this.turmaVinculada(this.id(usuario)),
      select: {
        id: true,
        nome: true,
        ano: true,
        horario: true,
        local: true,
        ativa: true,
        etapa: { select: { nome: true } },
        catequizandos: {
          // O telefone de emergência não vai na listagem: só no detalhe (`catequizandoDaTurma`).
          select: { id: true, nome: true, dataNascimento: true, situacao: true },
          orderBy: { nome: 'asc' },
        },
      },
      orderBy: [{ ano: 'desc' }, { nome: 'asc' }],
    });
    // Encontros não cancelados de todas as turmas em uma consulta: servem ao próximo encontro e à frequência média.
    const encontros = turmas.length
      ? await this.prisma.encontroCatequetico.findMany({
          where: {
            turmaId: { in: turmas.map((t) => t.id) },
            AND: [{ OR: [{ observacoes: null }, { NOT: { observacoes: { startsWith: PREFIXO_CANCELADO } } }] }],
          },
          select: { id: true, turmaId: true, data: true, tema: true },
          orderBy: { data: 'asc' },
        })
      : [];
    const agora = Date.now();
    const proximoPorTurma = new Map<string, (typeof encontros)[number]>();
    const turmaDoEncontro = new Map<string, string>();
    for (const e of encontros) {
      turmaDoEncontro.set(e.id.toString(), e.turmaId.toString());
      if (e.data.getTime() >= agora && !proximoPorTurma.has(e.turmaId.toString()))
        proximoPorTurma.set(e.turmaId.toString(), e);
    }
    // Frequência média = presentes ÷ chamadas registradas (mesma fórmula das estatísticas da turma)
    const grupos = encontros.length
      ? await this.prisma.frequencia.groupBy({
          by: ['encontroId', 'status'],
          where: { encontroId: { in: encontros.map((e) => e.id) } },
          _count: { _all: true },
        })
      : [];
    const somas = new Map<string, { presentes: number; total: number }>();
    for (const g of grupos) {
      const turma = turmaDoEncontro.get(g.encontroId.toString());
      if (!turma) continue;
      const soma = somas.get(turma) ?? { presentes: 0, total: 0 };
      soma.total += g._count._all;
      if (g.status === StatusFrequencia.PRESENTE) soma.presentes += g._count._all;
      somas.set(turma, soma);
    }
    return turmas.map((turma) => {
      const proximo = proximoPorTurma.get(turma.id.toString());
      const soma = somas.get(turma.id.toString());
      return {
        ...turma,
        id: turma.id.toString(),
        catequizandos: turma.catequizandos.map((crianca) => ({ ...crianca, id: crianca.id.toString() })),
        proximoEncontro: proximo ? { id: proximo.id.toString(), data: proximo.data, tema: proximo.tema } : null,
        frequenciaMedia: soma?.total ? Math.round((soma.presentes / soma.total) * 100) : null,
      };
    });
  }

  /** Detalhe de um catequizando da turma do catequista (inclui o telefone de emergência, que a listagem omite). */
  /**
   * Catequizandos atuais das turmas do catequista com frequência abaixo ou perto do limite configurado pelo Administrador.
   * Mesma fórmula do acompanhamento da coordenação (presentes ÷ registros, encontros cancelados fora), só das turmas vinculadas.
   */
  async alertasFrequencia(usuario: string) {
    const turmas = await this.prisma.turma.findMany({
      where: this.turmaVinculada(this.id(usuario)),
      select: { id: true, nome: true },
    });
    const { limitePercentual, minimoRegistros } = await carregarConfiguracaoFrequencia(this.prisma);
    const base = { limitePercentual, minimoRegistros, margem: MARGEM_PROXIMO_LIMITE };
    if (!turmas.length) return { ...base, abaixo: 0, proximos: 0, itens: [] };
    const ids = turmas.map((t) => t.id);
    const nomeTurma = new Map(turmas.map((t) => [t.id.toString(), t.nome]));
    const naoCancelados = { OR: [{ observacoes: null }, { NOT: { observacoes: { startsWith: PREFIXO_CANCELADO } } }] };
    const [grupos, alunos] = await Promise.all([
      this.prisma.frequencia.groupBy({
        by: ['catequizandoId', 'status'],
        where: { encontro: { turmaId: { in: ids }, ...naoCancelados }, catequizando: { turmaId: { in: ids } } },
        _count: { _all: true },
      }),
      this.prisma.catequizando.findMany({
        where: { turmaId: { in: ids } },
        select: { id: true, nome: true, turmaId: true },
      }),
    ]);
    const soma = new Map<string, { presentes: number; total: number }>();
    for (const g of grupos) {
      const chave = g.catequizandoId.toString();
      const atual = soma.get(chave) ?? { presentes: 0, total: 0 };
      atual.total += g._count._all;
      if (g.status === StatusFrequencia.PRESENTE) atual.presentes += g._count._all;
      soma.set(chave, atual);
    }
    const itens = alunos
      .map((a) => {
        const c = soma.get(a.id.toString()) ?? { presentes: 0, total: 0 };
        const { percentualPresenca, abaixoDoLimite } = avaliarFrequencia(
          c.presentes,
          c.total,
          limitePercentual,
          minimoRegistros,
        );
        const proximo =
          !abaixoDoLimite &&
          c.total >= minimoRegistros &&
          percentualPresenca < limitePercentual + MARGEM_PROXIMO_LIMITE;
        return {
          catequizandoId: a.id.toString(),
          nome: a.nome,
          turmaId: a.turmaId!.toString(),
          turmaNome: nomeTurma.get(a.turmaId!.toString()) ?? '',
          percentualPresenca,
          registros: c.total,
          faltas: c.total - c.presentes,
          situacao: abaixoDoLimite ? ('ABAIXO' as const) : proximo ? ('PROXIMO' as const) : null,
        };
      })
      .filter((x) => x.situacao)
      .sort((x, y) => x.percentualPresenca - y.percentualPresenca || x.nome.localeCompare(y.nome, 'pt-BR'));
    return {
      ...base,
      abaixo: itens.filter((i) => i.situacao === 'ABAIXO').length,
      proximos: itens.filter((i) => i.situacao === 'PROXIMO').length,
      itens,
    };
  }

  async catequizandoDaTurma(usuario: string, turmaId: string, catequizandoId: string) {
    const aluno = await this.prisma.catequizando.findFirst({
      where: { id: this.id(catequizandoId), turmaId: this.id(turmaId), turma: this.turmaVinculada(this.id(usuario)) },
      select: { id: true, nome: true, dataNascimento: true, telefoneEmergencia: true, situacao: true },
    });
    if (!aluno) throw new NotFoundException('Catequizando não encontrado nesta turma.');
    return { ...aluno, id: aluno.id.toString() };
  }

  async materiais(usuario: string) {
    const conteudos = await this.prisma.conteudoCatequetico.findMany({
      where: filtroConteudoAcessivel(this.id(usuario)),
      select: {
        id: true,
        titulo: true,
        descricao: true,
        materiais: { select: { id: true, titulo: true, categoria: true, arquivo: true } },
      },
      orderBy: { titulo: 'asc' },
    });
    return conteudos.map((conteudo) => ({
      id: conteudo.id.toString(),
      titulo: conteudo.titulo,
      descricao: conteudo.descricao,
      materiais: conteudo.materiais.map((material) => ({
        id: material.id.toString(),
        titulo: material.titulo,
        categoria: material.categoria,
        arquivoRegistrado: Boolean(material.arquivo),
      })),
    }));
  }

  async arquivo(usuario: string, material: string) {
    const registro = await this.prisma.materialApoio.findFirst({
      where: {
        id: this.id(material),
        conteudo: filtroConteudoAcessivel(this.id(usuario)),
      },
      select: { arquivo: true },
    });
    if (!registro?.arquivo) throw new NotFoundException('Arquivo não encontrado.');
    return { url: await this.storage.getPrivateFileUrl(registro.arquivo) };
  }

  async conteudosAdmin() {
    const conteudos = await this.prisma.conteudoCatequetico.findMany({
      select: {
        id: true,
        titulo: true,
        descricao: true,
        disponibilizacoes: {
          select: { ativo: true, catequista: { select: { id: true, usuario: { select: { nome: true } } } } },
        },
        materiais: { select: { id: true, titulo: true, categoria: true }, orderBy: { id: 'asc' } },
        etapas: { select: { etapa: { select: { id: true, nome: true } } } },
      },
      orderBy: { titulo: 'asc' },
    });
    // Acesso automático: catequistas de turmas ativas das etapas do conteúdo (calculado, nunca gravado).
    const etapaIds = [...new Set(conteudos.flatMap((c) => c.etapas.map(({ etapa }) => etapa.id)))];
    const vinculos = etapaIds.length
      ? await this.prisma.turmaCatequista.findMany({
          where: { turma: { ativa: true, etapaId: { in: etapaIds } }, catequista: { usuario: { ativo: true } } },
          select: {
            turma: { select: { etapaId: true } },
            catequista: { select: { id: true, usuario: { select: { nome: true } } } },
          },
        })
      : [];
    return conteudos.map((item) => {
      const individuais = new Map<string, { id: string; nome: string; ativo: boolean }>();
      for (const { ativo, catequista } of item.disponibilizacoes) {
        const id = catequista.id.toString();
        const atual = individuais.get(id);
        individuais.set(id, { id, nome: catequista.usuario.nome, ativo: Boolean(atual?.ativo || ativo) });
      }
      const registros = [...individuais.values()];
      const etapasDoConteudo = new Map(item.etapas.map(({ etapa }) => [etapa.id, etapa.nome]));
      const automaticos = new Map<string, { id: string; nome: string; etapas: Set<string> }>();
      for (const { turma, catequista } of vinculos) {
        const nomeEtapa = etapasDoConteudo.get(turma.etapaId);
        const id = catequista.id.toString();
        if (!nomeEtapa || individuais.has(id)) continue;
        const atual = automaticos.get(id) ?? { id, nome: catequista.usuario.nome, etapas: new Set<string>() };
        atual.etapas.add(nomeEtapa);
        automaticos.set(id, atual);
      }
      return {
        id: item.id.toString(),
        titulo: item.titulo,
        descricao: item.descricao,
        liberacoes: registros.filter((r) => r.ativo).map(({ id, nome }) => ({ id, nome })),
        bloqueados: registros.filter((r) => !r.ativo).map(({ id, nome }) => ({ id, nome })),
        automaticos: [...automaticos.values()].map(({ id, nome, etapas }) => ({ id, nome, etapas: [...etapas] })),
        etapas: item.etapas.map(({ etapa }) => ({ id: etapa.id.toString(), nome: etapa.nome })),
        materiais: item.materiais.map((material) => ({
          id: material.id.toString(),
          titulo: material.titulo,
          categoria: material.categoria,
        })),
      };
    });
  }

  async catequistas() {
    const catequistas = await this.prisma.catequista.findMany({
      where: { usuario: { ativo: true, perfis: { some: { perfil: { nome: 'CATEQUISTA' } } } } },
      select: { id: true, usuario: { select: { nome: true } } },
      orderBy: { id: 'asc' },
    });
    return catequistas.map((item) => ({ id: item.id.toString(), nome: item.usuario.nome }));
  }

  async turmasAdmin() {
    const turmas = await this.prisma.turma.findMany({
      select: {
        id: true,
        nome: true,
        ano: true,
        horario: true,
        local: true,
        etapa: { select: { nome: true } },
        catequistas: { select: { catequista: { select: { id: true, usuario: { select: { nome: true } } } } } },
        catequizandos: { select: { id: true, nome: true }, orderBy: { nome: 'asc' } },
      },
      orderBy: [{ ano: 'desc' }, { nome: 'asc' }],
    });
    return turmas.map((turma) => ({
      ...turma,
      id: turma.id.toString(),
      catequistas: turma.catequistas.map(({ catequista }) => ({
        id: catequista.id.toString(),
        nome: catequista.usuario.nome,
      })),
      catequizandos: turma.catequizandos.map((aluno) => ({ ...aluno, id: aluno.id.toString() })),
    }));
  }

  async etapas() {
    const etapas = await this.prisma.etapaCatequetica.findMany({
      where: { ativa: true },
      select: { id: true, nome: true },
      orderBy: { ordem: 'asc' },
    });
    return etapas.map((etapa) => ({ ...etapa, id: etapa.id.toString() }));
  }

  async catequizandosDisponiveis() {
    const alunos = await this.prisma.catequizando.findMany({
      where: { turmaId: null },
      select: { id: true, nome: true },
      orderBy: { nome: 'asc' },
    });
    return alunos.map((aluno) => ({ ...aluno, id: aluno.id.toString() }));
  }

  async criarTurma(dto: { etapaId: string; nome: string; ano: number; horario?: string; local?: string }) {
    const etapaId = this.id(dto.etapaId);
    const nome = dto.nome.trim();
    if (!nome) throw new BadRequestException('Informe o nome da turma.');
    return this.prisma.$transaction(
      async (tx) => {
        const etapa = await tx.etapaCatequetica.findFirst({
          where: { id: etapaId, ativa: true },
          select: { id: true },
        });
        if (!etapa) throw new NotFoundException('Etapa ativa não encontrada.');
        const turma = await tx.turma.create({
          data: {
            etapaId,
            nome,
            ano: dto.ano,
            horario: dto.horario?.trim() || null,
            local: dto.local?.trim() || null,
          },
          select: { id: true },
        });
        return { id: turma.id.toString() };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async vincularCatequista(turma: string, catequista: string) {
    const turmaId = this.id(turma),
      catequistaId = this.id(catequista);
    return this.prisma.$transaction(
      async (tx) => {
        const classe = await tx.turma.findUnique({ where: { id: turmaId }, select: { id: true } });
        const teacher = await tx.catequista.findFirst({
          where: { id: catequistaId, usuario: { ativo: true, perfis: { some: { perfil: { nome: 'CATEQUISTA' } } } } },
          select: { id: true },
        });
        if (!classe || !teacher) throw new NotFoundException('Turma ou catequista não encontrado.');
        await tx.turmaCatequista.upsert({
          where: { turmaId_catequistaId: { turmaId, catequistaId } },
          create: { turmaId, catequistaId },
          update: {},
        });
        return { vinculado: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async catequistasComTurmas() {
    const catequistas = await this.prisma.catequista.findMany({
      where: { usuario: { ativo: true, perfis: { some: { perfil: { nome: 'CATEQUISTA' } } } } },
      select: {
        id: true,
        usuario: { select: { nome: true, email: true } },
        turmas: {
          select: { turma: { select: { id: true, nome: true, ano: true, etapa: { select: { nome: true } } } } },
        },
      },
      orderBy: { id: 'asc' },
    });
    return catequistas
      .map((item) => ({
        id: item.id.toString(),
        nome: item.usuario.nome,
        email: item.usuario.email,
        turmas: item.turmas
          .map(({ turma }) => ({ id: turma.id.toString(), nome: turma.nome, ano: turma.ano, etapa: turma.etapa.nome }))
          .sort((a, b) => b.ano - a.ano || a.nome.localeCompare(b.nome)),
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }

  async desvincularCatequista(turma: string, catequista: string) {
    const turmaId = this.id(turma),
      catequistaId = this.id(catequista);
    const classe = await this.prisma.turma.findUnique({ where: { id: turmaId }, select: { id: true } });
    if (!classe) throw new NotFoundException('Turma não encontrada.');
    // Idempotente: remover um vínculo inexistente não é erro.
    const { count } = await this.prisma.turmaCatequista.deleteMany({ where: { turmaId, catequistaId } });
    return { removido: count > 0 };
  }

  async vincularCatequizando(turma: string, catequizando: string, usuario: string) {
    const turmaId = this.id(turma),
      catequizandoId = this.id(catequizando),
      usuarioId = this.id(usuario);
    return this.prisma.$transaction(
      async (tx) => {
        if (!(await tx.turma.findUnique({ where: { id: turmaId }, select: { id: true } })))
          throw new NotFoundException('Turma não encontrada.');
        await this.vinculos.abrir(tx, {
          catequizandoId,
          turmaId,
          origem: 'ATRIBUICAO',
          usuarioId,
          mensagemConflito: 'Catequizando não encontrado ou já alocado; transferências não são permitidas.',
        });
        return { vinculado: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async criarConteudo(dto: { titulo: string; descricao?: string }) {
    const titulo = dto.titulo.trim();
    if (!titulo) throw new BadRequestException('Informe o título.');
    const item = await this.prisma.conteudoCatequetico.create({
      data: { titulo, descricao: dto.descricao?.trim() || null },
      select: { id: true },
    });
    return { id: item.id.toString() };
  }

  async liberarConteudo(usuario: string, conteudo: string, catequista: string) {
    const usuarioId = this.id(usuario),
      conteudoId = this.id(conteudo),
      catequistaId = this.id(catequista);
    return this.prisma.$transaction(
      async (tx) => {
        const content = await tx.conteudoCatequetico.findUnique({ where: { id: conteudoId }, select: { id: true } });
        const teacher = await tx.catequista.findFirst({
          where: { id: catequistaId, usuario: { ativo: true, perfis: { some: { perfil: { nome: 'CATEQUISTA' } } } } },
          select: { id: true },
        });
        if (!content || !teacher) throw new NotFoundException('Conteúdo ou catequista não encontrado.');
        const existing = await tx.disponibilizacaoConteudo.findFirst({
          where: { conteudoId, catequistaId, ativo: true },
          select: { id: true },
        });
        if (!existing)
          await tx.disponibilizacaoConteudo.create({
            data: { conteudoId, catequistaId, usuarioLiberadorId: usuarioId, ativo: true },
          });
        return { liberado: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /**
   * Revoga o acesso sem apagar nada. Liberação individual ativa vira inativa (histórico preservado);
   * se o catequista só tinha acesso automático por etapa, grava um registro inativo como restrição explícita,
   * que prevalece sobre o acesso automático. Idempotente.
   */
  async revogarConteudo(usuario: string, conteudo: string, catequista: string) {
    const usuarioId = this.id(usuario),
      conteudoId = this.id(conteudo),
      catequistaId = this.id(catequista);
    return this.prisma.$transaction(
      async (tx) => {
        const content = await tx.conteudoCatequetico.findUnique({ where: { id: conteudoId }, select: { id: true } });
        if (!content) throw new NotFoundException('Conteúdo não encontrado.');
        const { count } = await tx.disponibilizacaoConteudo.updateMany({
          where: { conteudoId, catequistaId, ativo: true },
          data: { ativo: false },
        });
        if (count > 0) return { revogado: true, alteradas: count, restringido: false };
        const registro = await tx.disponibilizacaoConteudo.findFirst({
          where: { conteudoId, catequistaId },
          select: { id: true },
        });
        if (registro) return { revogado: true, alteradas: 0, restringido: false };
        const automatico = await tx.conteudoCatequetico.findFirst({
          where: {
            id: conteudoId,
            etapas: {
              some: {
                etapa: { turmas: { some: { ativa: true, catequistas: { some: { catequistaId } } } } },
              },
            },
          },
          select: { id: true },
        });
        if (!automatico) return { revogado: true, alteradas: 0, restringido: false };
        await tx.disponibilizacaoConteudo.create({
          data: {
            conteudoId,
            catequistaId,
            usuarioLiberadorId: usuarioId,
            ativo: false,
            observacao: 'Restrição individual',
          },
        });
        return { revogado: true, alteradas: 0, restringido: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /** Substitui as etapas que recebem o conteúdo automaticamente (tabela de associação; não toca em liberações). */
  async definirEtapasConteudo(conteudo: string, etapas: string[]) {
    const conteudoId = this.id(conteudo);
    const etapaIds = [...new Set(etapas.map((etapa) => this.id(etapa)))];
    return this.prisma.$transaction(async (tx) => {
      const content = await tx.conteudoCatequetico.findUnique({ where: { id: conteudoId }, select: { id: true } });
      if (!content) throw new NotFoundException('Conteúdo não encontrado.');
      const existentes = await tx.etapaCatequetica.count({ where: { id: { in: etapaIds } } });
      if (existentes !== etapaIds.length) throw new NotFoundException('Etapa não encontrada.');
      await tx.etapaConteudo.deleteMany({ where: { conteudoId } });
      if (etapaIds.length) {
        await tx.etapaConteudo.createMany({ data: etapaIds.map((etapaId) => ({ conteudoId, etapaId })) });
      }
      return { etapas: etapaIds.map((id) => id.toString()) };
    });
  }

  async adicionarMaterial(conteudo: string, dto: { titulo: string; categoria?: string }, upload: DocumentUpload) {
    const conteudoId = this.id(conteudo);
    const titulo = dto.titulo.trim();
    if (!titulo) throw new BadRequestException('Informe o título.');
    const file = validateDocumentUpload(upload);
    if (!(await this.prisma.conteudoCatequetico.findUnique({ where: { id: conteudoId }, select: { id: true } }))) {
      throw new NotFoundException('Conteúdo não encontrado.');
    }
    const key = await this.storage.uploadPrivateBufferDocument(file.buffer, file.mimetype, 'materiais', 'material');
    try {
      const material = await this.prisma.materialApoio.create({
        data: { conteudoId, titulo, categoria: dto.categoria?.trim() || null, arquivo: key },
        select: { id: true },
      });
      return { id: material.id.toString() };
    } catch (error) {
      try {
        await this.storage.deleteObject(key);
      } catch (cleanupError) {
        this.logger.error(
          'Falha ao remover arquivo após erro ao salvar material.',
          cleanupError instanceof Error ? cleanupError.stack : String(cleanupError),
        );
      }
      throw error;
    }
  }

  async eventos(usuario: string) {
    const eventos = await this.prisma.evento.findMany({
      where: { OR: [{ turmaId: null }, { turma: this.turmaVinculada(this.id(usuario)) }] },
      select: {
        id: true,
        turmaId: true,
        titulo: true,
        descricao: true,
        dataEvento: true,
        local: true,
        obrigatorio: true,
        turma: { select: { nome: true } },
      },
      orderBy: [{ dataEvento: 'asc' }, { id: 'asc' }],
    });
    return eventos.map((evento) => ({
      ...evento,
      id: evento.id.toString(),
      turmaId: evento.turmaId?.toString() ?? null,
    }));
  }

  async criarEvento(usuario: string, dto: EventoInput) {
    const usuarioId = this.id(usuario);
    const turmaId = this.id(dto.turmaId);
    const titulo = dto.titulo.trim();
    if (!titulo) throw new BadRequestException('Informe o título.');
    return this.prisma.$transaction(
      async (tx) => {
        const turma = await tx.turma.findFirst({
          where: { id: turmaId, ...this.turmaVinculada(usuarioId) },
          select: { id: true },
        });
        if (!turma) throw new NotFoundException('Turma não encontrada.');
        const evento = await tx.evento.create({
          data: {
            turmaId,
            titulo,
            descricao: dto.descricao?.trim() || null,
            dataEvento: this.data(dto.dataEvento),
            local: dto.local?.trim() || null,
            obrigatorio: dto.obrigatorio,
          },
          select: { id: true },
        });
        return { id: evento.id.toString() };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async editarEvento(usuario: string, evento: string, dto: EventoInput) {
    const usuarioId = this.id(usuario);
    const eventoId = this.id(evento);
    const turmaId = this.id(dto.turmaId);
    const titulo = dto.titulo.trim();
    if (!titulo) throw new BadRequestException('Informe o título.');
    const updated = await this.prisma.evento.updateMany({
      where: { id: eventoId, turmaId, turma: this.turmaVinculada(usuarioId) },
      data: {
        titulo,
        descricao: dto.descricao?.trim() || null,
        dataEvento: this.data(dto.dataEvento),
        local: dto.local?.trim() || null,
        obrigatorio: dto.obrigatorio,
      },
    });
    if (!updated.count) throw new NotFoundException('Evento não encontrado na turma.');
    return { id: evento };
  }

  /** Cronograma completo (Administrador e Coordenador): eventos gerais e de todas as turmas. */
  async eventosAdmin(turmaId?: string) {
    const eventos = await this.prisma.evento.findMany({
      where: turmaId ? { turmaId: this.id(turmaId) } : {},
      select: {
        id: true,
        turmaId: true,
        titulo: true,
        descricao: true,
        dataEvento: true,
        local: true,
        obrigatorio: true,
        turma: { select: { nome: true } },
      },
      orderBy: [{ dataEvento: 'asc' }, { id: 'asc' }],
      take: 500,
    });
    return eventos.map((evento) => ({
      ...evento,
      id: evento.id.toString(),
      turmaId: evento.turmaId?.toString() ?? null,
    }));
  }

  private async dadosEventoAdmin(dto: EventoAdminInput) {
    const titulo = dto.titulo.trim();
    if (!titulo) throw new BadRequestException('Informe o título.');
    const turmaId = dto.turmaId ? this.id(dto.turmaId) : null;
    if (turmaId) {
      const turma = await this.prisma.turma.findUnique({ where: { id: turmaId }, select: { id: true } });
      if (!turma) throw new NotFoundException('Turma não encontrada.');
    }
    return {
      turmaId,
      titulo,
      descricao: dto.descricao?.trim() || null,
      dataEvento: this.data(dto.dataEvento),
      local: dto.local?.trim() || null,
      obrigatorio: dto.obrigatorio,
    };
  }

  /** Eventos gerais (sem turma) são publicados para toda a comunidade: só o Administrador cria ou altera. */
  private exigirAdminParaGeral(perfis: string[], geral: boolean) {
    if (geral && !perfis.includes(USER_ROLES.ADMINISTRADOR)) {
      throw new ForbiddenException('Apenas o Administrador cria ou edita eventos gerais.');
    }
  }

  async criarEventoAdmin(perfis: string[], dto: EventoAdminInput) {
    this.exigirAdminParaGeral(perfis, !dto.turmaId);
    const evento = await this.prisma.evento.create({ data: await this.dadosEventoAdmin(dto), select: { id: true } });
    return { id: evento.id.toString() };
  }

  async editarEventoAdmin(perfis: string[], evento: string, dto: EventoAdminInput) {
    const eventoId = this.id(evento);
    const atual = await this.prisma.evento.findUnique({ where: { id: eventoId }, select: { turmaId: true } });
    if (!atual) throw new NotFoundException('Evento não encontrado.');
    // não vale editar um evento geral existente, nem transformar um evento de turma em geral
    this.exigirAdminParaGeral(perfis, atual.turmaId === null || !dto.turmaId);
    const data = await this.dadosEventoAdmin(dto);
    const updated = await this.prisma.evento.updateMany({ where: { id: eventoId }, data });
    if (!updated.count) throw new NotFoundException('Evento não encontrado.');
    return { id: evento };
  }

  async encontros(usuario: string) {
    const usuarioId = this.id(usuario);
    const encontros = await this.prisma.encontroCatequetico.findMany({
      where: { turma: this.turmaVinculada(usuarioId) },
      select: {
        id: true,
        turmaId: true,
        data: true,
        tema: true,
        observacoes: true,
        turma: { select: { nome: true } },
        conteudo: { select: { titulo: true } },
        frequencias: {
          where: { catequizando: { turma: this.turmaVinculada(usuarioId) } },
          select: { catequizandoId: true, status: true },
        },
      },
      orderBy: [{ data: 'desc' }, { id: 'desc' }],
    });
    return encontros.map((encontro) => ({
      ...encontro,
      id: encontro.id.toString(),
      turmaId: encontro.turmaId.toString(),
      frequencias: encontro.frequencias.map((frequencia) => ({
        ...frequencia,
        catequizandoId: frequencia.catequizandoId.toString(),
      })),
    }));
  }

  // As regras de criação de encontro e de registro de chamada vivem nos serviços centrais.
  // Aqui só se preserva o contrato desta rota: corpo, resposta e 404 para recursos sem vínculo.
  async criarEncontro(usuario: string, dto: EncontroInput) {
    // Só a coordenação cria encontros; esta rota é mantida apenas para devolver a recusa de forma explícita.
    void usuario;
    void dto;
    throw new ForbiddenException(ERRO_CATEQUISTA_NAO_CRIA);
  }

  async salvarFrequencia(usuario: string, encontro: string, presencas: Presenca[]) {
    try {
      const resultado = await this.frequenciaService.registrarFrequencia(usuario, {
        encontroId: encontro,
        presencas: presencas.map((p) => ({ catequizandoId: p.catequizandoId, status: p.status as StatusFrequencia })),
      });
      return { salvas: resultado.registradas };
    } catch (error) {
      if (error instanceof ForbiddenException) throw new NotFoundException('Encontro não encontrado.');
      throw error;
    }
  }
}
