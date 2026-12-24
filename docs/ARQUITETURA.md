# Arquitetura e regras de negócio

Documento de referência para quem mantém ou evolui o sistema. Descreve o estado atual do código e, na seção final, decisões de projeto aprovadas e ainda não implementadas.

## 1. Visão geral

- **API** (`catequese-bom-pastor-back`): NestJS modular. Cada módulo em `src/modules/<nome>` tem controller, service, DTOs e testes. Componentes transversais (guards, decorators, Prisma) ficam em `src/common`.
- **Banco**: PostgreSQL acessado só pelo Prisma. Identificadores são `BigInt` e trafegam como string na API.
- **Frontend** (`catequese-bom-pastor-front`): SPA React. A interface esconde ações indisponíveis, mas toda autorização é validada no backend.
- **Armazenamento de arquivos**: bucket privado compatível com S3; o acesso é feito por links assinados de curta duração.

Módulos principais da API: `auth`, `users`, `pre-matriculas`, `matricula`, `renovacoes`, `documento`, `alunos` (catequizandos), `turmas`, `catequistas`, `conteudos`, `encontros`, `frequencia`, `cronograma`, `comunicacao`, `notificacoes`, `area-catequista`, `area-responsavel`, `responsaveis`, `dashboard`. Alguns módulos legados ainda não foram totalmente adaptados aos identificadores `BigInt` e aos múltiplos perfis; a presença de um perfil não significa que toda tela antiga esteja pronta.

## 2. Autenticação e autorização

- Login emite *access token* (15 min) e *refresh token* (7 dias). O refresh consulta os perfis atuais antes de emitir novos tokens.
- Cadeia de guards globais, nesta ordem:
  1. `JwtAuthGuard`: valida a assinatura e a validade do token.
  2. `CurrentUserGuard`: relê o usuário no banco (ativo, primeiro acesso concluído) e **substitui os perfis do token pelos perfis atuais do banco**. Revogar um perfil vale imediatamente.
  3. `RolesGuard`: aplica `@Roles(...)`.
- **Papel efetivo.** Um usuário pode ter vários perfis. Em rotas com `@Roles`, o papel da requisição é um perfil que o usuário realmente possui **e** que a rota aceita (precedência: Administrador, Coordenador, Secretaria, Catequista, Responsável). Nunca é um perfil que ele não tenha. `@GetUser('role')` devolve esse papel; `@GetUser('perfis')` devolve todos os perfis reais.
- **Escopo por operação.** Quando o resultado depende do escopo (por exemplo, listar turmas ou catequizandos), a operação escolhe o papel pelo helper `papelParaOperacao(perfis, ordem, padrao)`, com a ordem própria da operação, em vez de usar o perfil mais privilegiado. Exemplos: um Catequista que também é Responsável enxerga a soma dos catequizandos das suas turmas e dos próprios filhos; um usuário com perfil de Secretaria e de Catequista lista as turmas em que é catequista.
- **Limitação conhecida.** Comunicação, notificações e cronograma ainda trabalham com um único papel por requisição; para usuários que acumulam Catequista e Responsável, essas telas mostram a visão do perfil de maior precedência.
- Controllers não devem repetir `@UseGuards(JwtAuthGuard)` esperando outro comportamento: a requisição já verificada pelo `CurrentUserGuard` não é reautenticada, de modo que os perfis do banco prevalecem.

## 3. Permissões por área (Coordenador e Administrador)

O Coordenador administra a operação catequética. O Administrador acumula também a gestão de acesso e de configurações sensíveis.

| Área | Coordenador | Administrador |
| --- | --- | --- |
| Usuários, perfis, credenciais, convites | Bloqueado | Gerencia |
| Cadastro, edição, exclusão e inscrições de catequistas | Bloqueado | Gerencia |
| Vínculo catequista-turma | Gerencia | Gerencia |
| Turmas | Cria e edita | Cria, edita e exclui |
| Catequizandos | Consulta, atribui, remaneja, desvincula, corrige etapa pela matrícula | Igual, e exclui cadastros sem histórico |
| Conteúdos e materiais | Cadastra, define etapas, libera e revoga para catequistas | Igual |
| Encontros | Cria, edita e cancela | Igual |
| Frequência | Analisa por turma e corrige registros | Igual |
| Eventos | Eventos de turma (cria e edita) | Eventos de turma e gerais |
| Matrículas | Decide, corrige etapa, reenvia e-mail de aprovação | Igual |
| Rematrículas | Analisa e decide | Igual, e define o período de envio |
| Configurações de frequência | Somente leitura | Altera |
| Comunicação | Envia e recebe | Envia e recebe |

Observações:

- Secretaria confere documentos e emite pareceres de matrícula, consulta catequizandos e acompanha rematrículas; não decide status final.
- Catequista atua apenas nas suas turmas, sobre conteúdos liberados individualmente. Responsável acessa somente os dados da própria família.
- Nenhum perfil exclui eventos ou conteúdos. A exclusão de catequizando só é aceita para cadastro sem histórico (matrícula, frequência, reposição, evento, sacramento ou rematrícula) e é exclusiva do Administrador.

## 4. Frequência e chamadas

- **Percentual de presença** = presentes / (presentes + ausentes + justificados), arredondado. Faltas justificadas não contam como presença.
- **Encontro cancelado** é marcado com o prefixo `[CANCELADO]` em `observacoes` e fica fora de todos os cálculos.
- **Situação da chamada** (`resumoChamada`): `PENDENTE` (nenhum registro), `PARCIAL` (parte do esperado) ou `CONCLUIDA` (todos). Hoje o total esperado usa os membros atuais da turma (ver seção 5.3).
- **Alertas de frequência** (dashboard da coordenação, `GET /api/frequencia/acompanhamento`): consideram só encontros já realizados. O catequizando entra no alerta quando tem ao menos o mínimo de registros e a presença fica abaixo do limite. Limite (75%) e mínimo (3 registros) ficam na tabela `frequencia_configuracao` (linha única, `id = 1`), alterável apenas pelo Administrador.

## 5. Vínculo catequizando-turma

### 5.1 Como é armazenado

O vínculo atual é `Catequizando.turmaId` (opcional). Frequências ligam catequizando e encontro; encontros pertencem à turma; documentos pertencem à matrícula. Por isso anular `turmaId` nunca apaga frequências, encontros, documentos, matrícula, etapa ou responsável.

### 5.2 Operações

| Operação | Endpoint | Quem |
| --- | --- | --- |
| Atribuir ou remanejar | `PUT /api/catequizandos/:id/turma` com `turmaId` | Administrador, Coordenador |
| Desvincular | `POST /api/catequizandos/:id/desvincular-turma` com `justificativa` | Administrador, Coordenador |
| Corrigir etapa (com troca de turma) | `PATCH /api/matriculas/:id/etapa` | Administrador, Coordenador |
| Atribuir catequizando sem turma (área administrativa) | `POST /api/administracao/turmas/:id/catequizandos` | Administrador, Coordenador |

- `PUT .../turma` com `turmaId` nulo retorna 400: desvincular exige justificativa.
- A desvinculação é transacional (isolamento serializável): remove só o vínculo e registra em `MatriculaDecisao` (`etapa = COORDENADOR`, `resultado = DESVINCULO_TURMA`) a turma anterior, a justificativa, o usuário e a data. Exige que o catequizando tenha matrícula.

### 5.3 Limitação atual

Não existe histórico de pertencimento por data. Consequências:

- O total esperado de uma chamada usa os membros **atuais**. Quem sai da turma altera chamadas antigas (parcial pode virar concluída), e quem entra faz chamadas anteriores parecerem parciais.
- Os registros de frequência nunca são apagados, mas a leitura histórica da composição da turma é aproximada.

### 5.4 Decisão aprovada, ainda não implementada: histórico de vínculos

Modelo `CatequizandoTurmaVinculo`, um registro por período de permanência do catequizando em uma turma, para reconstruir quem pertencia a cada turma em cada data.

- **Campos:** catequizando, turma, `inicioEm` (nulo quando desconhecido, só em dados legados), `fimEm`, origem (atribuição, remanejamento, correção de etapa, matrícula, legado), encerramento, motivo, usuário que abriu e que encerrou, data de registro.
- **Regras:** período semiaberto `[inicio, fim)`; no máximo um vínculo aberto por catequizando; restrições no banco (CHECKs e índice único parcial); alteração de histórico bloqueada por trigger; `Catequizando.turmaId` é mantido e protegido por *constraint trigger* adiada que o confere contra o vínculo aberto no commit.
- **Operações atômicas:** atribuir, remanejar, desvincular e corrigir etapa com troca de turma passam a gravar o histórico na mesma transação. As movimentações usam sempre o instante real; não há movimentação retroativa.
- **Dados legados:** uma linha `LEGADO` aberta por catequizando com turma, sem data de início inventada.
- **Confiabilidade da chamada:** `CONFIRMADA` (composição conhecida), `LEGADA` (anterior ao início do rastreamento, composição presumida mais quem tem registro) e `NECESSITA_REVISAO` (inconsistência, como registro de quem não pertencia à turma na data). Não há fallback silencioso para o cálculo antigo; pendências reais nunca são ocultadas e as parciais legadas aparecem separadas nos alertas.
- **Exclusão:** catequizando com histórico de vínculos não pode ser excluído.
- **Status:** a migration e a alteração do `schema.prisma` aguardam autorização expressa.
