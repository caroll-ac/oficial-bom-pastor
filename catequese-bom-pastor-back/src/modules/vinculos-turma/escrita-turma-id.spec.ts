import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

// Guarda estrutural: Catequizando.turmaId só é escrito pelo VinculoTurmaService (turma atual + histórico juntos).
// Qualquer outro update/create/upsert em catequizando com turmaId no `data` (ou turma: connect/disconnect) reprova.
describe('escrita de Catequizando.turmaId', () => {
  const raizSrc = join(__dirname, '..', '..');
  const raizBackend = join(raizSrc, '..');
  const permitido = join('modules', 'vinculos-turma', 'vinculo-turma.service.ts');

  const arquivos = (dir: string): string[] =>
    readdirSync(dir).flatMap((nome) => {
      const caminho = join(dir, nome);
      if (statSync(caminho).isDirectory()) return nome === 'node_modules' ? [] : arquivos(caminho);
      return caminho.endsWith('.ts') && !caminho.endsWith('.spec.ts') ? [caminho] : [];
    });

  /** Texto dos argumentos de uma chamada, com parênteses balanceados. */
  const argumentos = (texto: string, abre: number) => {
    let nivel = 0;
    for (let i = abre; i < texto.length; i++) {
      if (texto[i] === '(') nivel++;
      else if (texto[i] === ')' && --nivel === 0) return texto.slice(abre, i + 1);
    }
    return texto.slice(abre);
  };
  /** Bloco `data: { ... }` (chaves balanceadas) dentro dos argumentos. */
  const blocoData = (args: string) => {
    const m = /\bdata\s*:\s*\{/.exec(args);
    if (!m) return '';
    let nivel = 0;
    for (let i = m.index + m[0].length - 1; i < args.length; i++) {
      if (args[i] === '{') nivel++;
      else if (args[i] === '}' && --nivel === 0) return args.slice(m.index, i + 1);
    }
    return args.slice(m.index);
  };

  const infratores = (arquivo: string) => {
    const texto = readFileSync(arquivo, 'utf8');
    const achados: string[] = [];
    const re = /\.catequizando\.(create|createMany|update|updateMany|upsert)\s*\(/g;
    for (let m = re.exec(texto); m; m = re.exec(texto)) {
      const args = argumentos(texto, m.index + m[0].length - 1);
      const data = blocoData(args);
      if (
        /\bturmaId\b|\bturma\s*:\s*\{\s*(connect|disconnect)/.test(data) ||
        /\bturmaId\s*:/.test(args.replace(/\bwhere\s*:\s*\{[^}]*\}/g, ''))
      ) {
        achados.push(`${relative(raizBackend, arquivo)}: ${m[0]}`);
      }
    }
    return achados;
  };

  it('nenhum código (serviços e seeds) escreve turmaId fora do VinculoTurmaService', () => {
    const lista = [...arquivos(raizSrc), ...arquivos(join(raizBackend, 'prisma'))].filter(
      (a) => !a.endsWith(permitido),
    );
    expect(lista.flatMap(infratores)).toEqual([]);
  });

  it('a própria guarda detecta uma escrita indevida (sanidade)', () => {
    const amostra = 'await tx.catequizando.update({ where: { id }, data: { turmaId: 3n } });';
    const args = argumentos(amostra, amostra.indexOf('(', amostra.indexOf('update')));
    expect(/\bturmaId\b/.test(blocoData(args))).toBe(true);
    const leitura = "await tx.catequizando.updateMany({ where: { id, turmaId: null }, data: { nome: 'x' } });";
    const a2 = argumentos(leitura, leitura.indexOf('(', leitura.indexOf('updateMany')));
    expect(/\bturmaId\b/.test(blocoData(a2))).toBe(false);
  });
});
