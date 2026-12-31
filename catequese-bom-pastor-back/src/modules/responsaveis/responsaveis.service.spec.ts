import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { USER_ROLES } from '../../common/constants/user-roles';
import { ResponsaveisService } from './responsaveis.service';

describe('ResponsaveisService – isolamento entre famílias', () => {
  const prisma = {
    responsavel: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    catequizando: { findMany: jest.fn(), findFirst: jest.fn() },
    encontroCatequetico: { findMany: jest.fn() },
  };
  const service = new ResponsaveisService(prisma as any);

  beforeEach(() => jest.resetAllMocks());

  it('getFilhos usa o usuário da sessão como único critério', async () => {
    prisma.catequizando.findMany.mockResolvedValue([{ id: 1n, nome: 'A' }]);
    await service.getFilhos('10');
    expect(prisma.catequizando.findMany.mock.calls[0][0].where).toEqual({ responsavel: { usuarioId: 10n } });
    await expect(service.getFilhos('abc')).rejects.toThrow(BadRequestException);
  });

  describe('getTurmaDoFilho', () => {
    it('devolve turma, catequistas (só nomes) e próximos encontros do próprio filho', async () => {
      prisma.catequizando.findFirst.mockResolvedValue({
        id: 5n,
        nome: 'Filho',
        turma: {
          id: 1n,
          nome: 'T1',
          ano: 2026,
          horario: null,
          local: null,
          etapa: { id: 1n, nome: 'E1' },
          catequistas: [{ catequista: { usuario: { nome: 'Cat' } } }],
        },
      });
      prisma.encontroCatequetico.findMany.mockResolvedValue([{ id: 7n, data: new Date(), tema: 'X' }]);

      const r = await service.getTurmaDoFilho('10', '5');

      expect(prisma.catequizando.findFirst.mock.calls[0][0].where).toEqual({ id: 5n, responsavel: { usuarioId: 10n } });
      expect(r.turma.catequistas).toEqual([{ nome: 'Cat' }]);
      expect(r.proximosEncontros).toHaveLength(1);
    });

    it('filho de outra família: 403 e nenhuma consulta de encontros', async () => {
      prisma.catequizando.findFirst.mockResolvedValue(null);
      await expect(service.getTurmaDoFilho('10', '5')).rejects.toThrow(ForbiddenException);
      expect(prisma.encontroCatequetico.findMany).not.toHaveBeenCalled();
    });

    it('filho sem turma devolve turma nula', async () => {
      prisma.catequizando.findFirst.mockResolvedValue({ id: 5n, nome: 'F', turma: null });
      const r = await service.getTurmaDoFilho('10', '5');
      expect(r.turma).toBeNull();
      expect(r.proximosEncontros).toEqual([]);
    });
  });

  describe('findOne', () => {
    it('responsável só vê o próprio cadastro; outro responsável recebe 403', async () => {
      prisma.responsavel.findFirst.mockResolvedValue(null);
      await expect(service.findOne('9', '10', USER_ROLES.RESPONSAVEL)).rejects.toThrow(ForbiddenException);
      expect(prisma.responsavel.findFirst.mock.calls[0][0].where).toEqual({ id: 9n, usuarioId: 10n });
    });

    it('coordenação/administração consultam qualquer responsável e inexistente dá 404', async () => {
      prisma.responsavel.findFirst.mockResolvedValue(null);
      await expect(service.findOne('9', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(NotFoundException);
      expect(prisma.responsavel.findFirst.mock.calls[0][0].where).toEqual({ id: 9n });
    });
  });
});
