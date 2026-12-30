import { ForbiddenException } from '@nestjs/common';
import { USER_ROLES } from '../../common/constants/user-roles';
import {
  avaliarFrequencia,
  carregarConfiguracaoFrequencia,
  LIMITE_FREQUENCIA_PADRAO,
  MINIMO_REGISTROS_PADRAO,
} from './alerta-frequencia';
import { ENCONTRO_NAO_CANCELADO } from './chamada';
import { FrequenciaService } from './frequencia.service';

describe('limite e avaliação de frequência', () => {
  it('abaixo, exatamente no limite e acima', () => {
    expect(avaliarFrequencia(2, 4, 75)).toEqual({ percentualPresenca: 50, abaixoDoLimite: true });
    expect(avaliarFrequencia(3, 4, 75)).toEqual({ percentualPresenca: 75, abaixoDoLimite: false });
    expect(avaliarFrequencia(4, 5, 75)).toEqual({ percentualPresenca: 80, abaixoDoLimite: false });
    expect(avaliarFrequencia(2, 3, 75).abaixoDoLimite).toBe(true);
  });
  it('catequizando sem registros ou com poucos registros não gera alerta', () => {
    expect(avaliarFrequencia(0, 0, 75)).toEqual({ percentualPresenca: 0, abaixoDoLimite: false });
    expect(avaliarFrequencia(0, 2, 75).abaixoDoLimite).toBe(false);
  });
  it('novo limite e novo mínimo mudam o resultado', () => {
    expect(avaliarFrequencia(3, 4, 80).abaixoDoLimite).toBe(true); // 75% < 80%
    expect(avaliarFrequencia(3, 4, 70).abaixoDoLimite).toBe(false);
    expect(avaliarFrequencia(1, 2, 75, 2).abaixoDoLimite).toBe(true); // mínimo 2 já alerta
    expect(avaliarFrequencia(1, 2, 75, 5).abaixoDoLimite).toBe(false);
  });
});

describe('carregarConfiguracaoFrequencia', () => {
  const leitor = (valor: unknown) => ({ frequenciaConfiguracao: { findUnique: jest.fn().mockResolvedValue(valor) } });
  it('sem linha no banco usa os padrões 75% e 3 registros', async () => {
    const l = leitor(null);
    await expect(carregarConfiguracaoFrequencia(l as never)).resolves.toEqual({
      limitePercentual: LIMITE_FREQUENCIA_PADRAO,
      minimoRegistros: MINIMO_REGISTROS_PADRAO,
    });
    expect(l.frequenciaConfiguracao.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 1 } }));
  });
  it('com linha, usa os valores gravados', async () => {
    await expect(carregarConfiguracaoFrequencia(leitor({ limitePercentual: 60, minimoRegistros: 5 }) as never)).resolves.toEqual({
      limitePercentual: 60,
      minimoRegistros: 5,
    });
  });
});

describe('FrequenciaService.acompanhamento', () => {
  const prisma = {
    turma: { findMany: jest.fn() },
    frequenciaConfiguracao: { findUnique: jest.fn() },
    encontroCatequetico: { findMany: jest.fn() },
    frequencia: { groupBy: jest.fn(), findMany: jest.fn() },
    catequizando: { findMany: jest.fn() },
    catequizandoTurmaVinculo: { findMany: jest.fn() },
    historicoVinculosMarco: { findUnique: jest.fn() },
  };
  const service = new FrequenciaService(prisma as never);
  const agora = new Date('2026-06-10T12:00:00Z');
  const turma = (id: number, nome: string, n: number) => ({ id: BigInt(id), nome, _count: { catequizandos: n } });
  const g = (c: number, status: string, n: number) => ({ catequizandoId: BigInt(c), status, _count: { _all: n } });

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.frequenciaConfiguracao.findUnique.mockResolvedValue(null); // padrões
    prisma.turma.findMany.mockResolvedValue([turma(1, 'Turma A', 4), turma(2, 'Turma B', 0), turma(3, 'Turma C', 2)]);
    prisma.encontroCatequetico.findMany.mockResolvedValue([
      { id: 10n, turmaId: 1n, data: new Date('2026-05-01') }, // pendente
      { id: 11n, turmaId: 1n, data: new Date('2026-05-08') }, // parcial
      { id: 12n, turmaId: 1n, data: new Date('2026-05-15') }, // completa
    ]);
    prisma.historicoVinculosMarco.findUnique.mockResolvedValue({ marcoEm: new Date('2026-01-01T00:00:00Z') });
    prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([
      ...[1n, 2n, 3n, 4n].map((c) => ({ catequizandoId: c, turmaId: 1n, inicioEm: null, fimEm: null })),
      ...[5n, 6n].map((c) => ({ catequizandoId: c, turmaId: 3n, inicioEm: null, fimEm: null })),
    ]);
    prisma.frequencia.findMany.mockResolvedValue([
      ...[1n, 2n].map((c) => ({ encontroId: 11n, catequizandoId: c })),
      ...[1n, 2n, 3n, 4n].map((c) => ({ encontroId: 12n, catequizandoId: c })),
    ]);
    prisma.frequencia.groupBy.mockResolvedValue([
      g(1, 'PRESENTE', 3), g(1, 'AUSENTE', 1), // 75% no limite
      g(2, 'PRESENTE', 2), g(2, 'AUSENTE', 1), g(2, 'JUSTIFICADO', 1), // 50%: justificada não conta como presença
      g(3, 'AUSENTE', 1), // 1 registro: abaixo do mínimo
      g(5, 'PRESENTE', 4), // 100%
    ]);
    prisma.catequizando.findMany.mockResolvedValue([
      { id: 1n, nome: 'Ana', turmaId: 1n },
      { id: 2n, nome: 'Bia', turmaId: 1n },
      { id: 3n, nome: 'Caio', turmaId: 1n },
      { id: 5n, nome: 'Eva', turmaId: 3n },
    ]);
  });

  it('só Coordenador e Administrador acompanham', async () => {
    for (const perfil of [USER_ROLES.CATEQUISTA, USER_ROLES.RESPONSAVEL, USER_ROLES.SECRETARIA]) {
      await expect(service.acompanhamento(perfil, agora)).rejects.toBeInstanceOf(ForbiddenException);
    }
    await expect(service.acompanhamento(USER_ROLES.COORDENADOR, agora)).resolves.toBeDefined();
    await expect(service.acompanhamento(USER_ROLES.ADMINISTRADOR, agora)).resolves.toBeDefined();
  });

  it('conta chamadas pendentes e parciais; completa, turma sem alunos e turma sem encontros não geram pendência', async () => {
    const r = await service.acompanhamento(USER_ROLES.COORDENADOR, agora);
    expect(r.chamadas).toEqual({ pendentes: 1, parciais: 1, turmasComPendencia: 1, legadas: 3, necessitamRevisao: 0 });
    expect(r.turmas).toEqual([
      { turmaId: '1', nome: 'Turma A', pendentes: 1, parciais: 1, abaixoDoLimite: 1, legadas: 3, necessitamRevisao: 0 },
    ]);
  });

  it('consulta só encontros já realizados e não cancelados, de todas as turmas (a composição é a da data)', async () => {
    await service.acompanhamento(USER_ROLES.COORDENADOR, agora);
    const where = prisma.encontroCatequetico.findMany.mock.calls[0][0].where;
    expect(where.data).toEqual({ lt: agora }); // encontro futuro não é pendência
    expect(where.AND).toEqual([ENCONTRO_NAO_CANCELADO]); // cancelado não é pendência
    expect(where.turmaId).toEqual({ in: [1n, 2n, 3n] });
    expect(prisma.frequencia.groupBy.mock.calls[0][0].where.encontro).toMatchObject(ENCONTRO_NAO_CANCELADO);
  });

  it('lista catequizandos abaixo do limite: no limite, acima, sem registros e poucos registros ficam de fora', async () => {
    const r = await service.acompanhamento(USER_ROLES.COORDENADOR, agora);
    expect(r.limitePercentual).toBe(75);
    expect(r.catequizandosAbaixoDoLimite.total).toBe(1);
    expect(r.catequizandosAbaixoDoLimite.itens).toEqual([
      { catequizandoId: '2', nome: 'Bia', turmaId: '1', turmaNome: 'Turma A', percentualPresenca: 50, registros: 4 },
    ]);
  });

  it('a configuração gravada pelo Administrador passa a valer nos alertas na consulta seguinte', async () => {
    prisma.frequenciaConfiguracao.findUnique.mockResolvedValue({ limitePercentual: 80, minimoRegistros: 3 });
    const r = await service.acompanhamento(USER_ROLES.COORDENADOR, agora);
    expect(r.limitePercentual).toBe(80);
    // Ana (75%) agora está abaixo de 80%; Bia (50%) continua abaixo
    expect(r.catequizandosAbaixoDoLimite.itens.map((i) => i.nome)).toEqual(['Bia', 'Ana']);
    prisma.frequenciaConfiguracao.findUnique.mockResolvedValue({ limitePercentual: 50, minimoRegistros: 4 });
    const s = await service.acompanhamento(USER_ROLES.COORDENADOR, agora);
    expect(s.minimoRegistros).toBe(4);
    expect(s.catequizandosAbaixoDoLimite.total).toBe(0); // Bia está exatamente em 50%
  });

  it('turma sem catequizandos na data do encontro não tem chamada a fazer', async () => {
    prisma.turma.findMany.mockResolvedValue([turma(2, 'Turma B', 0)]);
    prisma.encontroCatequetico.findMany.mockResolvedValue([{ id: 20n, turmaId: 2n, data: new Date('2026-05-01') }]);
    prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([]);
    prisma.frequencia.findMany.mockResolvedValue([]);
    const r = await service.acompanhamento(USER_ROLES.COORDENADOR, agora);
    expect(r.chamadas).toMatchObject({ pendentes: 0, parciais: 0, turmasComPendencia: 0 });
    expect(r.catequizandosAbaixoDoLimite).toEqual({ total: 0, itens: [] });
    expect(r.turmas).toEqual([]);
  });

  it('encontro com a turma de hoje, mas sem quem já saiu: usa a composição da data, não a atual', async () => {
    // Dani saiu da turma 1 em 2026-05-05: no encontro de 05-01 era esperada; no de 05-08 não.
    prisma.encontroCatequetico.findMany.mockResolvedValue([
      { id: 10n, turmaId: 1n, data: new Date('2026-05-01') },
      { id: 11n, turmaId: 1n, data: new Date('2026-05-08') },
    ]);
    prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([
      { catequizandoId: 1n, turmaId: 1n, inicioEm: null, fimEm: null },
      { catequizandoId: 9n, turmaId: 1n, inicioEm: null, fimEm: new Date('2026-05-05') },
    ]);
    prisma.frequencia.findMany.mockResolvedValue([
      { encontroId: 10n, catequizandoId: 1n },
      { encontroId: 11n, catequizandoId: 1n },
    ]);
    const r = await service.acompanhamento(USER_ROLES.COORDENADOR, agora);
    // 05-01: 1 de 2 esperados (parcial); 05-08: 1 de 1 (completa)
    expect(r.chamadas).toMatchObject({ pendentes: 0, parciais: 1 });
  });

  it('informa chamadas legadas (antes do marco T0) e as que necessitam de revisão', async () => {
    prisma.encontroCatequetico.findMany.mockResolvedValue([
      { id: 10n, turmaId: 1n, data: new Date('2025-11-01') }, // anterior ao marco: LEGADA
      { id: 11n, turmaId: 1n, data: new Date('2026-05-08') }, // registro de quem não era da turma: REVISÃO
    ]);
    prisma.catequizandoTurmaVinculo.findMany.mockResolvedValue([
      { catequizandoId: 1n, turmaId: 1n, inicioEm: null, fimEm: null },
    ]);
    prisma.frequencia.findMany.mockResolvedValue([{ encontroId: 11n, catequizandoId: 77n }]);
    const r = await service.acompanhamento(USER_ROLES.COORDENADOR, agora);
    expect(r.chamadas).toMatchObject({ legadas: 1, necessitamRevisao: 1, pendentes: 2 });
    expect(r.turmas[0]).toMatchObject({ turmaId: '1', legadas: 1, necessitamRevisao: 1 });
  });
});
