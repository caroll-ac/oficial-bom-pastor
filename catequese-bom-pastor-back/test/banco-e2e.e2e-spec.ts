import { assertBancoE2E, assertConectadoAoBancoE2E } from './support/banco-e2e';

// Não toca em banco algum: só prova que a trava recusa tudo que não seja o banco descartável de e2e.
describe('trava do banco de e2e', () => {
  const base = 'postgresql://u:p@localhost:55433';

  it('aceita somente localhost:55433/catequese_e2e_temp', () => {
    expect(() => assertBancoE2E(`${base}/catequese_e2e_temp?schema=public`)).not.toThrow();
    expect(() => assertBancoE2E('postgresql://u:p@127.0.0.1:55433/catequese_e2e_temp')).not.toThrow();
  });

  it.each([
    ['homologação manual', `${base}/catequese_homolog_test`],
    ['banco principal', 'postgresql://postgres:x@localhost:5432/catequese_db'],
    ['porta errada', 'postgresql://u:p@localhost:5432/catequese_e2e_temp'],
    ['host remoto', 'postgresql://u:p@db.exemplo.com:55433/catequese_e2e_temp'],
    ['nome parecido', `${base}/catequese_e2e_temp2`],
    ['sem banco', base],
    ['redirecionada por host', `${base}/catequese_e2e_temp?host=db.exemplo.com`],
    ['redirecionada por dbname', `${base}/catequese_e2e_temp?dbname=catequese_db`],
    ['não é URL', 'isto não é uma url'],
    ['ausente (sem fallback para DATABASE_URL)', undefined],
  ])('recusa %s', (_nome, url) => {
    expect(() => assertBancoE2E(url as string | undefined)).toThrow(/catequese_e2e_temp/);
  });

  it('confirma o banco realmente conectado', async () => {
    const com = (nome: string) => ({ $queryRaw: async () => [{ current_database: nome }] }) as never;
    await expect(assertConectadoAoBancoE2E(com('catequese_e2e_temp'))).resolves.toBeUndefined();
    await expect(assertConectadoAoBancoE2E(com('catequese_homolog_test'))).rejects.toThrow(/não ao banco de e2e/);
    await expect(assertConectadoAoBancoE2E(com('catequese_db'))).rejects.toThrow(/abortado/);
  });
});
