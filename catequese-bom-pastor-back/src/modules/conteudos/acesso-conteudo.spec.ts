import { filtroConteudoAcessivel } from './acesso-conteudo';

describe('filtroConteudoAcessivel', () => {
  const usuario = 7n;
  const [individual, automatico] = (filtroConteudoAcessivel(usuario).OR ?? []) as Array<Record<string, any>>;

  it('mantém a liberação individual ativa como acesso independente de etapa', () => {
    expect(individual).toEqual({ disponibilizacoes: { some: { ativo: true, catequista: { usuarioId: usuario } } } });
  });

  it('acesso automático exige turma ATIVA do catequista numa etapa do conteúdo', () => {
    const [porEtapa] = automatico.AND;
    expect(porEtapa.etapas.some.etapa.turmas.some).toEqual({
      ativa: true,
      catequistas: { some: { catequista: { usuarioId: usuario } } },
    });
  });

  it('restrição individual (qualquer registro sem liberação ativa) prevalece sobre o automático', () => {
    const [, semRegistro] = automatico.AND;
    expect(semRegistro).toEqual({ disponibilizacoes: { none: { catequista: { usuarioId: usuario } } } });
  });

  it('conteúdo sem etapa só é acessível por liberação individual (etapas exigidas no ramo automático)', () => {
    expect(automatico.AND[0].etapas.some).toBeDefined();
  });

  it('com turma, o automático vale só para a etapa daquela turma', () => {
    const [, auto] = (filtroConteudoAcessivel(usuario, 3n).OR ?? []) as Array<Record<string, any>>;
    expect(auto.AND[0].etapas.some.etapa.turmas.some).toMatchObject({ id: 3n, ativa: true });
    // a liberação individual continua valendo para qualquer turma
    expect((filtroConteudoAcessivel(usuario, 3n).OR ?? [])[0]).toEqual(individual);
  });
});
