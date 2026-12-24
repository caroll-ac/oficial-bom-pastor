# Catequese Bom Pastor - Backend API

Backend em NestJS para a plataforma de gestão catequética. Visão geral do projeto em `../README.md`; arquitetura e regras em `../docs/ARQUITETURA.md`; operação (migrations, seeds, testes) em `../docs/OPERACAO.md`.

## 📋 Requisitos

- Node.js 18+ (LTS)
- PostgreSQL 14+
- npm ou yarn

## 🚀 Instalação

### 1. Instalar dependências

```bash
npm install
```

### 2. Configurar variáveis de ambiente

Copie o arquivo `.env.example` para `.env` e configure as variáveis:

```bash
cp .env.example .env
```

Edite o arquivo `.env` com suas configurações:

```env
DATABASE_URL=postgresql://user:password@localhost:5432/catequese_db
JWT_SECRET=seu_secret_aqui
JWT_REFRESH_SECRET=seu_refresh_secret_aqui
# ... outras variáveis
```

### 3. Configurar banco de dados

#### Opção A: Usar Docker (Recomendado para desenvolvimento)

```bash
docker-compose up -d
```

#### Opção B: PostgreSQL local

Crie um banco de dados PostgreSQL e configure a `DATABASE_URL` no `.env`.

### 4. Executar migrations

```bash
npx prisma migrate dev
```

### 5. (Opcional) Seed de dados iniciais

Este seed é **exclusivo para um banco de desenvolvimento isolado**. Confirme a
`DATABASE_URL` antes de executá-lo; as variáveis abaixo não verificam o destino do banco.
Ele cria os cinco perfis, quatro etapas e três matrículas fictícias com metadados de
documentos e decisões. Os arquivos de documentos não são enviados.

As contas de teste são `admin@catequese.com`, `secretaria@catequese.com` e
`coordenador@catequese.com`. Defina suas senhas no ambiente, sem salvá-las no
repositório. Para execução no PowerShell:

```powershell
$env:NODE_ENV = 'development'
$env:SEED_DESENVOLVIMENTO = 'true'
$env:SEED_ADMIN_SENHA = Read-Host 'Senha do administrador de teste'
$env:SEED_SECRETARIA_SENHA = Read-Host 'Senha da secretaria de teste'
$env:SEED_COORDENADOR_SENHA = Read-Host 'Senha do coordenador de teste'
npx prisma db seed
```

As senhas devem ser não vazias e ter no máximo 72 bytes UTF-8. Se uma conta já
existir, o seed não altera a senha ou os perfis e falha caso ela não corresponda ao
perfil e à senha informados. Etapas existentes com os nomes previstos são ativadas e
têm a ordem atualizada. As matrículas são identificadas por um marcador em
`observacao` e preservadas nas próximas execuções, inclusive após decisões; não apague
o marcador. Execute sem concorrência: o schema não possui unicidade para nomes de
etapas nem para esse marcador. A transação reverte as alterações se houver erro.

### 6. Iniciar o servidor

#### Desenvolvimento

```bash
npm run start:dev
```

#### Produção

```bash
npm run build
npm run start:prod
```

## 📚 Documentação da API

Após iniciar o servidor, acesse:

- **API**: http://localhost:3000/api
- **Swagger Docs**: http://localhost:3000/api/docs
- **Health Check**: http://localhost:3000/api/health

## 🔐 Autenticação

A API usa `Usuario`, `UsuarioPerfil` e `Perfil` para autenticação e autorização. Não há endpoint público de registro no Auth: a aprovação de matrícula cria a conta do responsável quando necessário.

### Matrícula e rematrícula

- A matrícula é pública em `/matricula`. Após aprovação pela coordenação, o responsável e o catequizando são vinculados à matrícula. O perfil `RESPONSAVEL` deve existir no banco.
- Para uma conta já existente, o CPF informado deve corresponder ao cadastro do responsável. Em caso de divergência, a coordenação deve conferir os dados antes de aprovar. O e-mail de aprovação orienta o acesso com a conta existente; novos responsáveis recebem convite para criar senha.
- O resultado da aprovação inclui `emailEnviado`. Caso seja `false`, a decisão continua registrada e a coordenação pode reenviar pelo painel ou por `POST /api/matriculas/:id/notificacao-aprovacao`. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` e `FRONTEND_URL`.
- A rematrícula é feita após login, em `/pais/renovacao`, para um catequizando já vinculado ao responsável. Ela exige comprovante Pix e documentos faltantes, e é analisada pela coordenação. A regra atual de documentos faltantes considera rematrículas anteriores, não os arquivos da matrícula inicial.
- Pareceres de documentos e o histórico textual antigo da rematrícula permanecem internos até revisão. Na rematrícula, novas decisões e observações marcadas como orientação ao responsável são registradas separadamente e exibidas a ele. Para habilitar essa funcionalidade, é necessário aplicar a migration `20261130000000_renovacao_mensagem`.
- O responsável pode consultar os arquivos enviados em `GET /api/renovacoes/:id/meus-documentos`: somente solicitações vinculadas à sua conta são aceitas e os links assinados expiram em 15 minutos.
- O administrador define ou limpa a data de abertura em `/admin/renovacoes`; a secretaria consulta em `/secretaria/renovacoes`. Sem data, o envio fica fechado. A partir da meia-noite da data configurada no horário de Brasília, o envio é liberado para todas as rematrículas até a data ser alterada ou removida. As solicitações anteriores continuam visíveis.
- `GET /api/renovacoes/periodo` consulta a configuração; `PUT /api/renovacoes/periodo` com `{ "dataLiberacao": "AAAA-MM-DD" }` e `DELETE /api/renovacoes/periodo` são restritos ao administrador. O bloqueio é aplicado no servidor, inclusive se a configuração mudar durante o envio.
- `GET /api/renovacoes` permite consulta à Secretaria, ao Coordenador e ao Administrador. Operações em solicitações `PENDING` estão disponíveis a esses mesmos perfis: `POST /api/renovacoes/:id/documentos` adiciona um documento, `PUT /api/renovacoes/:id/documentos/:tipo` substitui um documento ou comprovante Pix e `POST /api/renovacoes/:id/observacoes` registra uma observação. Cada operação preserva o status e acrescenta um registro com data e usuário em `observacoes`.
- `PATCH /api/renovacoes/:id` permanece restrito ao Coordenador e ao Administrador para aprovar ou rejeitar. A Secretaria não decide o status; operações documentais são bloqueadas para `APPROVED` e `REJECTED`.
- Os arquivos de rematrícula exigem storage S3 configurado com bucket privado (`S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` e, quando aplicável, `S3_ENDPOINT`/`S3_PUBLIC_ENDPOINT`). Secretaria, Coordenador e Administrador recebem links assinados temporários na listagem.
- Aplique as migrações com `npm run prisma:deploy` e regenere o cliente Prisma antes de executar a versão atualizada.

### Área do responsável

- `GET /api/cronograma/eventos/publicos` é público e retorna até seis próximos eventos gerais (sem turma), incluindo título, descrição e data. Como não há indicador de publicação no schema, todos os eventos gerais futuros são considerados públicos.
- `GET /api/cronograma/eventos` retorna eventos gerais e eventos das turmas dos catequizandos vinculados ao responsável.
- `GET /api/comunicacao/recipients`, `GET /api/comunicacao/messages?page=1`, `GET /api/comunicacao/unread-count`, `POST /api/comunicacao/send` e `PATCH /api/comunicacao/messages/:id/read` atendem responsáveis, catequistas e administradores. O envio aceita `{ "destinatarioId": "1", "texto": "..." }`.
- Responsáveis podem contatar administradores e catequistas das turmas de seus filhos. Catequistas podem contatar administradores e responsáveis das suas turmas; administradores podem contatar responsáveis e catequistas. Mensagens são visíveis apenas aos participantes e só o destinatário pode marcá-las como lidas.
- As consultas dependem das tabelas e relações existentes no schema atual. Em bancos com histórico de migrations divergente, diagnostique e alinhe o histórico antes de aplicar qualquer migration; não use reset em dados que precisem ser preservados.

### Área do catequista

- `/api/area-catequista/turmas`, `/eventos`, `/encontros` e `/materiais` exigem perfil `CATEQUISTA`. Consultas de turmas, catequizandos e encontros são restritas aos vínculos atuais. Eventos gerais também são visíveis, mas somente eventos da própria turma podem ser criados ou editados.
- `POST /api/area-catequista/encontros` exige turma vinculada e conteúdo liberado individualmente; `PUT /api/area-catequista/encontros/:id/frequencia` grava `PRESENTE` ou `AUSENTE` para catequizandos atualmente na turma. Alterações são transacionais. Os registros antigos salvos apenas no navegador não são importados.
- `GET /api/area-catequista/materiais/:id/arquivo` valida a liberação individual antes de gerar link temporário para a chave S3 privada. O administrador cadastra conteúdos e liberações em `/admin/conteudos`; também pode enviar arquivos PDF, JPG, PNG ou WEBP de até 5 MB. O campo `MaterialApoio.arquivo` é tratado como chave no bucket privado.
- `GET/POST /api/administracao/conteudos`, `GET /api/administracao/conteudos/catequistas`, `POST /api/administracao/conteudos/:id/liberacoes` e `POST /api/administracao/conteudos/:id/materiais` são restritos a Administrador e Coordenador. O envio de material usa multipart com `titulo`, `categoria` opcional e `arquivo`.
- Em `/admin/vinculos-turmas`, o administrador cadastra turmas, vincula catequistas existentes e aloca catequizandos sem turma. Atribuição, remanejamento e desvinculação de catequizandos são feitos pela coordenação (ver "Coordenação" abaixo). O schema ainda não mantém histórico de vínculos por data; o modelo aprovado está descrito em `../docs/ARQUITETURA.md`. Os módulos antigos de administração de turmas continuam desativados; é necessário que usuários e cadastros de catequistas já existam.
- A administração de turmas usa `GET/POST /api/administracao/turmas`, `GET /api/administracao/turmas/etapas`, `GET /api/administracao/turmas/catequizandos-disponiveis`, `POST /api/administracao/turmas/:id/catequistas` e `POST /api/administracao/turmas/:id/catequizandos`, exclusivos de administradores. Não há reconstrução de histórico, exclusão ou revogação de conteúdo nesta V1.

### Central administrativa

- `/admin` mostra totais e status a partir dos endpoints reais; falhas em cada consulta são exibidas separadamente. Matrículas, rematrículas, conteúdos e vínculos de turmas reutilizam as telas existentes.
- `GET/POST /api/administracao/usuarios`, `PATCH /api/administracao/usuarios/:id/acesso` e `POST /api/administracao/usuarios/:id/convite` são exclusivos de administradores. O cadastro de equipe aceita nome, e-mail, telefone e perfis `ADMINISTRADOR`, `COORDENADOR`, `SECRETARIA` ou `CATEQUISTA`; o responsável continua sendo criado pela matrícula. Ao atribuir `CATEQUISTA`, o cadastro associado é criado quando necessário.
- O convite usa o fluxo de primeiro acesso existente. Se o SMTP falhar, a conta permanece e a interface informa a falha; o convite pode ser reenviado. Alterar acessos preserva o perfil de responsável. A conta deve manter ao menos um perfil; o administrador não pode se desativar nem remover seu próprio perfil administrativo, e deve permanecer ao menos um administrador ativo.
- Cada requisição autenticada consulta o estado e os perfis atuais no banco antes de autorizar o acesso. A interface pode precisar de novo login para refletir perfis recém-concedidos. Tokens são stateless: desativar e depois reativar uma conta não revoga definitivamente tokens anteriores ainda válidos.
- As telas demonstrativas administrativas foram retiradas da navegação e suas URLs redirecionam à central ou a alternativas disponíveis. Relatórios financeiros e histórico de vínculos não foram reconstruídos a partir de dados simulados.

### Coordenação

Rotas disponíveis ao Coordenador e ao Administrador, salvo indicação em contrário. A matriz completa de permissões está em `../docs/ARQUITETURA.md`.

- `GET /api/catequizandos` aceita `turmaId`, `semTurma`, `busca`, `etapaId`, `situacao`, `limit` e `offset`; `GET /api/catequizandos/:id` retorna o cadastro com turma, etapa e situação da matrícula.
- `PUT /api/catequizandos/:id/turma` atribui ou remaneja (`{ "turmaId": "..." }`; a turma deve ser ativa e da mesma etapa). `turmaId` nulo retorna 400.
- `POST /api/catequizandos/:id/desvincular-turma` com `{ "justificativa": "..." }` (5 a 500 caracteres) remove somente o vínculo com a turma, em transação, e registra turma anterior, justificativa, usuário e data em `MatriculaDecisao` (`DESVINCULO_TURMA`). Retorna 409 se o catequizando já estiver sem turma e 400 se não tiver matrícula.
- `PATCH /api/matriculas/:id/etapa` corrige a etapa pela matrícula e, quando houver turma, troca a turma na mesma transação.
- `GET/POST/PUT /api/administracao/eventos` gerenciam eventos: o Coordenador só cria e edita eventos de turma; eventos gerais (sem turma) são exclusivos do Administrador. Não há exclusão.
- `GET /api/frequencia/acompanhamento` alimenta os alertas do dashboard (chamadas pendentes e parciais, catequizandos abaixo do limite).
- `GET /api/configuracoes/frequencia` consulta o limite de presença (padrão 75%) e o mínimo de registros (padrão 3); `PUT` é exclusivo do Administrador.
- Exclusões de turma e de catequizando, gestão de usuários e de catequistas, e o período de rematrícula são exclusivos do Administrador.

### Login

```bash
POST /api/auth/login
{
  "email": "usuario@example.com",
  "senha": "senha123"
}
```

Retorna:
```json
{
  "user": {
    "id": "1",
    "email": "usuario@example.com",
    "nome": "Nome do Usuário",
    "perfis": ["RESPONSAVEL"],
    "role": "RESPONSAVEL",
    "primeiroAcesso": false
  },
  "accessToken": "...",
  "refreshToken": "..."
}
```

O `id` é serializado como string para preservar a precisão de `BigInt`. O campo `role` é fornecido apenas para usuários com um único perfil, por compatibilidade; o JWT contém `sub`, `email`, `perfis` e `tokenUse`, além dos campos padrão de emissão e expiração. Tokens emitidos pelo contrato antigo exigem novo login.

### Senhas e renovação

- `POST /api/auth/refresh`: recebe `{ "refreshToken": "..." }` e consulta os perfis atuais antes de emitir novos tokens.
- `POST /api/auth/forgot-password`: recebe `{ "email": "..." }` e responde com mensagem genérica.
- `GET /api/auth/password-setup?token=...` e `POST /api/auth/password-setup`: validam e consomem tokens de primeiro acesso ou recuperação. O POST recebe `token`, `senha` e `confirmacao`.
- `POST /api/auth/reset-password`: recebe `token` e `novaSenha` e aceita somente tokens de recuperação.

Os tokens de senha são armazenados como hash, expiram em 24 horas e são de uso único. Se o envio do e-mail falhar, o token e sua expiração são preservados; o reenvio gera um novo token e, após o envio bem-sucedido, invalida os anteriores da mesma finalidade. Como apenas o hash é armazenado, o link não pode ser recuperado do token anterior. O refresh é stateless e não possui revogação individual persistente. O endpoint de edição de perfil rejeita operações de foto enquanto o schema não tiver suporte para elas.

### Usar token nas requisições

Adicione o header:
```
Authorization: Bearer {accessToken}
```

## 👥 Tipos de Usuário

- `ADMINISTRADOR`, `COORDENADOR`, `SECRETARIA`, `CATEQUISTA` e `RESPONSAVEL`.
- Os módulos legados ainda precisam ser adaptados para os novos IDs e múltiplos perfis; a presença de um perfil não significa que todas as telas antigas estejam prontas.

## 📦 Módulos Principais

### Auth
- Login e refresh token
- Primeiro acesso e recuperação de senha
- Perfil do usuário

### Matrículas — MVP

As rotas públicas usam o prefixo `/api`:

- `GET /api/etapas`: lista as etapas ativas. O `id` é uma string decimal.
- `POST /api/matriculas`: recebe `multipart/form-data` e cria uma matrícula com status `PENDENTE`.

Exemplo dos campos de texto (no multipart, `documentos` é uma string JSON):

```json
{
  "responsavelNome": "Maria Silva",
  "responsavelCpf": "123.456.789-00",
  "responsavelParentesco": "Mãe",
  "responsavelDataNascimento": "1980-05-10",
  "responsavelTelefone": "11999999999",
  "responsavelWhatsapp": "11999999999",
  "responsavelEmail": "maria@example.com",
  "catequizandoNome": "Ana Silva",
  "catequizandoDataNascimento": "2015-03-20",
  "catequizandoEndereco": "Rua Exemplo, 10",
  "catequizandoTelefoneEmergencia": "11988888888",
  "etapaId": "1",
  "observacao": "Opcional",
  "documentos": [
    { "nomeArquivo": "certidao.pdf", "tipoDocumento": "CERTIDAO_NASCIMENTO" },
    { "nomeArquivo": "endereco.pdf", "tipoDocumento": "COMPROVANTE_ENDERECO" },
    { "nomeArquivo": "batismo.pdf", "tipoDocumento": "CERTIFICADO_BATISMO" }
  ]
}
```

Escolha `etapaId` a partir da lista de etapas ativas; IDs devem ser enviados como strings para preservar a precisão. As datas usam o formato `AAAA-MM-DD`. Todos os campos acima são obrigatórios, exceto `observacao`. CPF é obrigatório e limitado a 14 caracteres, sem validação de dígitos verificadores neste MVP.

Para cada item em `documentos`, envie um arquivo multipart cujo nome de campo seja o respectivo `tipoDocumento`; cada tipo pode aparecer uma vez. O backend aceita de dois a três documentos distintos; a interface exige certidão de nascimento e comprovante de residência e permite batismo opcional. Apenas PDF, JPG, PNG e WEBP de até 5 MB por arquivo são aceitos. JSON contendo somente metadados não é aceito.

A resposta contém `id` como string, `status` e `dataSolicitacao`. Arquivos são enviados ao S3 e suas referências gravadas com a matrícula; documentos começam com status `PENDENTE` e parecer `null`. O endpoint não cria usuário, responsável ou catequizando, nem aprova a matrícula.

### Documentos da matrícula

- `POST /api/matriculas/:id/documentos`: multipart com arquivo `arquivo`, `nomeArquivo`, `tipoDocumento` e `observacao` opcional.
- `PUT /api/matriculas/:id/documentos/:documentoId/substituicao`: multipart com arquivo `arquivo`, `nomeArquivo` e `observacao` opcional; reinicia o status do documento para `PENDENTE` e limpa seu parecer.
- `PATCH /api/matriculas/:id/documentos/:documentoId`: altera `status` (`PENDENTE`, `APROVADO` ou `REJEITADO`) e/ou `parecer` (texto vazio o remove), com `observacao` opcional.
- `GET /api/matriculas/:id/documentos` e `GET /api/matriculas/:id/documentos/:documentoId`: equipe ou responsável autenticado vinculado a uma matrícula aprovada.
- `GET /api/matriculas/:id/documentos/:documentoId/arquivo`: verifica o mesmo acesso e retorna `{ "url": "..." }`, com link assinado de 15 minutos. Não retorna a chave do objeto.
- `GET /api/matriculas/minhas`: lista as matrículas aprovadas vinculadas ao responsável autenticado.

As operações de escrita exigem JWT de `SECRETARIA`, `COORDENADOR` ou `ADMINISTRADOR` e matrícula em `PENDENTE` ou `AGUARDANDO_COORDENADOR`. Cada operação grava uma entrada no histórico da Secretaria, retornado em `analisesSecretaria` por `GET /api/matriculas/:id`, sem alterar o status da matrícula. Não existe consulta pública de documentos. Registros antigos continuam visíveis com `arquivoDisponivel: false`; o acesso ao arquivo retorna 404 até que seja substituído por upload real. O bucket deve ser privado e a migration `20261130010000_documento_arquivo` deve ser aplicada antes de iniciar esta versão, após resolver divergências no histórico de migrations.

`POST /api/matriculas/:id/parecer-secretaria` aceita os mesmos perfis e também aceita `resultado: "OBSERVACAO"` e um `parecer` para registrar observações gerais sem classificar a documentação. A decisão final permanece restrita a `COORDENADOR` e `ADMINISTRADOR`.

### Turmas
- CRUD de turmas
- Listar catequizandos

### Catequizandos
- CRUD de catequizandos
- Relacionamento com turmas e responsáveis

### Inscrições
- Submeter inscrições
- Workflow de aprovação (SUBMITTED → APPROVED/REJECTED)
- Upload de documentos

### Pagamentos
- Registrar pagamentos
- Múltiplos métodos (PIX, Cartão, Dinheiro, Transferência)
- Relatórios financeiros

### Materiais e Documentos
- Upload de arquivos
- Controle de visibilidade
- Presigned URLs S3

### Cronograma e Calendário
- Eventos de turma e gerais
- Filtros por data

### Galeria
- Álbuns de fotos
- Upload de imagens

### Músicas
- Cadastro de músicas
- Links externos (YouTube, etc)

### Loja
- Itens à venda
- Ordens de compra
- Controle de estoque

### Dashboard
- Dashboards específicos por tipo de usuário
- Estatísticas e métricas

## 🧪 Testes

```bash
# Testes unitários
npm test

# Testes E2E
npm run test:e2e

# Coverage
npm run test:cov
```

## 📝 Scripts Úteis

```bash
# Gerar cliente Prisma
npm run prisma:generate

# Criar nova migration
npm run prisma:migrate

# Aplicar migrations em produção
npm run prisma:deploy

# Prisma Studio (GUI)
npm run prisma:studio

# Seed de desenvolvimento (banco isolado) e de homologação (ver ../docs/OPERACAO.md)
npm run prisma:seed
npm run prisma:seed:homologacao

# Build
npm run build

# Lint
npm run lint

# Format
npm run format
```

## 🐳 Docker

### Build da imagem

```bash
docker build -t catequese-backend .
```

### Run com docker-compose

```bash
docker-compose up -d
```

## 🔧 Variáveis de Ambiente

### Obrigatórias

- `DATABASE_URL`: String de conexão PostgreSQL
- `JWT_SECRET`: Secret para access tokens
- `JWT_REFRESH_SECRET`: Secret para refresh tokens

### Opcionais

- `PORT`: Porta do servidor (padrão: 3000)
- `NODE_ENV`: Ambiente (development|production)
- `JWT_EXPIRATION`: Expiração do access token (padrão: 15m)
- `JWT_REFRESH_EXPIRATION`: Expiração do refresh token (padrão: 7d)
- `FRONTEND_URL`: URL do frontend para CORS

### Convites e criação de senha

As aprovações de pré-matrícula e inscrição de catequista enviam um link para criação de senha. Configure no `.env` do backend um servidor SMTP válido (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` e `SMTP_FROM`). Sem SMTP, a aprovação fica registrada, a tela administrativa informa que o e-mail não foi enviado e permite reenviar o convite após corrigir a configuração.

Os links expiram em 24 horas e só podem ser usados uma vez. A senha deve ter ao menos 12 caracteres, com letras maiúsculas e minúsculas, número e símbolo.
- `S3_*`: Configurações de upload S3/R2
- `STRIPE_API_KEY`: API key do Stripe (pagamentos)

## 📖 Estrutura de Pastas

```
src/
├── common/
│   ├── decorators/
│   ├── filters/
│   ├── guards/
│   └── prisma/
├── modules/
│   ├── auth/
│   ├── turmas/
│   ├── catequizandos/
│   ├── responsaveis/
│   ├── inscricoes/
│   ├── pagamentos/
│   ├── materiais/
│   ├── documentos/
│   ├── cronograma/
│   ├── calendario/
│   ├── galeria/
│   ├── musicas/
│   ├── loja/
│   ├── uploads/
│   ├── dashboard/
│   └── health/
├── app.module.ts
└── main.ts
```

## 🛡️ Segurança

- ✅ Senhas com bcrypt (10 rounds)
- ✅ JWT com expiração
- ✅ CORS configurado
- ✅ Helmet para headers de segurança
- ✅ Rate limiting
- ✅ Validação de inputs (class-validator)
- ✅ HTTPS em produção
- ✅ Variáveis sensíveis via .env

## 📊 Health Checks

```bash
# Basic health
GET /api/health

# Database health
GET /api/health/db
```

## 🚀 Deploy

### Railway

1. Configure as variáveis de ambiente
2. Conecte o repositório
3. Railway detectará automaticamente o Dockerfile

### Render

1. Crie um novo Web Service
2. Configure as variáveis de ambiente
3. Configure o build command: `npm install && npx prisma generate && npm run build`
4. Configure o start command: `npm run prisma:deploy && npm run start:prod`

### Heroku

```bash
heroku create catequese-backend
heroku addons:create heroku-postgresql:hobby-dev
git push heroku main
heroku run npm run prisma:deploy
```

## 📄 Licença

MIT

## 👨‍💻 Autor

Catequese Bom Pastor

## 🆘 Suporte

Para dúvidas ou problemas, abra uma issue no GitHub.
