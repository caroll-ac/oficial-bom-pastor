# Histórico de mudanças

Registro por entrega, do mais recente para o mais antigo.

## Dezembro de 2026 (não lançado)

### Adicionado

- **Coordenação:** gerenciamento de catequizandos (lista paginada e filtrada, e página Gerenciar com informações, matrícula, turma e documentos), cronograma e eventos de turma, alertas de frequência no dashboard, correção de registros pela tela Frequência por turma, correção de etapa pela matrícula e comunicação bidirecional com Responsáveis e Catequistas.
- **Desvinculação de catequizando da turma** (`POST /api/catequizandos/:id/desvincular-turma`): Administrador e Coordenador, justificativa obrigatória, operação transacional e registro em `MatriculaDecisao`. Preserva matrícula, etapa, responsável, documentos, encontros e frequências.
- **Configurações de frequência** persistidas no banco (limite de presença de 75% e mínimo de 3 registros), com `GET /api/configuracoes/frequencia` (Administrador e Coordenador) e `PUT` (somente Administrador). Migration `20261223140000_frequencia_configuracao`.
- Helper `papelParaOperacao` para escolher o papel conforme o escopo de cada operação.

### Alterado

- `PUT /api/catequizandos/:id/turma` rejeita `turmaId` nulo (400); para deixar o catequizando sem turma, use a desvinculação com justificativa.
- Eventos gerais (sem turma) são criados e editados somente pelo Administrador; o Coordenador gerencia eventos de turma.
- Escopo com múltiplos perfis: leitura de turmas e de catequizandos, e cadastro de catequizandos, passam a considerar todos os perfis reais do usuário em vez de apenas o de maior precedência.

### Segurança

- Controllers com `@UseGuards(JwtAuthGuard)` não sobrescrevem mais os perfis relidos do banco pelos perfis do token.

### Documentação

- Documentação consolidada em `README.md`, `docs/` e nos READMEs de cada aplicação; relatórios de sprint e análises temporárias foram removidos.

## Sprint 3: Encontros catequéticos (dezembro de 2026)

- Endpoints `/api/encontros` (listar, consultar, criar, atualizar e cancelar) com controle de acesso por perfil: Catequista vê as suas turmas, Responsável vê as turmas dos filhos, Coordenador e Administrador veem todas e gerenciam.
- Frontend: componentes reutilizáveis, hook de dados e páginas por perfil.
- 27 testes unitários (serviço e controller).

## Sprint 2: Frequência (dezembro de 2026)

- Endpoints `/api/frequencia` para registro de chamada, consulta por turma, por catequizando e estatísticas.
- Frontend: componentes de chamada e análise, hook `useFrequencia` e páginas para Catequista, Coordenador e Responsável.
- Mais de 20 testes unitários. Sem migrations.

## Sprint 1: Turmas (dezembro de 2026)

- Correção de falhas críticas do módulo de turmas, sem alterar schema ou dados: permissões por perfil em listagem e detalhe, passagem de usuário e perfil nos controllers, renomeação do campo `sala` para `local`, `etapaId` obrigatório com validação, e remoção de campo inexistente no schema.
