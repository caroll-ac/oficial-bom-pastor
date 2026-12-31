import { ForbiddenException } from '@nestjs/common';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';
import { TurmasService } from './turmas.service';

// Leitura de turmas com mais de um perfil: vale o papel de maior alcance DESTA operação
// (Administrador/Coordenador: todas; Catequista: as suas), nunca um perfil que o usuário não tenha.
describe('TurmasService – múltiplos perfis na leitura', () => {
  const prisma = {
    turma: { findMany: jest.fn(), count: jest.fn(), findUnique: jest.fn() },
  };
  const service = new TurmasService(prisma as never);
  const turma = { id: 1n, ativa: true, catequistas: [{ catequista: { usuarioId: 10n } }], catequizandos: [] };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.turma.findMany.mockResolvedValue([]);
    prisma.turma.count.mockResolvedValue(0);
    prisma.turma.findUnique.mockResolvedValue(turma);
  });

  const listar = (papel: UserRole, perfis?: UserRole[]) => service.findAll(20, 0, papel, '10', perfis);
  const filtroUsado = () => prisma.turma.findMany.mock.calls[0][0].where;

  it('Administrador + Coordenador: todas as turmas, sem filtro de catequista', async () => {
    await listar(USER_ROLES.ADMINISTRADOR, [USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR]);
    expect(filtroUsado().catequistas).toBeUndefined();
  });

  it('Coordenador + Catequista: todas as turmas (é coordenador)', async () => {
    await listar(USER_ROLES.COORDENADOR, [USER_ROLES.COORDENADOR, USER_ROLES.CATEQUISTA]);
    expect(filtroUsado().catequistas).toBeUndefined();
  });

  it('Secretaria + Catequista: lista as turmas dele como Catequista (antes: 403 pelo perfil Secretaria)', async () => {
    await listar(USER_ROLES.SECRETARIA, [USER_ROLES.SECRETARIA, USER_ROLES.CATEQUISTA]);
    expect(filtroUsado().catequistas.some.catequista.usuarioId).toBe(10n);
  });

  it('Responsável + Catequista: somente as turmas em que é catequista', async () => {
    await listar(USER_ROLES.CATEQUISTA, [USER_ROLES.RESPONSAVEL, USER_ROLES.CATEQUISTA]);
    expect(filtroUsado().catequistas.some.catequista.usuarioId).toBe(10n);
  });

  it('Catequista de outra turma continua sem acesso ao detalhe', async () => {
    prisma.turma.findUnique.mockResolvedValue({ ...turma, catequistas: [{ catequista: { usuarioId: 99n } }] });
    await expect(
      service.findOne('1', USER_ROLES.CATEQUISTA, '10', [USER_ROLES.RESPONSAVEL, USER_ROLES.CATEQUISTA]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('Secretaria + Responsável (nenhum lê turmas): 403', async () => {
    await expect(listar(USER_ROLES.SECRETARIA, [USER_ROLES.SECRETARIA, USER_ROLES.RESPONSAVEL])).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.getCatequizandos('1', USER_ROLES.SECRETARIA, '10', [USER_ROLES.SECRETARIA, USER_ROLES.RESPONSAVEL]),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.turma.findMany).not.toHaveBeenCalled();
  });

  it('perfil único e chamadas sem a lista de perfis mantêm o comportamento anterior', async () => {
    await listar(USER_ROLES.CATEQUISTA);
    expect(filtroUsado().catequistas.some.catequista.usuarioId).toBe(10n);
    await expect(listar(USER_ROLES.RESPONSAVEL)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('a lista de perfis não concede papel que o usuário não tem: perfis só de Responsável continuam sem acesso', async () => {
    await expect(listar(USER_ROLES.RESPONSAVEL, [USER_ROLES.RESPONSAVEL])).rejects.toBeInstanceOf(ForbiddenException);
  });
});
