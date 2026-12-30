import { avaliarChamadaHistorica, avaliarEncontros, vinculoCobreData, VinculoPeriodo } from './composicao-historica';

const T0 = new Date('2026-03-01T00:00:00Z');
const antes = new Date('2026-02-01T12:00:00Z'); // anterior ao marco
const depois = new Date('2026-04-01T12:00:00Z'); // posterior ao marco

const v = (c: number, inicio: string | null, fim: string | null = null, turma = 1): VinculoPeriodo => ({
  catequizandoId: BigInt(c),
  turmaId: BigInt(turma),
  inicioEm: inicio ? new Date(inicio) : null,
  fimEm: fim ? new Date(fim) : null,
});
const avaliar = (data: Date, vinculos: VinculoPeriodo[], registrados: number[] = [], marcoEm: Date | null = T0) =>
  avaliarChamadaHistorica({ data, vinculos, marcoEm, registradosIds: registrados.map(String) });

describe('vinculoCobreData (inicioEm <= data < fimEm)', () => {
  const data = new Date('2026-04-01T12:00:00Z');
  it('início igual à data vale; fim igual à data não vale', () => {
    expect(vinculoCobreData({ inicioEm: data, fimEm: null }, data)).toBe(true);
    expect(vinculoCobreData({ inicioEm: null, fimEm: data }, data)).toBe(false);
  });
  it('início nulo (legado) e fim nulo (aberto) cobrem a data sem inventar limites', () => {
    expect(vinculoCobreData({ inicioEm: null, fimEm: null }, data)).toBe(true);
  });
});

describe('avaliarChamadaHistorica', () => {
  it('atribuição depois de um encontro antigo: o aluno não era esperado nem conta como pendência', () => {
    const r = avaliar(depois, [v(1, null), v(2, '2026-05-01T00:00:00Z')], [1]);
    expect(r).toMatchObject({ esperados: 1, registrados: 1, situacao: 'CONCLUIDA', confiabilidade: 'LEGADA' });
    expect(r.esperadosIds).toEqual(['1']);
  });

  it('remanejamento: o encontro anterior pertence à turma de origem e o posterior à de destino', () => {
    const origem = [v(1, null, '2026-04-10T00:00:00Z', 1)];
    const destino = [v(1, '2026-04-10T00:00:00Z', null, 2)];
    expect(avaliar(new Date('2026-04-05T10:00:00Z'), origem).esperados).toBe(1);
    expect(avaliar(new Date('2026-04-05T10:00:00Z'), destino).esperados).toBe(0);
    expect(avaliar(new Date('2026-04-15T10:00:00Z'), origem).esperados).toBe(0);
    expect(avaliar(new Date('2026-04-15T10:00:00Z'), destino).esperados).toBe(1);
  });

  it('desvinculação: depois do fim do vínculo o aluno deixa de ser esperado, e o registro antigo continua válido', () => {
    const vinculos = [v(1, null, '2026-04-10T00:00:00Z'), v(2, null)];
    const antigo = avaliar(new Date('2026-04-05T10:00:00Z'), vinculos, [1, 2]);
    expect(antigo).toMatchObject({ esperados: 2, registrados: 2, situacao: 'CONCLUIDA', foraDoVinculo: 0 });
    const novo = avaliar(new Date('2026-04-20T10:00:00Z'), vinculos, [2]);
    expect(novo).toMatchObject({ esperados: 1, registrados: 1, situacao: 'CONCLUIDA' });
  });

  it('chamada pendente, parcial e completa', () => {
    const vinculos = [v(1, null), v(2, null), v(3, null)];
    expect(avaliar(depois, vinculos).situacao).toBe('PENDENTE');
    expect(avaliar(depois, vinculos, [1, 2])).toMatchObject({ situacao: 'PARCIAL', registrados: 2, esperados: 3 });
    expect(avaliar(depois, vinculos, [1, 2, 3]).situacao).toBe('CONCLUIDA');
  });

  it('encontro anterior ao T0 é LEGADA, mesmo com registros consistentes, e usa vínculo sem início conhecido', () => {
    const r = avaliar(antes, [v(1, null), v(2, null)], [1, 2]);
    expect(r).toMatchObject({
      esperados: 2,
      situacao: 'CONCLUIDA',
      confiabilidade: 'LEGADA',
      motivos: ['ANTERIOR_AO_MARCO', 'VINCULO_LEGADO_SEM_INICIO'],
    });
  });

  it('encontro posterior ao T0 com vínculo legado de início desconhecido NÃO é confirmado automaticamente', () => {
    const r = avaliar(depois, [v(1, null)], [1]);
    expect(r).toMatchObject({ confiabilidade: 'LEGADA', motivos: ['VINCULO_LEGADO_SEM_INICIO'] });
  });

  it('encontro posterior ao T0 só com vínculos de início conhecido é CONFIRMADA', () => {
    const r = avaliar(
      depois,
      [v(1, '2026-03-05T00:00:00Z'), v(2, '2026-03-10T00:00:00Z', '2026-06-01T00:00:00Z')],
      [1, 2],
    );
    expect(r).toMatchObject({ confiabilidade: 'CONFIRMADA', motivos: [], situacao: 'CONCLUIDA' });
  });

  it('vínculo legado que não cobre a data não rebaixa a confiabilidade', () => {
    const r = avaliar(depois, [v(1, null, '2026-03-10T00:00:00Z'), v(2, '2026-03-05T00:00:00Z')], [2]);
    expect(r.confiabilidade).toBe('CONFIRMADA');
  });

  it('comparação por instante, em UTC, com precisão de milissegundo', () => {
    const t = '2026-04-01T12:00:00.000Z';
    const dia = (ms: number) => new Date(new Date(t).getTime() + ms);
    expect(avaliar(dia(0), [v(1, t)]).esperados).toBe(1); // início == data
    expect(avaliar(dia(-1), [v(1, t)]).esperados).toBe(0); // 1 ms antes do início
    expect(avaliar(dia(-1), [v(1, null, t)]).esperados).toBe(1); // 1 ms antes do fim
    expect(avaliar(dia(0), [v(1, null, t)]).esperados).toBe(0); // fim == data
    // mesmo instante escrito em horário local (UTC-3) é o mesmo instante
    expect(avaliar(new Date('2026-04-01T09:00:00-03:00'), [v(1, t)]).esperados).toBe(1);
  });

  it('registros de quem não era da turma na data: não contam como esperados nem como registrados e pedem revisão', () => {
    const r = avaliar(antes, [v(1, null)], [1, 8, 9]);
    expect(r).toMatchObject({
      esperados: 1,
      registrados: 1,
      foraDoVinculo: 2,
      confiabilidade: 'NECESSITA_REVISAO',
      motivos: ['ANTERIOR_AO_MARCO', 'VINCULO_LEGADO_SEM_INICIO', 'REGISTROS_FORA_DO_VINCULO'],
    });
  });

  it('registro de quem entrou na turma depois do encontro é inconsistência visível, não pendência resolvida', () => {
    const r = avaliar(depois, [v(1, null), v(2, '2026-06-01T00:00:00Z')], [2]);
    expect(r).toMatchObject({
      esperados: 1,
      registrados: 0,
      situacao: 'PENDENTE',
      foraDoVinculo: 1,
      confiabilidade: 'NECESSITA_REVISAO',
    });
  });

  it('turma sem catequizandos na data: sem participantes (não há chamada a fazer)', () => {
    expect(avaliar(depois, [])).toMatchObject({ esperados: 0, semParticipantes: true, confiabilidade: 'CONFIRMADA' });
  });

  it('sem marco T0 gravado não há fallback silencioso: precisa de revisão', () => {
    expect(avaliar(depois, [v(1, null)], [1], null)).toMatchObject({
      confiabilidade: 'NECESSITA_REVISAO',
      motivos: ['MARCO_AUSENTE', 'VINCULO_LEGADO_SEM_INICIO'],
    });
  });

  it('o mesmo catequizando com dois vínculos na turma é contado uma vez', () => {
    const r = avaliar(depois, [v(1, null, '2026-03-10T00:00:00Z'), v(1, '2026-03-20T00:00:00Z', null)]);
    expect(r.esperados).toBe(1);
  });
});

describe('avaliarEncontros (lote)', () => {
  const montar = (vinculos: VinculoPeriodo[], registros: { encontroId: bigint; catequizandoId: bigint }[]) => ({
    catequizandoTurmaVinculo: { findMany: jest.fn().mockResolvedValue(vinculos) },
    historicoVinculosMarco: { findUnique: jest.fn().mockResolvedValue({ marcoEm: T0 }) },
    frequencia: { findMany: jest.fn().mockResolvedValue(registros) },
  });

  it('faz uma consulta de cada tipo para todos os encontros e várias turmas (sem N+1)', async () => {
    const prisma = montar([v(1, null, null, 1), v(2, null, null, 2)], [{ encontroId: 10n, catequizandoId: 1n }]);
    const r = await avaliarEncontros(prisma as never, [
      { id: 10n, turmaId: 1n, data: depois },
      { id: 11n, turmaId: 1n, data: new Date('2026-04-08T12:00:00Z') },
      { id: 12n, turmaId: 2n, data: antes },
    ]);
    expect(prisma.catequizandoTurmaVinculo.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.historicoVinculosMarco.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.frequencia.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.catequizandoTurmaVinculo.findMany.mock.calls[0][0].where.turmaId).toEqual({ in: [1n, 2n] });
    expect(r.get('10')).toMatchObject({ situacao: 'CONCLUIDA', confiabilidade: 'LEGADA' });
    expect(r.get('11')).toMatchObject({ situacao: 'PENDENTE' });
    expect(r.get('12')).toMatchObject({ confiabilidade: 'LEGADA', esperados: 1 });
  });

  it('sem encontros não consulta o banco', async () => {
    const prisma = montar([], []);
    expect((await avaliarEncontros(prisma as never, [])).size).toBe(0);
    expect(prisma.frequencia.findMany).not.toHaveBeenCalled();
  });
});
