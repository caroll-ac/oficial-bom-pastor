import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { USER_ROLES } from '../../common/constants/user-roles';
import { resumoChamada } from './chamada';
import { StatusFrequencia } from './dto/frequencia.dto';
import { FrequenciaService } from './frequencia.service';

// O JWT carrega o id do USUÁRIO. TurmaCatequista.catequistaId e Catequizando.responsavelId
// guardam ids de outras tabelas, então toda checagem de dono deve passar pelo usuarioId da relação.
describe('FrequenciaService', () => {
  let service: FrequenciaService;
  const prisma = {
    turmaCatequista: { findMany: jest.fn() },
    encontroCatequetico: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    catequizando: { findFirst: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn() },
    frequencia: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
      groupBy: jest.fn(),
    },
    turma: { findUnique: jest.fn() },
    catequizandoTurmaVinculo: { findMany: jest.fn() },
    historicoVinculosMarco: { findUnique: jest.fn() },
    justificativa: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    $transaction: jest.fn(),
  };
  const vinculo = (usuarioId: number) => ({ catequistas: { some: { catequista: { usuarioId: BigInt(usuarioId) } } } });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
    // Composição histórica: por padrão, marco T0 em 2026-01-01, nenhum vínculo e nenhum registro.
    prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([]);
    prisma.historicoVinculosMarco.findUnique.mockResolvedValue({ marcoEm: new Date('2026-01-01T00:00:00Z') });
    prisma.frequencia.findMany.mockResolvedValue([]);
    service = new FrequenciaService(prisma as never);
  });

  /** Vínculo legado (início desconhecido) ainda aberto: já estava na turma quando o histórico começou. */
  const legado = (catequizandoId: number, turmaId: number) => ({
    catequizandoId: BigInt(catequizandoId),
    turmaId: BigInt(turmaId),
    inicioEm: null,
    fimEm: null,
  });
  const registro = (encontroId: number, catequizandoId: number) => ({
    encontroId: BigInt(encontroId),
    catequizandoId: BigInt(catequizandoId),
  });

  describe('chamada derivada (sem alterar o schema)', () => {
    it('classifica pendente, parcial e concluída', () => {
      expect(resumoChamada(0, 3)).toEqual({ situacao: 'PENDENTE', registrados: 0, esperados: 3 });
      expect(resumoChamada(2, 3).situacao).toBe('PARCIAL');
      expect(resumoChamada(3, 3).situacao).toBe('CONCLUIDA');
      expect(resumoChamada(0, 0).situacao).toBe('PENDENTE');
    });

    it('lista a turma inteira: sem registro é pendente (null), AUSENTE só quando registrado', async () => {
      prisma.turmaCatequista.findMany.mockResolvedValue([{ turmaId: BigInt(3) }]);
      const turma = {
        id: BigInt(3),
        nome: 'Turma A',
        catequizandos: [
          { id: BigInt(1), nome: 'Ana' },
          { id: BigInt(2), nome: 'Bia' },
        ],
      };
      const base = { turmaId: BigInt(3), data: new Date('2026-05-01'), tema: 'T', conteudo: null, turma };
      prisma.encontroCatequetico.findMany.mockResolvedValue([
        { ...base, id: BigInt(10), frequencias: [] },
        { ...base, id: BigInt(11), frequencias: [{ id: BigInt(1), catequizandoId: BigInt(1), status: 'AUSENTE' }] },
        {
          ...base,
          id: BigInt(12),
          frequencias: [
            { id: BigInt(2), catequizandoId: BigInt(1), status: 'PRESENTE' },
            { id: BigInt(3), catequizandoId: BigInt(2), status: 'AUSENTE' },
          ],
        },
      ]);
      prisma.encontroCatequetico.count.mockResolvedValue(3);
      prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([legado(1, 3), legado(2, 3)]);
      prisma.frequencia.findMany.mockResolvedValue([registro(11, 1), registro(12, 1), registro(12, 2)]);
      prisma.catequizando.findMany.mockResolvedValue([
        { id: BigInt(1), nome: 'Ana' },
        { id: BigInt(2), nome: 'Bia' },
      ]);

      const { encontros } = await service.listarEncontros('5');

      expect(encontros.map((item) => item.chamada.situacao)).toEqual(['PENDENTE', 'PARCIAL', 'CONCLUIDA']);
      expect(encontros[0].catequizandos).toEqual([
        { id: '1', nome: 'Ana', presenca: null, motivo: null },
        { id: '2', nome: 'Bia', presenca: null, motivo: null },
      ]);
      expect(encontros[1].catequizandos.map((item) => item.presenca)).toEqual(['AUSENTE', null]);
      expect(encontros[2].chamada).toMatchObject({
        situacao: 'CONCLUIDA',
        registrados: 2,
        esperados: 2,
        confiabilidade: 'LEGADA',
      });
    });

    describe('participantes históricos da chamada', () => {
      const periodo = (c: number, inicio: string | null, fim: string | null = null) => ({
        catequizandoId: BigInt(c),
        turmaId: BigInt(3),
        inicioEm: inicio ? new Date(inicio) : null,
        fimEm: fim ? new Date(fim) : null,
      });
      const nomes = [
        { id: BigInt(1), nome: 'Ana' },
        { id: BigInt(2), nome: 'Bia' },
        { id: BigInt(3), nome: 'Caio' },
        { id: BigInt(4), nome: 'Duda' },
        { id: BigInt(5), nome: 'Eli' },
      ];
      const encontro = (frequencias: unknown[] = []) => ({
        id: BigInt(10),
        turmaId: BigInt(3),
        data: new Date('2026-05-01T12:00:00Z'),
        tema: 'T',
        conteudo: null,
        turma: { id: BigInt(3), nome: 'Turma A' },
        frequencias,
      });
      const listar = async (frequencias: unknown[] = []) => {
        prisma.turmaCatequista.findMany.mockResolvedValue([{ turmaId: BigInt(3) }]);
        prisma.encontroCatequetico.findMany.mockResolvedValue([encontro(frequencias)]);
        prisma.encontroCatequetico.count.mockResolvedValue(1);
        prisma.catequizando.findMany.mockResolvedValue(nomes);
        return (await service.listarEncontros('5')).encontros[0];
      };

      it('inclui atual, transferido e desvinculado depois; exclui quem entrou depois e quem já tinha saído', async () => {
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([
          periodo(1, null), // atual
          periodo(2, '2026-01-10T00:00:00Z', '2026-05-10T00:00:00Z'), // transferido depois
          periodo(3, '2026-02-01T00:00:00Z', '2026-06-01T00:00:00Z'), // desvinculado depois
          periodo(4, '2026-05-20T00:00:00Z'), // entrou depois
          periodo(5, '2026-01-10T00:00:00Z', '2026-04-01T00:00:00Z'), // já tinha saído
        ]);
        const enc = await listar();
        expect(enc.catequizandos.map((c) => c.nome)).toEqual(['Ana', 'Bia', 'Caio']);
        expect(enc.totalCatequizandos).toBe(3);
        expect(enc.chamada).toMatchObject({ situacao: 'PENDENTE', esperados: 3, confiabilidade: 'LEGADA' });
        expect(enc.registrosForaDoVinculo).toEqual([]);
      });

      it('devolve entradas e saídas da turma (datas e tipo) para os rótulos do mapa', async () => {
        const saida = new Date('2026-05-10T00:00:00Z');
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([
          { ...periodo(1, null), catequizandoId: BigInt(1), turmaId: BigInt(3), encerramento: null },
          { ...periodo(2, '2026-01-10T00:00:00Z', '2026-05-10T00:00:00Z'), catequizandoId: BigInt(2), turmaId: BigInt(3), encerramento: 'REMANEJAMENTO' },
        ]);
        prisma.encontroCatequetico.findMany.mockResolvedValue([encontro([])]);
        prisma.encontroCatequetico.count.mockResolvedValue(1);
        prisma.catequizando.findMany.mockResolvedValue(nomes);
        prisma.turmaCatequista.findMany.mockResolvedValue([{ turmaId: BigInt(3) }]);
        const r = await service.listarEncontros('5');
        expect(r.movimentacoes).toEqual(
          expect.arrayContaining([expect.objectContaining({ catequizandoId: '2', turmaId: '3', saiuEm: saida, saida: 'REMANEJAMENTO' })]),
        );
        expect(JSON.stringify(r.movimentacoes)).not.toContain('turmaDestino');
      });

      it('devolve as observações do encontro (e nunca o marcador de cancelamento)', async () => {
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, null)]);
        prisma.encontroCatequetico.findMany.mockResolvedValue([
          { ...encontro([]), observacoes: 'Feriado na semana' },
          { ...encontro([]), id: BigInt(11), observacoes: '[CANCELADO] Motivo: chuva. Original: x' },
        ]);
        prisma.encontroCatequetico.count.mockResolvedValue(2);
        prisma.catequizando.findMany.mockResolvedValue(nomes);
        prisma.turmaCatequista.findMany.mockResolvedValue([{ turmaId: BigInt(3) }]);
        const r = await service.listarEncontros('5');
        expect(r.encontros.map((e) => e.observacoes)).toEqual(['Feriado na semana', null]);
      });

      it('devolve o motivo da justificativa de quem foi justificado', async () => {
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, null)]);
        prisma.frequencia.findMany.mockResolvedValue([registro(10, 1)]);
        const enc = await listar([
          { id: BigInt(1), catequizandoId: BigInt(1), status: 'JUSTIFICADO', justificativas: [{ motivo: 'Doença' }] },
        ]);
        expect(enc.catequizandos).toEqual([{ id: '1', nome: 'Ana', presenca: 'JUSTIFICADO', motivo: 'Doença' }]);
      });

      it('preserva presenças já registradas e mostra à parte as de quem não era da turma na data', async () => {
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([
          periodo(1, null),
          periodo(2, '2026-02-01T00:00:00Z'),
        ]);
        prisma.frequencia.findMany.mockResolvedValue([registro(10, 2), registro(10, 4)]);
        const enc = await listar([
          { id: BigInt(1), catequizandoId: BigInt(2), status: 'PRESENTE' },
          { id: BigInt(2), catequizandoId: BigInt(4), status: 'AUSENTE' }, // fora do vínculo
        ]);
        expect(enc.catequizandos).toEqual([
          { id: '1', nome: 'Ana', presenca: null, motivo: null },
          { id: '2', nome: 'Bia', presenca: 'PRESENTE', motivo: null },
        ]);
        expect(enc.registrosForaDoVinculo).toEqual([{ id: '4', nome: 'Duda', presenca: 'AUSENTE', motivo: null }]);
        expect(enc.chamada).toMatchObject({
          situacao: 'PARCIAL',
          registrados: 1,
          esperados: 2,
          foraDoVinculo: 1,
          confiabilidade: 'NECESSITA_REVISAO',
        });
        expect(prisma.frequencia.upsert).not.toHaveBeenCalled();
      });

      it('turma sem participantes na data: lista vazia e sem chamada a fazer', async () => {
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(4, '2026-05-20T00:00:00Z')]);
        const enc = await listar();
        expect(enc.catequizandos).toEqual([]);
        expect(enc.chamada).toMatchObject({ esperados: 0, semParticipantes: true });
      });

      it('vínculo legado entra na lista e a chamada fica LEGADA; início conhecido fica CONFIRMADA', async () => {
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, null)]);
        expect((await listar()).chamada.confiabilidade).toBe('LEGADA');
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, '2026-03-05T00:00:00Z')]);
        expect((await listar()).chamada.confiabilidade).toBe('CONFIRMADA');
      });

      it('não expõe a lista interna de ids no contrato da chamada', async () => {
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, null)]);
        expect(await listar()).not.toHaveProperty('chamada.esperadosIds');
      });

      it('catequista sem turma vinculada ou fora da turma pedida continua barrado, sem consultar vínculos', async () => {
        prisma.turmaCatequista.findMany.mockResolvedValue([]);
        await expect(service.listarEncontros('5')).rejects.toBeInstanceOf(ForbiddenException);
        prisma.turmaCatequista.findMany.mockResolvedValue([{ turmaId: BigInt(9) }]);
        await expect(service.listarEncontros('5', '3')).rejects.toBeInstanceOf(ForbiddenException);
        expect(prisma.catequizandoTurmaVinculo.findMany).not.toHaveBeenCalled();
      });
    });

    it('lista as turmas do catequista pelo usuarioId da relação', async () => {
      prisma.turmaCatequista.findMany.mockResolvedValue([{ turmaId: BigInt(3) }]);
      prisma.encontroCatequetico.findMany.mockResolvedValue([]);
      prisma.encontroCatequetico.count.mockResolvedValue(0);

      await service.listarEncontros('5');

      expect(prisma.turmaCatequista.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { catequista: { usuarioId: BigInt(5) } } }),
      );
    });

    it('nega a catequista sem vínculo e a turma de outro catequista', async () => {
      prisma.turmaCatequista.findMany.mockResolvedValueOnce([]);
      await expect(service.listarEncontros('5')).rejects.toBeInstanceOf(ForbiddenException);
      prisma.turmaCatequista.findMany.mockResolvedValueOnce([{ turmaId: BigInt(3) }]);
      await expect(service.listarEncontros('5', '4')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('para a coordenação mostra situação da chamada por encontro e percentual só sobre registrados', async () => {
      prisma.encontroCatequetico.findMany.mockResolvedValue([
        {
          id: BigInt(10),
          turmaId: BigInt(3),
          data: new Date('2026-05-01'),
          tema: 'T',
          turma: { id: BigInt(3), nome: 'A' },
          frequencias: [
            { status: 'PRESENTE', catequizando: { id: BigInt(1), nome: 'Ana' } },
            { status: 'AUSENTE', catequizando: { id: BigInt(2), nome: 'Bia' } },
          ],
        },
        {
          id: BigInt(11),
          turmaId: BigInt(3),
          data: new Date('2026-05-08'),
          tema: 'T2',
          turma: { id: BigInt(3), nome: 'A' },
          frequencias: [],
        },
      ]);
      prisma.encontroCatequetico.count.mockResolvedValue(2);
      prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([1, 2, 3, 4].map((id) => legado(id, 3)));
      prisma.frequencia.findMany.mockResolvedValue([registro(10, 1), registro(10, 2)]);

      const { frequencias } = await service.listarFrequenciaTurma('3', USER_ROLES.COORDENADOR);

      expect(frequencias[0]).toMatchObject({
        total: 2,
        presentes: 1,
        ausentes: 1,
        percentual: 50,
        chamada: { situacao: 'PARCIAL', registrados: 2, esperados: 4, confiabilidade: 'LEGADA' },
      });
      expect(frequencias[1].chamada.situacao).toBe('PENDENTE');
    });

    it('administrador consulta; secretaria e responsável não consultam a turma', async () => {
      prisma.encontroCatequetico.findMany.mockResolvedValue([]);
      prisma.encontroCatequetico.count.mockResolvedValue(0);
      await expect(service.listarFrequenciaTurma('3', USER_ROLES.ADMINISTRADOR)).resolves.toMatchObject({ total: 0 });
      await expect(service.listarFrequenciaTurma('3', USER_ROLES.SECRETARIA)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(service.listarFrequenciaTurma('3', USER_ROLES.RESPONSAVEL)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('registrarFrequencia', () => {
    const presencas = [
      { catequizandoId: '1', status: StatusFrequencia.PRESENTE },
      { catequizandoId: '2', status: StatusFrequencia.AUSENTE },
    ];

    it('exige que o catequista seja da turma do encontro pelo usuarioId', async () => {
      prisma.encontroCatequetico.findFirst.mockResolvedValue(null);

      await expect(service.registrarFrequencia('5', { encontroId: '9', presencas })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.encontroCatequetico.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: BigInt(9), turma: vinculo(5) } }),
      );
      expect(prisma.frequencia.upsert).not.toHaveBeenCalled();
    });

    it('grava em transação serializável com dataRegistro e informa chamada parcial', async () => {
      prisma.encontroCatequetico.findFirst.mockResolvedValue({ turmaId: BigInt(4), data: new Date('2026-05-01') });
      prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([1, 2, 3].map((id) => legado(id, 4)));
      prisma.frequencia.findMany.mockResolvedValue([registro(9, 1), registro(9, 2)]);

      const result = await service.registrarFrequencia('5', { encontroId: '9', presencas });

      expect(prisma.$transaction).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ isolationLevel: 'Serializable' }),
      );
      expect(prisma.frequencia.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.frequencia.upsert).toHaveBeenCalledWith({
        where: { catequizandoId_encontroId: { catequizandoId: BigInt(2), encontroId: BigInt(9) } },
        create: { catequizandoId: BigInt(2), encontroId: BigInt(9), status: 'AUSENTE', dataRegistro: expect.any(Date) },
        update: { status: 'AUSENTE', dataRegistro: expect.any(Date) },
        select: { id: true },
      });
      expect(result).toMatchObject({
        encontroId: '9',
        registradas: 2,
        chamada: { situacao: 'PARCIAL', registrados: 2, esperados: 3, confiabilidade: 'LEGADA' },
      });
    });

    describe('justificativa ao registrar', () => {
      const prepara = () => {
        prisma.encontroCatequetico.findFirst.mockResolvedValue({ turmaId: BigInt(4), data: new Date('2026-05-01') });
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([1, 2].map((id) => legado(id, 4)));
        prisma.frequencia.findMany.mockResolvedValue([]);
        prisma.frequencia.upsert.mockResolvedValue({ id: BigInt(77) });
        prisma.justificativa.findFirst.mockResolvedValue(null);
      };
      const justificar = (motivo?: string) =>
        service.registrarFrequencia('5', {
          encontroId: '9',
          presencas: [{ catequizandoId: '1', status: StatusFrequencia.JUSTIFICADO, ...(motivo === undefined ? {} : { motivo }) }],
        });

      it('exige motivo para justificar e não grava nada sem ele', async () => {
        prepara();
        await expect(justificar('   ')).rejects.toThrow(BadRequestException);
        expect(prisma.frequencia.upsert).not.toHaveBeenCalled();
        expect(prisma.justificativa.create).not.toHaveBeenCalled();
      });

      it('cria a justificativa com o motivo informado', async () => {
        prepara();
        await justificar('  Doença  ');
        expect(prisma.justificativa.create).toHaveBeenCalledWith({
          data: { frequenciaId: BigInt(77), motivo: 'Doença', status: 'PENDENTE' },
        });
      });

      it('atualiza o motivo quando a frequência já tinha justificativa', async () => {
        prepara();
        prisma.justificativa.findFirst.mockResolvedValue({ id: BigInt(3) });
        await justificar('Viagem');
        expect(prisma.justificativa.update).toHaveBeenCalledWith({ where: { id: BigInt(3) }, data: { motivo: 'Viagem' } });
        expect(prisma.justificativa.create).not.toHaveBeenCalled();
      });

      it('aceita reenviar JUSTIFICADO sem motivo se já havia justificativa registrada', async () => {
        prepara();
        prisma.frequencia.findMany.mockResolvedValue([registro(9, 1)]);
        await expect(justificar()).resolves.toMatchObject({ registradas: 1 });
        expect(prisma.justificativa.create).not.toHaveBeenCalled();
      });
    });

    it('conclui a chamada quando todos os catequizandos da turma têm registro', async () => {
      prisma.encontroCatequetico.findFirst.mockResolvedValue({ turmaId: BigInt(4), data: new Date('2026-05-01') });
      prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([1, 2].map((id) => legado(id, 4)));
      prisma.frequencia.findMany.mockResolvedValue([registro(9, 1), registro(9, 2)]);

      const result = await service.registrarFrequencia('5', { encontroId: '9', presencas });

      expect(result.chamada).toMatchObject({ situacao: 'CONCLUIDA', registrados: 2, esperados: 2 });
    });

    it('rejeita lista vazia, duplicados, ids inválidos e catequizando de outra turma sem gravar', async () => {
      await expect(service.registrarFrequencia('5', { encontroId: '9', presencas: [] })).rejects.toThrow(
        'Informe ao menos uma presença.',
      );
      await expect(
        service.registrarFrequencia('5', { encontroId: '9', presencas: [presencas[0], presencas[0]] }),
      ).rejects.toThrow('Existem registros duplicados');
      await expect(service.registrarFrequencia('5', { encontroId: 'abc', presencas })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(
        service.registrarFrequencia('5', { encontroId: '9', presencas: [{ ...presencas[0], catequizandoId: '1;2' }] }),
      ).rejects.toBeInstanceOf(BadRequestException);

      prisma.encontroCatequetico.findFirst.mockResolvedValue({ turmaId: BigInt(4), data: new Date('2026-05-01') });
      prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([legado(1, 4)]);
      await expect(service.registrarFrequencia('5', { encontroId: '9', presencas })).rejects.toThrow(
        'Alguns catequizandos não pertenciam a esta turma na data do encontro',
      );
      expect(prisma.frequencia.upsert).not.toHaveBeenCalled();
    });

    it('registrar de novo o mesmo catequizando atualiza o registro (upsert) em vez de duplicar', async () => {
      prisma.encontroCatequetico.findFirst.mockResolvedValue({ turmaId: BigInt(4), data: new Date('2026-05-01') });
      prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([legado(1, 4)]);

      await service.registrarFrequencia('5', { encontroId: '9', presencas: [presencas[0]] });
      await service.registrarFrequencia('5', {
        encontroId: '9',
        presencas: [{ catequizandoId: '1', status: StatusFrequencia.AUSENTE }],
      });

      expect(prisma.frequencia.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.frequencia.upsert.mock.calls[1][0].update).toMatchObject({ status: 'AUSENTE' });
    });

    describe('elegibilidade pela composição histórica', () => {
      const encontroEm = (iso: string) =>
        prisma.encontroCatequetico.findFirst.mockResolvedValue({ turmaId: BigInt(4), data: new Date(iso) });
      const tenta = (ids: string[]) =>
        service.registrarFrequencia('5', {
          encontroId: '9',
          presencas: ids.map((catequizandoId) => ({ catequizandoId, status: StatusFrequencia.PRESENTE })),
        });
      const periodo = (c: number, inicio: string | null, fim: string | null = null) => ({
        catequizandoId: BigInt(c),
        turmaId: BigInt(4),
        inicioEm: inicio ? new Date(inicio) : null,
        fimEm: fim ? new Date(fim) : null,
      });

      it('impede registrar quem entrou depois do encontro, sem gravar nada', async () => {
        encontroEm('2026-05-01T10:00:00Z');
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([
          periodo(1, null),
          periodo(2, '2026-06-01T00:00:00Z'),
        ]);
        await expect(tenta(['1', '2'])).rejects.toBeInstanceOf(BadRequestException);
        expect(prisma.frequencia.upsert).not.toHaveBeenCalled();
      });

      it('aceita quem foi transferido ou desvinculado depois do encontro (era da turma na data)', async () => {
        encontroEm('2026-05-01T10:00:00Z');
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([
          periodo(1, null, '2026-05-10T00:00:00Z'), // transferido depois
          periodo(2, '2026-01-10T00:00:00Z', '2026-05-20T00:00:00Z'), // desvinculado depois
        ]);
        await expect(tenta(['1', '2'])).resolves.toMatchObject({ registradas: 2 });
        expect(prisma.frequencia.upsert).toHaveBeenCalledTimes(2);
      });

      it('impede registrar quem já tinha saído antes do encontro', async () => {
        encontroEm('2026-05-01T10:00:00Z');
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, null, '2026-04-01T00:00:00Z')]);
        await expect(tenta(['1'])).rejects.toBeInstanceOf(BadRequestException);
      });

      it('compara por instante: início igual à data vale; 1 ms antes não; fim igual à data não vale', async () => {
        encontroEm('2026-05-01T10:00:00.000Z');
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, '2026-05-01T10:00:00.000Z')]);
        await expect(tenta(['1'])).resolves.toMatchObject({ registradas: 1 });

        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, '2026-05-01T10:00:00.001Z')]);
        await expect(tenta(['1'])).rejects.toBeInstanceOf(BadRequestException);

        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, null, '2026-05-01T10:00:00.000Z')]);
        await expect(tenta(['1'])).rejects.toBeInstanceOf(BadRequestException);
      });

      it('vínculo legado (início desconhecido) é elegível; o registro antigo existente é preservado (upsert, sem delete)', async () => {
        encontroEm('2026-05-01T10:00:00Z');
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([periodo(1, null)]);
        await expect(tenta(['1'])).resolves.toMatchObject({ chamada: { confiabilidade: 'LEGADA' } });
        expect(prisma.frequencia.upsert).toHaveBeenCalledTimes(1);
      });

      it('catequista de outra turma continua barrado antes de qualquer consulta de elegibilidade', async () => {
        prisma.encontroCatequetico.findFirst.mockResolvedValue(null);
        await expect(tenta(['1'])).rejects.toBeInstanceOf(ForbiddenException);
        expect(prisma.catequizandoTurmaVinculo.findMany).not.toHaveBeenCalled();
      });
    });

    describe('concorrência', () => {
      const serializacao = Object.assign(new Error('conflito'), { code: 'P2034' });

      it('repete a transação quando há conflito de serialização', async () => {
        prisma.$transaction.mockRejectedValueOnce(serializacao).mockImplementation(async (fn) => fn(prisma));
        prisma.encontroCatequetico.findFirst.mockResolvedValue({ turmaId: BigInt(4), data: new Date('2026-05-01') });
        prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([legado(1, 4), legado(2, 4)]);

        await expect(service.registrarFrequencia('5', { encontroId: '9', presencas })).resolves.toMatchObject({
          registradas: 2,
        });
        expect(prisma.$transaction).toHaveBeenCalledTimes(2);
      });

      it('responde 409 depois de três conflitos seguidos, inclusive criação simultânea (P2002)', async () => {
        prisma.$transaction.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));

        await expect(service.registrarFrequencia('5', { encontroId: '9', presencas })).rejects.toBeInstanceOf(
          ConflictException,
        );
        expect(prisma.$transaction).toHaveBeenCalledTimes(3);
      });

      it('não repete erros que não são de concorrência', async () => {
        prisma.$transaction.mockRejectedValue(new Error('falha de conexão'));

        await expect(service.registrarFrequencia('5', { encontroId: '9', presencas })).rejects.toThrow(
          'falha de conexão',
        );
        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('correção de frequência', () => {
    const registro = (usuarioIds: number[]) => ({
      id: BigInt(1),
      encontro: { turma: { catequistas: usuarioIds.map((id) => ({ catequista: { usuarioId: BigInt(id) } })) } },
    });

    beforeEach(() => {
      prisma.frequencia.update.mockResolvedValue({ id: BigInt(1), status: 'PRESENTE', dataRegistro: new Date() });
    });

    it.each([USER_ROLES.COORDENADOR, USER_ROLES.ADMINISTRADOR])('%s corrige e renova dataRegistro', async (role) => {
      prisma.frequencia.findUnique.mockResolvedValue(registro([99]));

      await service.atualizarFrequencia('1', role, '5', { status: StatusFrequencia.PRESENTE });

      expect(prisma.frequencia.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'PRESENTE', dataRegistro: expect.any(Date) } }),
      );
    });

    it('catequista da turma corrige; de outra turma não; responsável nunca', async () => {
      prisma.frequencia.findUnique.mockResolvedValue(registro([5]));
      await service.atualizarFrequencia('1', USER_ROLES.CATEQUISTA, '5', { status: StatusFrequencia.PRESENTE });
      expect(prisma.frequencia.update).toHaveBeenCalledTimes(1);

      prisma.frequencia.findUnique.mockResolvedValue(registro([99]));
      await expect(
        service.atualizarFrequencia('1', USER_ROLES.CATEQUISTA, '5', { status: StatusFrequencia.PRESENTE }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.atualizarFrequencia('1', USER_ROLES.RESPONSAVEL, '5', { status: StatusFrequencia.PRESENTE }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.frequencia.update).toHaveBeenCalledTimes(1);
    });

    it('registra justificativa quando a correção é JUSTIFICADO com motivo', async () => {
      prisma.frequencia.findUnique.mockResolvedValue(registro([5]));

      await service.atualizarFrequencia('1', USER_ROLES.CATEQUISTA, '5', {
        status: StatusFrequencia.JUSTIFICADO,
        motivo: 'Doença',
      });

      expect(prisma.justificativa.create).toHaveBeenCalledWith({
        data: { frequenciaId: BigInt(1), motivo: 'Doença', status: 'PENDENTE' },
      });
    });
  });

  describe('consulta por catequizando e identificadores', () => {
    it('responsável só vê a frequência de filho cujo cadastro pertence ao seu usuário', async () => {
      prisma.catequizando.findFirst.mockResolvedValue(null);

      await expect(service.listarFrequenciaCatequizando('12', USER_ROLES.RESPONSAVEL, '7')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.catequizando.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: BigInt(12), responsavel: { usuarioId: BigInt(7) } } }),
      );
    });

    it('frequência do filho: ignora encontros cancelados, não conta chamada pendente e usa totais de todos os registros', async () => {
      prisma.catequizando.findFirst.mockResolvedValue({ id: BigInt(12) });
      prisma.catequizando.findUnique.mockResolvedValue({ id: BigInt(12), nome: 'Ana', turmaId: BigInt(4) });
      prisma.frequencia.findMany.mockResolvedValue([]);
      // total, presentes, ausentes, justificados (o total vem do banco, não da página)
      prisma.frequencia.count
        .mockResolvedValueOnce(8)
        .mockResolvedValueOnce(6)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1);

      const resultado = await service.listarFrequenciaCatequizando('12', USER_ROLES.RESPONSAVEL, '7', undefined, 1, 0);

      expect(resultado.catequizando).toMatchObject({
        totalEncontros: 8,
        presentes: 6,
        ausentes: 1,
        justificados: 1,
        percentual: 75,
      });
      const filtro = prisma.frequencia.findMany.mock.calls.at(-1)[0].where;
      expect(JSON.stringify(filtro.encontro, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))).toContain(
        '[CANCELADO]',
      );
      expect(filtro.encontro.AND[0]).toEqual({ turmaId: BigInt(4) });
      // Contagens por status usam o mesmo filtro de registros válidos
      expect(prisma.frequencia.count.mock.calls.map((c: any[]) => c[0].where.status)).toEqual([
        undefined,
        'PRESENTE',
        'AUSENTE',
        'JUSTIFICADO',
      ]);
    });

    it('sem registros válidos o percentual é 0 (chamada pendente não vira falta)', async () => {
      prisma.catequizando.findFirst.mockResolvedValue({ id: BigInt(12) });
      prisma.catequizando.findUnique.mockResolvedValue({ id: BigInt(12), nome: 'Ana', turmaId: BigInt(4) });
      prisma.frequencia.findMany.mockResolvedValue([]);
      prisma.frequencia.count.mockResolvedValue(0);

      const resultado = await service.listarFrequenciaCatequizando('12', USER_ROLES.RESPONSAVEL, '7');

      expect(resultado.catequizando).toMatchObject({ totalEncontros: 0, ausentes: 0, percentual: 0 });
    });

    it('rejeita identificadores inválidos com 400 e limita a paginação', async () => {
      await expect(service.listarFrequenciaTurma('abc', USER_ROLES.COORDENADOR)).rejects.toThrow(
        'Identificador inválido.',
      );

      prisma.encontroCatequetico.findMany.mockResolvedValue([]);
      prisma.encontroCatequetico.count.mockResolvedValue(0);
      await service.listarFrequenciaTurma('4', USER_ROLES.COORDENADOR, 100000, -5);
      expect(prisma.encontroCatequetico.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100, skip: 0 }));
    });
  });

  describe('análise da coordenação (registros e estatísticas por turma)', () => {
    it.each([USER_ROLES.CATEQUISTA, USER_ROLES.RESPONSAVEL, USER_ROLES.SECRETARIA])(
      '%s não acessa registros nem estatísticas da turma',
      async (role) => {
        await expect(service.listarRegistrosTurma('3', role)).rejects.toThrow(ForbiddenException);
        await expect(service.estatisticasTurma('3', role)).rejects.toThrow(ForbiddenException);
        expect(prisma.frequencia.findMany).not.toHaveBeenCalled();
        expect(prisma.turma.findUnique).not.toHaveBeenCalled();
      },
    );

    it('lista registros individuais com nome do catequizando', async () => {
      prisma.frequencia.findMany.mockResolvedValue([
        {
          id: 1n,
          catequizandoId: 2n,
          encontroId: 3n,
          status: 'AUSENTE',
          dataRegistro: new Date('2026-05-01'),
          catequizando: { id: 2n, nome: 'Ana' },
          encontro: { id: 3n, data: new Date('2026-05-01'), tema: 'T' },
        },
      ]);
      prisma.frequencia.count.mockResolvedValue(1);

      const r = await service.listarRegistrosTurma('3', USER_ROLES.COORDENADOR);

      expect(prisma.frequencia.findMany.mock.calls[0][0].where).toEqual({ encontro: { turmaId: 3n } });
      expect(r).toMatchObject({ total: 1, frequencias: [{ id: '1', catequizandoNome: 'Ana', status: 'AUSENTE' }] });
      await expect(service.listarRegistrosTurma('x', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(BadRequestException);
    });

    it('calcula estatísticas ignorando encontros cancelados e classificando as chamadas', async () => {
      prisma.turma.findUnique.mockResolvedValue({ id: 3n, nome: 'T', _count: { catequizandos: 2 } });
      prisma.encontroCatequetico.findMany.mockResolvedValue([
        { id: 1n, turmaId: 3n, data: new Date('2026-05-01'), observacoes: null },
        { id: 2n, turmaId: 3n, data: new Date('2026-05-08'), observacoes: 'x' },
        { id: 3n, turmaId: 3n, data: new Date('2026-05-15'), observacoes: null },
        { id: 4n, turmaId: 3n, data: new Date('2026-05-22'), observacoes: '[CANCELADO] Motivo: x. Original: ' },
      ]);
      prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([legado(1, 3), legado(2, 3)]);
      prisma.frequencia.findMany.mockResolvedValue([registro(2, 1), registro(3, 1), registro(3, 2)]);
      prisma.frequencia.groupBy
        .mockResolvedValueOnce([
          { status: 'PRESENTE', _count: { _all: 2 } },
          { status: 'AUSENTE', _count: { _all: 1 } },
        ])
        .mockResolvedValueOnce([
          { catequizandoId: 1n, status: 'PRESENTE', _count: { _all: 2 } },
          { catequizandoId: 2n, status: 'AUSENTE', _count: { _all: 1 } },
        ]);
      prisma.catequizando.findMany.mockResolvedValue([
        { id: 1n, nome: 'Ana' },
        { id: 2n, nome: 'Bia' },
      ]);

      const r = await service.estatisticasTurma('3', USER_ROLES.COORDENADOR);

      expect(r).toMatchObject({
        totalEncontros: 3,
        encontrosCancelados: 1,
        chamadas: { pendentes: 1, parciais: 1, concluidas: 1 },
        confiabilidade: { confirmadas: 0, legadas: 3, necessitamRevisao: 0 },
        totalRegistros: 3,
        presentes: 2,
        ausentes: 1,
        percentualPresenca: 67,
      });
      expect(r.porCatequizando).toEqual([
        expect.objectContaining({ nome: 'Ana', percentualPresenca: 100 }),
        expect.objectContaining({ nome: 'Bia', percentualPresenca: 0 }),
      ]);
      // o filtro de cancelados precisa preservar encontros com observacoes NULL
      const filtro = prisma.frequencia.groupBy.mock.calls[0][0].where.encontro;
      expect(filtro.OR).toContainEqual({ observacoes: null });
    });

    it('turma inexistente: 404; sem registros: percentuais zerados', async () => {
      prisma.turma.findUnique.mockResolvedValue(null);
      await expect(service.estatisticasTurma('3', USER_ROLES.ADMINISTRADOR)).rejects.toThrow(NotFoundException);

      prisma.turma.findUnique.mockResolvedValue({ id: 3n, nome: 'T', _count: { catequizandos: 0 } });
      prisma.encontroCatequetico.findMany.mockResolvedValue([]);
      prisma.frequencia.groupBy.mockResolvedValue([]);
      const r = await service.estatisticasTurma('3', USER_ROLES.ADMINISTRADOR);
      expect(r).toMatchObject({ totalRegistros: 0, percentualPresenca: 0, porCatequizando: [] });
    });

    it('não registra chamada em encontro cancelado', async () => {
      prisma.encontroCatequetico.findFirst.mockResolvedValue({
        turmaId: 3n,
        observacoes: '[CANCELADO] Motivo: x. Original: ',
      });
      await expect(
        service.registrarFrequencia('1', {
          encontroId: '5',
          presencas: [{ catequizandoId: '1', status: StatusFrequencia.PRESENTE }],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.frequencia.upsert).not.toHaveBeenCalled();
    });
  });
});
