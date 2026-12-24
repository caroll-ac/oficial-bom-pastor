# Operação

Guia para preparar o ambiente, evoluir o banco, popular dados de teste e validar uma versão.

## 1. Ambiente

- Node.js 18+ (LTS), PostgreSQL 14+ e Git.
- Desenvolvimento com Docker: `docker-compose up -d` em `catequese-bom-pastor-back` sobe PostgreSQL, MinIO (armazenamento compatível com S3) e pgAdmin. Também é possível usar um PostgreSQL local.
- URLs padrão: API `http://localhost:3000` (Swagger em `/api/docs`, saúde em `/api/health`) e frontend `http://localhost:5173`.

### Variáveis de ambiente (backend)

Copie `.env.example` para `.env`. O `.env` nunca é versionado e contém segredos reais (banco, JWT, SMTP, S3): não o compartilhe nem o cole em chamados ou conversas.

| Grupo | Variáveis |
| --- | --- |
| Servidor | `NODE_ENV`, `PORT`, `FRONTEND_URLS` (origens permitidas no CORS), `FRONTEND_URL` |
| Banco | `DATABASE_URL` |
| Autenticação | `JWT_SECRET`, `JWT_EXPIRATION` (padrão 15m), `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRATION` (padrão 7d) |
| Armazenamento | `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT` |
| E-mail | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` |
| Integrações legadas | `STRIPE_API_KEY`, `MERCADO_PAGO_KEY` |

Frontend: `VITE_API_URL` (opcional).

Sem SMTP válido, aprovações de matrícula e convites continuam registrados, mas o e-mail não é enviado; a interface informa a falha e o envio pode ser repetido.

## 2. Migrations

- Em desenvolvimento: `npm run prisma:migrate` (cria e aplica). Em homologação e produção: **somente** `npm run prisma:deploy`, que aplica as migrations já versionadas.
- Revise o SQL de toda migration antes de aplicá-la. Nunca use `migrate reset` ou `db push` em banco com dados que precisem ser preservados.
- Após atualizar o código, rode `npm run prisma:generate`.
- Se o histórico de migrations do banco divergir do repositório, diagnostique e alinhe antes de aplicar qualquer coisa.
- Migrations recentes: `20261223140000_frequencia_configuracao` (cria a tabela de configurações de frequência; aditiva, sem alterar dados existentes). Reversão: `DROP TABLE frequencia_configuracao;`. Aplicada em homologação; aplique em produção com `prisma:deploy` antes de publicar a versão que a utiliza.

## 3. Seeds

Os seeds têm proteções próprias e **nunca devem ser executados contra o banco principal**.

| Comando | Uso | Proteções |
| --- | --- | --- |
| `npm run prisma:seed` | Perfis, etapas e matrículas fictícias para desenvolvimento isolado | Exige `NODE_ENV=development`, `SEED_DESENVOLVIMENTO=true` e senhas de teste em `SEED_ADMIN_SENHA`, `SEED_SECRETARIA_SENHA`, `SEED_COORDENADOR_SENHA` (não salve senhas no repositório). Não altera contas já existentes. |
| `npm run prisma:seed:homologacao` | Cenário completo de homologação (usuários de todos os perfis, turmas, catequizandos, encontros e conteúdos) | Exige `NODE_ENV=development` e `DATABASE_URL` contendo `homolog`. Todos os registros recebem o marcador `SEED_HOMOLOGACAO`. |

Confirme a `DATABASE_URL` antes de rodar qualquer seed.

## 4. Testes e qualidade

Backend (`catequese-bom-pastor-back`):

```bash
npm test                 # unitários e de permissão (Jest)
npm run test:e2e         # integração com banco; use um banco de testes isolado
npm run test:cov         # cobertura
npm run lint
npm run build
```

Frontend (`catequese-bom-pastor-front`): `npm run lint` e `npm run build` (inclui o type-check).

Antes de integrar uma mudança:

1. Testes unitários do módulo alterado passando, mais os de permissão quando houver `@Roles` ou escopo envolvido.
2. `tsc` e ESLint sem erros nos arquivos tocados.
3. Para mudanças de banco, migration revisada e validada em homologação.
4. Validação manual por perfil (Coordenador, Administrador, Secretaria, Catequista e Responsável) nos fluxos afetados.

Os e2e atuais (`test/integracao-perfis.e2e-spec.ts` e `test/inscricao-renovacao.e2e-spec.ts`) gravam dados reais: execute-os somente em banco descartável.

## 5. Implantação

- Imagem do backend: `docker build -t catequese-backend .` no diretório do backend; execução em produção com `npm run build` e `npm run start:prod`.
- Ordem recomendada de uma versão: backup do banco, `prisma:deploy`, publicação do backend, publicação do frontend, verificação de `GET /api/health` e navegação por perfil.
- Configure `FRONTEND_URLS` com as origens reais do frontend (CORS) e use bucket S3 privado.

## 6. Solução de problemas

| Sintoma | Verificação |
| --- | --- |
| Porta 3000 ocupada | Encerre o processo anterior ou altere `PORT`. |
| Erro de conexão com o banco | Confira `DATABASE_URL`, se o PostgreSQL está ativo (`docker ps`) e a porta 5432. |
| Tipos do Prisma desatualizados | `npm run prisma:generate`. |
| 401 logo após login | Usuário inativo ou ainda em primeiro acesso: a conta precisa concluir a criação de senha. |
| 403 em operação esperada | O perfil atual do usuário no banco não é aceito pela rota; peça novo login após mudar perfis. |
| Link de documento não abre | Links assinados expiram em 15 minutos; gere outro pela interface. |
