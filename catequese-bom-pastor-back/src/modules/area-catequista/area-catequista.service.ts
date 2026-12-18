import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { DocumentUpload, validateDocumentUpload } from '../../common/storage/document-upload';
import { S3StorageService } from '../../common/storage/s3-storage.service';

type EventoInput = {
  turmaId: string;
  titulo: string;
  dataEvento: string;
  descricao?: string;
  local?: string;
  obrigatorio: boolean;
};
type EncontroInput = { turmaId: string; conteudoId: string; data: string; tema?: string; observacoes?: string };
type Presenca = { catequizandoId: string; status: 'PRESENTE' | 'AUSENTE' };

@Injectable()
export class AreaCatequistaService {
  private readonly logger = new Logger(AreaCatequistaService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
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
          select: { id: true, nome: true, dataNascimento: true, telefoneEmergencia: true, situacao: true },
          orderBy: { nome: 'asc' },
        },
      },
      orderBy: [{ ano: 'desc' }, { nome: 'asc' }],
    });
    return turmas.map((turma) => ({
      ...turma,
      id: turma.id.toString(),
      catequizandos: turma.catequizandos.map((crianca) => ({ ...crianca, id: crianca.id.toString() })),
    }));
  }

  async materiais(usuario: string) {
    const disponibilizacoes = await this.prisma.disponibilizacaoConteudo.findMany({
      where: { ativo: true, catequista: { usuarioId: this.id(usuario) } },
      select: {
        conteudo: {
          select: {
            id: true,
            titulo: true,
            descricao: true,
            materiais: { select: { id: true, titulo: true, categoria: true, arquivo: true } },
          },
        },
      },
      orderBy: { id: 'asc' },
    });
    const conteudos = new Map<string, (typeof disponibilizacoes)[number]['conteudo']>();
    for (const { conteudo } of disponibilizacoes) conteudos.set(conteudo.id.toString(), conteudo);
    return [...conteudos.values()].map((conteudo) => ({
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
        conteudo: { disponibilizacoes: { some: { ativo: true, catequista: { usuarioId: this.id(usuario) } } } },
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
          where: { ativo: true },
          select: { catequista: { select: { id: true, usuario: { select: { nome: true } } } } },
        },
      },
      orderBy: { titulo: 'asc' },
    });
    return conteudos.map((item) => ({
      id: item.id.toString(),
      titulo: item.titulo,
      descricao: item.descricao,
      liberacoes: item.disponibilizacoes.map(({ catequista }) => ({
        id: catequista.id.toString(),
        nome: catequista.usuario.nome,
      })),
    }));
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

  async vincularCatequizando(turma: string, catequizando: string) {
    const turmaId = this.id(turma),
      catequizandoId = this.id(catequizando);
    return this.prisma.$transaction(
      async (tx) => {
        if (!(await tx.turma.findUnique({ where: { id: turmaId }, select: { id: true } })))
          throw new NotFoundException('Turma não encontrada.');
        const aluno = await tx.catequizando.updateMany({
          where: { id: catequizandoId, turmaId: null },
          data: { turmaId },
        });
        if (!aluno.count)
          throw new ConflictException('Catequizando não encontrado ou já alocado; transferências não são permitidas.');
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

  async criarEncontro(usuario: string, dto: EncontroInput) {
    const usuarioId = this.id(usuario);
    const turmaId = this.id(dto.turmaId);
    const conteudoId = this.id(dto.conteudoId);
    return this.prisma.$transaction(
      async (tx) => {
        const turma = await tx.turma.findFirst({
          where: { id: turmaId, ...this.turmaVinculada(usuarioId) },
          select: { id: true },
        });
        if (!turma) throw new NotFoundException('Turma não encontrada.');
        const conteudo = await tx.disponibilizacaoConteudo.findFirst({
          where: { conteudoId, ativo: true, catequista: { usuarioId } },
          select: { id: true },
        });
        if (!conteudo) throw new NotFoundException('Conteúdo não liberado.');
        const encontro = await tx.encontroCatequetico.create({
          data: {
            turmaId,
            conteudoId,
            data: this.data(dto.data),
            tema: dto.tema?.trim() || null,
            observacoes: dto.observacoes?.trim() || null,
          },
          select: { id: true },
        });
        return { id: encontro.id.toString() };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async salvarFrequencia(usuario: string, encontro: string, presencas: Presenca[]) {
    const usuarioId = this.id(usuario);
    const encontroId = this.id(encontro);
    const ids = presencas.map((item) => this.id(item.catequizandoId));
    if (!ids.length || new Set(ids.map(String)).size !== ids.length)
      throw new BadRequestException('Lista de presenças inválida.');
    return this.prisma.$transaction(
      async (tx) => {
        const registro = await tx.encontroCatequetico.findFirst({
          where: { id: encontroId, turma: this.turmaVinculada(usuarioId) },
          select: { turmaId: true },
        });
        if (!registro) throw new NotFoundException('Encontro não encontrado.');
        const count = await tx.catequizando.count({ where: { id: { in: ids }, turmaId: registro.turmaId } });
        if (count !== ids.length) throw new BadRequestException('Há catequizandos fora da turma.');
        for (const [index, item] of presencas.entries()) {
          await tx.frequencia.upsert({
            where: { catequizandoId_encontroId: { catequizandoId: ids[index], encontroId } },
            create: { catequizandoId: ids[index], encontroId, status: item.status },
            update: { status: item.status, dataRegistro: new Date() },
          });
        }
        return { salvas: presencas.length };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}
