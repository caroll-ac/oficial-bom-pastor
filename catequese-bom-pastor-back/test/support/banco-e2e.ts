// Trava de segurança compartilhada pelos testes e2e: eles gravam no banco e só podem rodar no banco DESCARTÁVEL de e2e,
// nunca no de homologação manual (catequese_homolog_test) nem no principal. Não há fallback para DATABASE_URL.
export const E2E_HOSTS = ['localhost', '127.0.0.1'];
export const E2E_PORT = '55433';
export const E2E_DATABASE = 'catequese_e2e_temp';

// Parâmetros de conexão que poderiam redirecionar a URL para outro servidor ou banco.
const PARAMETROS_PROIBIDOS = ['host', 'hostaddr', 'port', 'dbname', 'service'];

export function assertBancoE2E(url: string | undefined): asserts url is string {
  const mensagem = `TEST_DATABASE_URL deve apontar exatamente para localhost:${E2E_PORT}/${E2E_DATABASE}. Teste e2e abortado sem tocar no banco.`;
  if (!url) throw new Error(mensagem);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(mensagem);
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  const redirecionado = PARAMETROS_PROIBIDOS.some((p) => parsed.searchParams.has(p));
  if (!E2E_HOSTS.includes(parsed.hostname) || parsed.port !== E2E_PORT || database !== E2E_DATABASE || redirecionado) {
    throw new Error(mensagem);
  }
}

/** Confirma, já conectado, que o banco em uso é o de e2e (defesa contra URL redirecionada por variável de ambiente). */
export async function assertConectadoAoBancoE2E(prisma: { $queryRaw: <T>(query: TemplateStringsArray) => Promise<T> }) {
  const [{ current_database: atual }] = await prisma.$queryRaw<{ current_database: string }[]>`
    SELECT current_database()
  `;
  if (atual !== E2E_DATABASE) {
    throw new Error(`Conectado a "${atual}", não ao banco de e2e "${E2E_DATABASE}". Teste e2e abortado.`);
  }
}
