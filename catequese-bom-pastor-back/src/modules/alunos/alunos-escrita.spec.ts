import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { USER_ROLES } from '../../common/constants/user-roles';
import { CatequizandosService } from './alunos.service';
import { VinculoTurmaService } from '../vinculos-turma/vinculo-turma.service';

describe('CatequizandosService – create, update, documentos e remove', () => {
  const prisma = {
    catequizando: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      updateMany: jest.fn(),
    },
    catequizandoTurmaVinculo: { findFirst: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
    responsavel: { findUnique: jest.fn() },
    turma: { findUnique: jest.fn() },
    documento: { findFirst: jest.fn() },
  };
  const documentos = { atualizar: jest.fn() };
  const service = new CatequizandosService(prisma as any, documentos as any, new VinculoTurmaService());
  const novo = { nome: 'Filho', dataNascimento: '2016-05-01' };
  const lido = { id: 5n, nome: 'Filho', turma: null, matricula: null, responsavel: { id: 9n, usuario: {} } };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.catequizando.findFirst.mockResolvedValue(lido);
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
    prisma.catequizando.updateMany.mockResolvedValue({ count: 1 });
    prisma.catequizandoTurmaVinculo.findFirst.mockResolvedValue({ id: 100n, turmaId: 1n, inicioEm: null });
    prisma.catequizandoTurmaVinculo.updateMany.mockResolvedValue({ count: 1 });
    prisma.catequizandoTurmaVinculo.create.mockResolvedValue({ id: 101n });
  });

  describe('create', () => {
    it('responsável: resolve a família por usuarioId e usa Responsavel.id', async () => {
      prisma.responsavel.findUnique.mockResolvedValue({ id: 9n });
      prisma.catequizando.create.mockResolvedValue({ id: 5n });
      await service.create(novo as any, '77', USER_ROLES.RESPONSAVEL);
      expect(prisma.responsavel.findUnique).toHaveBeenCalledWith({ where: { usuarioId: 77n }, select: { id: true } });
      expect(prisma.catequizando.create.mock.calls[0][0].data.responsavelId).toBe(9n);
    });

    it('responsável não cria para outra família nem define turma', async () => {
      prisma.responsavel.findUnique.mockResolvedValue({ id: 9n });
      await expect(
        service.create({ ...novo, responsavelId: '10' } as any, '77', USER_ROLES.RESPONSAVEL),
      ).rejects.toThrow(ForbiddenException);
      await expect(service.create({ ...novo, turmaId: '1' } as any, '77', USER_ROLES.RESPONSAVEL)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.catequizando.create).not.toHaveBeenCalled();
    });

    it('usuário sem perfil de responsável é negado', async () => {
      prisma.responsavel.findUnique.mockResolvedValue(null);
      await expect(service.create(novo as any, '77', USER_ROLES.RESPONSAVEL)).rejects.toThrow(ForbiddenException);
    });

    it('equipe exige responsável existente e converte ids para BigInt', async () => {
      await expect(service.create(novo as any, '1', USER_ROLES.SECRETARIA)).rejects.toThrow(BadRequestException);
      await expect(
        service.create({ ...novo, responsavelId: 'abc' } as any, '1', USER_ROLES.SECRETARIA),
      ).rejects.toThrow(BadRequestException);
      prisma.responsavel.findUnique.mockResolvedValue(null);
      await expect(service.create({ ...novo, responsavelId: '9' } as any, '1', USER_ROLES.SECRETARIA)).rejects.toThrow(
        NotFoundException,
      );

      prisma.responsavel.findUnique.mockResolvedValue({ id: 9n });
      prisma.turma.findUnique.mockResolvedValue({ ativa: true });
      prisma.catequizando.create.mockResolvedValue({ id: 5n });
      await service.create({ ...novo, responsavelId: '9', turmaId: '3' } as any, '1', USER_ROLES.COORDENADOR);
      const data = prisma.catequizando.create.mock.calls[0][0].data;
      expect(data.responsavelId).toBe(9n);
      // a turma inicial não é gravada no create: nasce com o vínculo histórico, na mesma transação
      expect(data.turmaId).toBeUndefined();
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.catequizando.updateMany).toHaveBeenCalledWith({ where: { id: 5n, turmaId: null }, data: { turmaId: 3n } });
      expect(prisma.catequizandoTurmaVinculo.create.mock.calls[0][0].data).toEqual(
        expect.objectContaining({ catequizandoId: 5n, turmaId: 3n, origem: 'ATRIBUICAO', usuarioInicioId: 1n }),
      );
    });

    it.each([USER_ROLES.CATEQUISTA, undefined])('perfil %s não cria', async (role) => {
      await expect(service.create({ ...novo, responsavelId: '9' } as any, '1', role as any)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('update', () => {
    it('responsável só altera filho da própria família (filtro por usuarioId)', async () => {
      prisma.catequizando.findFirst.mockResolvedValueOnce(null);
      await expect(service.update('5', { nome: 'X' }, '77', USER_ROLES.RESPONSAVEL)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.catequizando.findFirst.mock.calls[0][0].where).toEqual({
        AND: [{ id: 5n }, { responsavel: { usuarioId: 77n } }],
      });
      expect(prisma.catequizando.update).not.toHaveBeenCalled();
    });

    it('atualiza só campos existentes no schema', async () => {
      prisma.catequizando.findFirst.mockResolvedValueOnce({ id: 5n }).mockResolvedValue(lido);
      await service.update('5', { nome: 'Novo', telefoneEmergencia: '1' }, '77', USER_ROLES.RESPONSAVEL);
      expect(prisma.catequizando.update).toHaveBeenCalledWith({
        where: { id: 5n },
        data: { nome: 'Novo', telefoneEmergencia: '1' },
      });
    });

    it('responsável não altera situação; catequista não edita; id inválido → 400', async () => {
      await expect(service.update('5', { situacao: 'INATIVO' }, '77', USER_ROLES.RESPONSAVEL)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.update('5', { nome: 'X' }, '1', USER_ROLES.CATEQUISTA)).rejects.toThrow(ForbiddenException);
      await expect(service.update('x', { nome: 'X' }, '1', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('equipe: inexistente → 404', async () => {
      prisma.catequizando.findFirst.mockResolvedValueOnce(null);
      await expect(service.update('5', { nome: 'X' }, '1', USER_ROLES.SECRETARIA)).rejects.toThrow(NotFoundException);
    });
  });

  describe('upsertDocumento', () => {
    const dto = { tipo: 'CERTIDAO_NASCIMENTO', aprovado: true } as any;

    it('só equipe revisa; responsável é negado', async () => {
      await expect(service.upsertDocumento('5', dto, '77', USER_ROLES.RESPONSAVEL)).rejects.toThrow(ForbiddenException);
      expect(documentos.atualizar).not.toHaveBeenCalled();
    });

    it('delega ao DocumentoService pela matrícula do catequizando', async () => {
      prisma.catequizando.findUnique.mockResolvedValue({ matriculaId: 20n });
      prisma.documento.findFirst.mockResolvedValue({ id: 30n });
      documentos.atualizar.mockResolvedValue({ id: '30' });
      await service.upsertDocumento('5', dto, '1', USER_ROLES.SECRETARIA);
      expect(prisma.documento.findFirst.mock.calls[0][0].where).toEqual({
        matriculaId: 20n,
        tipoDocumento: 'CERTIDAO_NASCIMENTO',
      });
      expect(documentos.atualizar).toHaveBeenCalledWith('20', '30', '1', { status: 'APROVADO' });
    });

    it('sem matrícula ou sem documento enviado → 404', async () => {
      prisma.catequizando.findUnique.mockResolvedValue({ matriculaId: null });
      await expect(service.upsertDocumento('5', dto, '1', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(NotFoundException);
      prisma.catequizando.findUnique.mockResolvedValue({ matriculaId: 20n });
      prisma.documento.findFirst.mockResolvedValue(null);
      await expect(service.upsertDocumento('5', dto, '1', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    const vazio = { frequencias: 0, reposicoes: 0, participacoes: 0, sacramentos: 0, renovacoes: 0, vinculosTurma: 0 };

    it('só administrador', async () => {
      await expect(service.remove('5', '1', USER_ROLES.COORDENADOR)).rejects.toThrow(ForbiddenException);
    });

    it('preserva histórico: matrícula ou registros → 409 e nada é apagado', async () => {
      prisma.catequizando.findUnique.mockResolvedValue({ matriculaId: 20n, _count: vazio });
      await expect(service.remove('5', '1', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(ConflictException);
      prisma.catequizando.findUnique.mockResolvedValue({ matriculaId: null, _count: { ...vazio, frequencias: 3 } });
      await expect(service.remove('5', '1', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(ConflictException);
      // vínculos históricos com turma (mesmo sem matrícula ou frequência) também impedem a exclusão
      prisma.catequizando.findUnique.mockResolvedValue({ matriculaId: null, _count: { ...vazio, vinculosTurma: 1 } });
      await expect(service.remove('5', '1', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(/turma/);
      expect(prisma.catequizando.delete).not.toHaveBeenCalled();
    });

    it('exclui cadastro sem histórico', async () => {
      prisma.catequizando.findUnique.mockResolvedValue({ matriculaId: null, _count: vazio });
      await service.remove('5', '1', USER_ROLES.ADMINISTRADOR);
      expect(prisma.catequizando.delete).toHaveBeenCalledWith({ where: { id: 5n } });
    });
  });
});
