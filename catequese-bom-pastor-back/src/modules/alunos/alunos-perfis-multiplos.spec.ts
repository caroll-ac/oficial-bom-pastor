import { ForbiddenException } from '@nestjs/common';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';
import { CatequizandosService } from './alunos.service';

// Escopo de catequizandos com vários perfis: soma dos escopos que o usuário realmente possui.
describe('CatequizandosService – múltiplos perfis', () => {
  const prisma = {
    catequizando: { findMany: jest.fn(), count: jest.fn(), findFirst: jest.fn(), update: jest.fn(), create: jest.fn() },
    responsavel: { findFirst: jest.fn(), findUnique: jest.fn() },
  };
  const service = new CatequizandosService(prisma as never, {} as never, {} as never);
  const meus = { responsavel: { usuarioId: 10n } };
  const turmas = { turma: { catequistas: { some: { catequista: { usuarioId: 10n } } } } };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.catequizando.findMany.mockResolvedValue([]);
    prisma.catequizando.count.mockResolvedValue(0);
  });

  const listar = async (papel: UserRole | undefined, perfis?: UserRole[]) => {
    await service.findAll(undefined, undefined, '10', papel, 20, 0, false, {}, perfis);
    return prisma.catequizando.findMany.mock.lastCall![0].where.AND;
  };

  it('Catequista + Responsável: vê os próprios filhos E os catequizandos das suas turmas', async () => {
    const filtros = await listar(USER_ROLES.CATEQUISTA, [USER_ROLES.RESPONSAVEL, USER_ROLES.CATEQUISTA]);
    expect(filtros).toEqual([{ OR: [meus, turmas] }]);
  });

  it('Responsável puro: só os filhos. Catequista puro: só as suas turmas', async () => {
    expect(await listar(USER_ROLES.RESPONSAVEL, [USER_ROLES.RESPONSAVEL])).toEqual([meus]);
    expect(await listar(USER_ROLES.CATEQUISTA, [USER_ROLES.CATEQUISTA])).toEqual([turmas]);
  });

  it('Coordenador + Catequista e Administrador + Coordenador: sem restrição de escopo', async () => {
    expect(await listar(USER_ROLES.COORDENADOR, [USER_ROLES.COORDENADOR, USER_ROLES.CATEQUISTA])).toEqual([]);
    expect(await listar(USER_ROLES.ADMINISTRADOR, [USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR])).toEqual([]);
  });

  it('sem papel definido: nada é visível', async () => {
    expect(await listar(undefined)).toEqual([{ id: -1n }]);
  });

  it('perfis informados não ampliam o escopo de quem chegou com papel de equipe diferente do que possui', async () => {
    // Secretaria tem alcance total em catequizandos; Responsável + Secretaria não é restringido por ser também responsável
    expect(await listar(USER_ROLES.SECRETARIA, [USER_ROLES.SECRETARIA, USER_ROLES.RESPONSAVEL])).toEqual([]);
  });

  it('Catequista + Responsável pode editar apenas filho próprio (papel de cadastro = Responsável)', async () => {
    prisma.catequizando.findFirst.mockResolvedValue(null);
    await expect(
      service.update('5', { nome: 'X' } as never, '10', USER_ROLES.CATEQUISTA, [
        USER_ROLES.RESPONSAVEL,
        USER_ROLES.CATEQUISTA,
      ]),
    ).rejects.toBeInstanceOf(ForbiddenException);
    // a busca de existência usou o escopo de responsável, não o de turmas do catequista
    expect(prisma.catequizando.findFirst.mock.calls[0][0].where).toEqual({ AND: [{ id: 5n }, meus] });
    expect(prisma.catequizando.update).not.toHaveBeenCalled();
  });

  it('Catequista puro continua sem permissão para editar ou cadastrar', async () => {
    await expect(
      service.update('5', { nome: 'X' } as never, '10', USER_ROLES.CATEQUISTA, [USER_ROLES.CATEQUISTA]),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.create({ nome: 'X' } as never, '10', USER_ROLES.CATEQUISTA, [USER_ROLES.CATEQUISTA]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
