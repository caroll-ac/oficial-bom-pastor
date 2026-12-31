import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { USER_ROLES } from '../../common/constants/user-roles';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuthService } from '../auth/auth.service';

export const EQUIPE = [USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR, USER_ROLES.SECRETARIA, USER_ROLES.CATEQUISTA];

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  private id(value: string) {
    if (!/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n)
      throw new BadRequestException('Identificador inválido.');
    return BigInt(value);
  }

  async listar() {
    const users = await this.prisma.usuario.findMany({
      select: {
        id: true,
        nome: true,
        email: true,
        telefone: true,
        ativo: true,
        primeiroAcesso: true,
        perfis: { select: { perfil: { select: { nome: true } } } },
      },
      orderBy: [{ nome: 'asc' }, { id: 'asc' }],
    });
    return users.map((user) => ({
      ...user,
      id: user.id.toString(),
      perfis: user.perfis.map(({ perfil }) => perfil.nome),
    }));
  }

  async criar(dto: { nome: string; email: string; telefone?: string; perfis: string[] }) {
    const nome = dto.nome.trim(),
      email = dto.email.trim().toLowerCase();
    if (nome.length < 2) throw new BadRequestException('Informe o nome completo.');
    const senha = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
    let id: bigint;
    try {
      id = await this.prisma.$transaction(
        async (tx) => {
          if (
            await tx.usuario.findFirst({
              where: { email: { equals: email, mode: 'insensitive' } },
              select: { id: true },
            })
          ) {
            throw new ConflictException('Já existe uma conta com este e-mail.');
          }
          const perfis = await tx.perfil.findMany({ where: { nome: { in: dto.perfis } }, select: { id: true } });
          if (perfis.length !== dto.perfis.length) throw new BadRequestException('Perfil de equipe não configurado.');
          const usuario = await tx.usuario.create({
            data: {
              nome,
              email,
              telefone: dto.telefone?.trim() || null,
              senha,
              ativo: true,
              primeiroAcesso: true,
              perfis: { create: perfis.map((perfil) => ({ perfilId: perfil.id })) },
              ...(dto.perfis.includes(USER_ROLES.CATEQUISTA) && { catequista: { create: {} } }),
            },
            select: { id: true },
          });
          return usuario.id;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2002' || error.code === 'P2034'))
        throw new ConflictException('Conflito ao cadastrar conta. Atualize e tente novamente.');
      throw error;
    }
    return { id: id.toString(), ...(await this.enviarConvite(id)) };
  }

  async convidar(id: string) {
    return this.enviarConvite(this.id(id));
  }

  private async enviarConvite(id: bigint) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      select: { id: true, ativo: true, primeiroAcesso: true },
    });
    if (!usuario || !usuario.ativo || !usuario.primeiroAcesso)
      throw new BadRequestException('Conta indisponível para convite de primeiro acesso.');
    try {
      const resultado = await this.auth.sendPasswordSetupInvite(id);
      return { emailEnviado: resultado.emailSent };
    } catch (error) {
      this.logger.error(
        'Falha ao enviar convite de primeiro acesso.',
        error instanceof Error ? error.stack : String(error),
      );
      return { emailEnviado: false };
    }
  }

  async alterar(admin: string, alvo: string, dto: { ativo: boolean; perfis: string[] }) {
    const adminId = this.id(admin),
      alvoId = this.id(alvo);
    if (adminId === alvoId && (!dto.ativo || !dto.perfis.includes(USER_ROLES.ADMINISTRADOR))) {
      throw new ConflictException('Você não pode desativar sua conta ou remover seu próprio perfil de administrador.');
    }
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const usuario = await tx.usuario.findUnique({
            where: { id: alvoId },
            select: { ativo: true, perfis: { select: { perfil: { select: { nome: true } } } } },
          });
          if (!usuario) throw new NotFoundException('Usuário não encontrado.');
          const nomes = usuario.perfis.map(({ perfil }) => perfil.nome);
          const outros = nomes.filter((nome) => !EQUIPE.some((perfil) => perfil === nome));
          if (!dto.perfis.length && !outros.length)
            throw new BadRequestException('O usuário deve possuir ao menos um perfil.');
          if (
            usuario.ativo === true &&
            nomes.includes(USER_ROLES.ADMINISTRADOR) &&
            (!dto.ativo || !dto.perfis.includes(USER_ROLES.ADMINISTRADOR))
          ) {
            const admins = await tx.usuario.count({
              where: { ativo: true, perfis: { some: { perfil: { nome: USER_ROLES.ADMINISTRADOR } } } },
            });
            if (admins <= 1) throw new ConflictException('É necessário manter ao menos um administrador ativo.');
          }
          const perfis = await tx.perfil.findMany({ where: { nome: { in: dto.perfis } }, select: { id: true } });
          if (perfis.length !== dto.perfis.length) throw new BadRequestException('Perfil de equipe não configurado.');
          await tx.usuarioPerfil.deleteMany({ where: { usuarioId: alvoId, perfil: { nome: { in: EQUIPE } } } });
          if (perfis.length)
            await tx.usuarioPerfil.createMany({
              data: perfis.map((perfil) => ({ usuarioId: alvoId, perfilId: perfil.id })),
            });
          if (dto.perfis.includes(USER_ROLES.CATEQUISTA)) {
            await tx.catequista.upsert({ where: { usuarioId: alvoId }, create: { usuarioId: alvoId }, update: {} });
          }
          await tx.usuario.update({ where: { id: alvoId }, data: { ativo: dto.ativo } });
          return { atualizado: true };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')
        throw new ConflictException('Alteração concorrente; atualize e tente novamente.');
      throw error;
    }
  }
}
