import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';
import { PrismaService } from '../../common/prisma/prisma.service';

type UsuarioAutenticado = { id: string; perfis: UserRole[] };

@Injectable()
export class AreaResponsavelService {
  constructor(private readonly prisma: PrismaService) {}

  private id(valor: string): bigint {
    if (!/^[1-9]\d{0,18}$/.test(valor) || BigInt(valor) > 9223372036854775807n) {
      throw new BadRequestException('Identificador inválido.');
    }
    return BigInt(valor);
  }

  async eventosPublicos() {
    const eventos = await this.prisma.evento.findMany({
      where: { turmaId: null, dataEvento: { gte: new Date() } },
      select: { id: true, titulo: true, descricao: true, dataEvento: true },
      orderBy: [{ dataEvento: 'asc' }, { id: 'asc' }],
      take: 6,
    });
    return { eventos: eventos.map((evento) => ({ ...evento, id: evento.id.toString() })) };
  }

  async eventos(usuarioId: string) {
    const id = this.id(usuarioId);
    const eventos = await this.prisma.evento.findMany({
      where: { OR: [{ turmaId: null }, { turma: { catequizandos: { some: { responsavel: { usuarioId: id } } } } }] },
      select: {
        id: true,
        titulo: true,
        descricao: true,
        dataEvento: true,
        local: true,
        obrigatorio: true,
        turma: { select: { nome: true } },
      },
      orderBy: [{ dataEvento: 'asc' }, { id: 'asc' }],
    });
    return { eventos: eventos.map((evento) => ({ ...evento, id: evento.id.toString() })) };
  }

  private contatosWhere(usuario: UsuarioAutenticado): Prisma.UsuarioWhereInput {
    const id = this.id(usuario.id);
    const criterios: Prisma.UsuarioWhereInput[] = [];
    // Coordenação escreve para responsáveis e catequistas como a administração; os contatos dos demais perfis não mudam.
    if (usuario.perfis.includes(USER_ROLES.ADMINISTRADOR) || usuario.perfis.includes(USER_ROLES.COORDENADOR)) {
      criterios.push({
        perfis: { some: { perfil: { nome: { in: [USER_ROLES.RESPONSAVEL, USER_ROLES.CATEQUISTA] } } } },
      });
    } else {
      const responsavelOuCatequista =
        usuario.perfis.includes(USER_ROLES.RESPONSAVEL) || usuario.perfis.includes(USER_ROLES.CATEQUISTA);
      // Responsável e catequista alcançam a administração e a coordenação (e continuam sem acesso a outros perfis).
      if (responsavelOuCatequista) {
        criterios.push({
          perfis: { some: { perfil: { nome: { in: [USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR] } } } },
        });
      }
      // Secretaria escreve só a responsáveis com matrícula ou rematrícula no sistema, ou que já lhe escreveram.
      // Nunca vê administração, coordenação, catequistas nem outras equipes.
      if (usuario.perfis.includes(USER_ROLES.SECRETARIA)) {
        criterios.push({
          perfis: { some: { perfil: { nome: USER_ROLES.RESPONSAVEL } } },
          OR: [
            { responsavel: { OR: [{ matriculas: { some: {} } }, { renovacoes: { some: {} } }] } },
            { mensagensEnviadas: { some: { destinatarioId: id } } },
          ],
        });
      }
      if (usuario.perfis.includes(USER_ROLES.RESPONSAVEL)) {
        // Resposta à Secretaria: só quem já escreveu ao responsável (a lista de secretaria não é exposta).
        criterios.push({
          perfis: { some: { perfil: { nome: USER_ROLES.SECRETARIA } } },
          mensagensEnviadas: { some: { destinatarioId: id } },
        });
        criterios.push({
          perfis: { some: { perfil: { nome: USER_ROLES.CATEQUISTA } } },
          catequista: { turmas: { some: { turma: { catequizandos: { some: { responsavel: { usuarioId: id } } } } } } },
        });
      }
      if (usuario.perfis.includes(USER_ROLES.CATEQUISTA)) {
        criterios.push({
          perfis: { some: { perfil: { nome: USER_ROLES.RESPONSAVEL } } },
          responsavel: {
            catequizandos: { some: { turma: { catequistas: { some: { catequista: { usuarioId: id } } } } } },
          },
        });
      }
    }
    return { id: { not: id }, ativo: true, OR: criterios };
  }

  async contatos(usuario: UsuarioAutenticado) {
    const contatos = await this.prisma.usuario.findMany({
      where: this.contatosWhere(usuario),
      select: { id: true, nome: true },
      orderBy: [{ nome: 'asc' }, { id: 'asc' }],
    });
    return contatos.map((contato) => ({ ...contato, id: contato.id.toString() }));
  }

  async mensagens(usuarioId: string, pagina = '1') {
    const id = this.id(usuarioId);
    if (!/^[1-9]\d{0,5}$/.test(pagina)) throw new BadRequestException('Página inválida.');
    const page = Number(pagina);
    const where: Prisma.MensagemWhereInput = { OR: [{ remetenteId: id }, { destinatarioId: id }] };
    const [mensagens, total] = await Promise.all([
      this.prisma.mensagem.findMany({
        where,
        select: {
          id: true,
          texto: true,
          lida: true,
          dataEnvio: true,
          remetenteId: true,
          destinatarioId: true,
          remetente: { select: { nome: true } },
          destinatario: { select: { nome: true } },
        },
        orderBy: [{ dataEnvio: 'desc' }, { id: 'desc' }],
        take: 50,
        skip: (page - 1) * 50,
      }),
      this.prisma.mensagem.count({ where }),
    ]);
    return {
      page,
      total,
      mensagens: mensagens.map((mensagem) => ({
        id: mensagem.id.toString(),
        texto: mensagem.texto,
        lida: mensagem.lida === true,
        dataEnvio: mensagem.dataEnvio,
        recebida: mensagem.destinatarioId === id,
        contato: mensagem.destinatarioId === id ? mensagem.remetente.nome : mensagem.destinatario.nome,
      })),
    };
  }

  async naoLidas(usuarioId: string) {
    return {
      total: await this.prisma.mensagem.count({
        where: { destinatarioId: this.id(usuarioId), OR: [{ lida: false }, { lida: null }] },
      }),
    };
  }

  async enviar(usuario: UsuarioAutenticado, destinatarioId: string, texto: string) {
    const id = this.id(usuario.id);
    const destinatario = this.id(destinatarioId);
    const permitido = await this.prisma.usuario.findFirst({
      where: { AND: [this.contatosWhere(usuario), { id: destinatario }] },
      select: { id: true },
    });
    if (!permitido) throw new ForbiddenException('Destinatário não disponível para sua conta.');
    const mensagem = await this.prisma.mensagem.create({
      data: { remetenteId: id, destinatarioId: destinatario, texto, lida: false },
      select: { id: true },
    });
    return { id: mensagem.id.toString() };
  }

  async marcarLida(usuarioId: string, mensagemId: string) {
    const alteradas = await this.prisma.mensagem.updateMany({
      where: { id: this.id(mensagemId), destinatarioId: this.id(usuarioId) },
      data: { lida: true },
    });
    if (alteradas.count === 0) throw new NotFoundException('Mensagem não encontrada.');
    return { lida: true };
  }
}
