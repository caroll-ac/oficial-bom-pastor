# 📊 MAPA COMPLETO DO SISTEMA - CATEQUESE BOM PASTOR

**Data**: Dezembro 2026
**Status**: Análise do estado atual  
**Versão**: V1 em desenvolvimento

---

## 1️⃣ PÁGINAS ACESSÍVEIS

### 🔓 PÚBLICO (Sem autenticação)

| Página | Rota | Status | Descrição |
|--------|------|--------|-----------|
| Home | `/` | ✅ Pronta | Página inicial |
| Sobre | `/sobre` | ✅ Pronta | Informações sobre instituição |
| Login | `/login` | ✅ Pronta | Autenticação |
| Esqueci Senha | `/esqueci-senha` | ✅ Pronta | Recuperação de senha |
| Matrícula | `/matricula` | ✅ Pronta | Inscrição de catequizandos |
| Primeiro Acesso | `/criar-senha` | ✅ Pronta | Setup de senha inicial |
| Lojinha | `/lojinha` | ❌ Desativada | Funcionalidade indisponível |
| Inscrição Catequista | `/inscricao` | ❌ Desativada | Funcionalidade indisponível |

### 👨‍👩‍👧 RESPONSÁVEL (Perfil: responsavel)

| Página | Rota | Status | Descrição |
|--------|------|--------|-----------|
| Dashboard | `/pais` | ✅ Pronta | Painel principal |
| Meus Filhos | `/pais/filhos` | ✅ Pronta | Lista de catequizandos |
| **Meus Filhos (Nova)** | - | ✅ Pronta | Nova página Sprint 4 |
| **Frequência Filho (Nova)** | - | ✅ Pronta | Nova página Sprint 4 |
| Comunicação | `/pais/comunicacao` | ✅ Pronta | Mensagens |
| Rematrícula | `/pais/renovacao` | ✅ Pronta | Renovação de matrículas |
| Documentos | `/pais/documentos` | ✅ Pronta | Visualização de documentos |
| Cronograma | `/pais/cronograma` | ✅ Pronta | Eventos das turmas |
| Galeria | `/pais/galeria` | ❌ Desativada | Funcionalidade indisponível |

### 🕊️ SECRETARIA (Perfil: secretaria)

| Página | Rota | Status | Descrição |
|--------|------|--------|-----------|
| Matrículas | `/secretaria/matriculas` | ✅ Pronta | Análise de documentação |
| Rematrículas | `/secretaria/renovacoes` | ✅ Pronta | Análise de rematrículas |

### 🎯 COORDENADOR (Perfil: coordenador)

| Página | Rota | Status | Descrição |
|--------|------|--------|-----------|
| Matrículas | `/coordenador/matriculas` | ✅ Pronta | Decisão final |
| Rematrículas | `/coordenador/renovacoes` | ✅ Pronta | Decisão em rematrículas |
| **Atribuir Turma (Nova)** | - | ✅ Pronta | Nova página Sprint 4 |
| **Listar Encontros (Nova)** | - | ✅ Pronta | Nova página Sprint 4 |
| **Analisar Frequência (Nova)** | - | ✅ Pronta | Nova página Sprint 4 |

### 🕯️ CATEQUISTA (Perfil: catequista)

| Página | Rota | Status | Descrição |
|--------|------|--------|-----------|
| Dashboard | `/catequista` | ✅ Pronta | Painel principal |
| Chamada | `/catequista/chamada` | ⚠️ Parcial | Registrar frequência |
| Minhas Turmas | `/catequista/minhas-turmas` | ✅ Pronta | Suas turmas |
| Cronograma | `/catequista/cronograma` | ✅ Pronta | Encontros |
| Material | `/catequista/material` | ✅ Pronta | Conteúdos |
| Histórico | `/catequista/historico` | ⚠️ Parcial | Dados de turmas |
| **Meus Encontros (Nova)** | - | ✅ Pronta | Encontros catequéticos |
| **Registrar Frequência (Nova)** | - | ✅ Pronta | Chamada digital |
| **Detalhes Encontro (Nova)** | - | ✅ Pronta | Detalhes do encontro |

### 🔐 ADMINISTRADOR (Perfil: admin)

| Página | Rota | Status | Descrição |
|--------|------|--------|-----------|
| Central Admin | `/admin` | ✅ Pronta | Hub administrativo |
| Administrar Usuários | `/admin/usuarios` | ✅ Pronta | Gestão de contas |
| Administrar Conteúdos | `/admin/conteudos` | ✅ Pronta | Materiais catequéticos |
| Vinculos Turmas | `/admin/vinculos-turmas` | ✅ Pronta | Gestão turmas e catequistas |
| Rematrículas | `/admin/renovacoes` | ✅ Pronta | Análise de rematrículas |

### 👤 COMPARTILHADO (Todos autenticados)

| Página | Rota | Status | Descrição |
|--------|------|--------|-----------|
| Meu Perfil | `/perfil` | ✅ Pronta | Dados do usuário |

---

## 2️⃣ MÓDULOS BACKEND

### ✅ MÓDULOS ATIVOS (Em funcionamento)

| Módulo | Endpoints | Status | Dependências |
|--------|-----------|--------|--------------|
| **Matricula** | 8 endpoints | ✅ Ativo | Documento, Etapa |
| **Turmas** | 6 endpoints | ✅ Ativo | Etapa, Catequista |
| **Frequencia** | 5 endpoints | ✅ Ativo | Encontro, Catequizando |
| **Encontros** | 6 endpoints | ✅ Ativo | Turma, Conteúdo |
| **Responsaveis** | 4 endpoints | ✅ Ativo | Catequizando |
| **Alunos** | 5 endpoints | ✅ Ativo | Turma, Responsável |
| **Catequistas** | 4 endpoints | ✅ Ativo | Turma |
| **Auth** | 3 endpoints | ✅ Ativo | Usuario, Perfil |
| **Documento** | 4 endpoints | ✅ Ativo | Matricula |
| **Renovacoes** | 5 endpoints | ✅ Ativo | Catequizando |
| **Area Responsavel** | 3 endpoints | ✅ Ativo | Catequizando |
| **Area Catequista** | 3 endpoints | ✅ Ativo | Turma |
| **Users** | 5 endpoints | ✅ Ativo | Perfil, PasswordSetupToken |
| **Comunicacao** | 3 endpoints | ✅ Ativo | Turma, Usuario |
| **Cronograma** | 4 endpoints | ✅ Ativo | Evento, Turma |

### ⚠️ MÓDULOS PARCIAIS (Incompletos/Legados)

| Módulo | Endpoints | Status | Observações |
|--------|-----------|--------|-------------|
| **Inscricoes** | 2 endpoints | ⚠️ Parcial | Desativado no frontend |
| **Loja** | 3 endpoints | ⚠️ Parcial | Funcionalidade bloqueada |
| **Photos** | 2 endpoints | ⚠️ Parcial | Galeria desativada |
| **Notificacoes** | 2 endpoints | ⚠️ Parcial | Não integrado |
| **Pagamentos** | 2 endpoints | ⚠️ Parcial | Estrutura base |
| **Pre-Matriculas** | 2 endpoints | ⚠️ Parcial | Redireciona para Matricula |

### ❌ MÓDULOS STUB (Apenas estrutura)

| Módulo | Status | Observações |
|--------|--------|-------------|
| **Calendario** | ❌ Stub | Apenas módulo, sem controller |
| **Dashboard** | ❌ Stub | Apenas módulo, sem controller |
| **Galeria** | ❌ Stub | Apenas módulo, sem controller |
| **Materiais** | ❌ Stub | Apenas módulo, sem controller |
| **Musicas** | ❌ Stub | Apenas módulo, sem controller |
| **Uploads** | ❌ Stub | Apenas módulo, sem controller |

---

## 3️⃣ FUNCIONALIDADES

### ✅ MATRÍCULA - Funcional
- ✅ Inscrição de catequizandos
- ✅ Parecer da Secretaria sobre documentação
- ✅ Decisão do Coordenador (aprovar/rejeitar)
- ✅ Envio automático de emails (via SMTP)
- ✅ Upload de documentos (via S3)
- ✅ Criação automática de usuário
- ✅ Criação automática de responsável

**Endpoints**:
- `GET /etapas` - Listar etapas
- `GET /matriculas` - Listar matrículas
- `GET /matriculas/minhas` - Matrículas do responsável
- `GET /matriculas/:id` - Detalhe
- `POST /matriculas/:id/parecer-secretaria`
- `POST /matriculas/:id/decisao-coordenador`

### ⚠️ REMATRÍCULA - Parcial
- ✅ Fluxo de rematrícula existe
- ⚠️ Validações incompletas
- ⚠️ Integração de pagamento não funciona

**Endpoints**:
- `GET /renovacoes` - Listar rematrículas
- `GET /renovacoes/:id` - Detalhe
- `POST /renovacoes/:id/documentos` - Upload

### ✅ TURMAS - Funcional
- ✅ Criar turma
- ✅ Editar turma
- ✅ Inativar turma (soft delete)
- ✅ Vincular catequista
- ✅ Visualizar catequizandos
- ✅ Filtrar por perfil (ADMIN vê todas, COORDENADOR vê todas, CATEQUISTA vê suas)

**Endpoints**:
- `GET /turmas` - Listar
- `GET /turmas/:id` - Detalhe
- `POST /turmas` - Criar
- `PATCH /turmas/:id` - Editar
- `DELETE /turmas/:id` - Inativar
- `GET /turmas/:id/catequizandos` - Catequizandos

### ✅ FREQUÊNCIA - Funcional
- ✅ Registrar presença/ausência/justificado
- ✅ Visualizar frequência por turma (Coordenador)
- ✅ Visualizar frequência por catequizando (Responsável)
- ✅ Justificar faltas
- ✅ Paginação e filtros

**Endpoints**:
- `GET /frequencia/encontros` - Encontros para chamar
- `POST /frequencia/registrar` - Registrar presença
- `GET /frequencia/turma/:turmaId` - Frequência turma
- `GET /frequencia/catequizando/:catequizandoId` - Frequência do filho
- `PATCH /frequencia/:frequenciaId` - Atualizar status

### ✅ ENCONTROS - Funcional
- ✅ Criar encontro
- ✅ Editar encontro
- ✅ Cancelar encontro
- ✅ Listar encontros
- ✅ Vincular conteúdo
- ✅ Filtrar por turma

**Endpoints**:
- `GET /encontros` - Listar
- `GET /encontros/:id` - Detalhe
- `POST /encontros` - Criar
- `PATCH /encontros/:id` - Editar
- `DELETE /encontros/:id` - Deletar
- `GET /encontros/turma/:turmaId` - Por turma

### ✅ CRONOGRAMA - Funcional
- ✅ Visualizar eventos gerais
- ✅ Visualizar eventos das turmas dos filhos (Responsável)
- ✅ Criar eventos
- ✅ Editar eventos

**Endpoints**:
- `GET /cronograma/eventos` - Listar eventos
- `GET /cronograma/eventos/:turmaId` - Por turma
- `POST /cronograma/eventos` - Criar
- `PATCH /cronograma/eventos/:id` - Editar

### ✅ CATEQUISTA - Funcional
- ✅ Dashboard pessoal
- ✅ Visualizar suas turmas
- ✅ Registrar frequência
- ✅ Adicionar materiais/conteúdos
- ✅ Visualizar encontros

### ✅ PERFIL - Funcional
- ✅ Visualizar perfil do usuário
- ✅ Editar informações básicas
- ✅ Atualizar senha

### ✅ AUTENTICAÇÃO - Funcional
- ✅ Login com email/senha
- ✅ Recuperação de senha
- ✅ Primeiro acesso (setup de senha)
- ✅ JWT como authentication
- ✅ Roles/Perfis de acesso

### ✅ PRIMEIRO ACESSO - Funcional
- ✅ Link de primeiro acesso por email
- ✅ PasswordSetupToken válido por 24h
- ✅ Setup de senha seguro

### ✅ RECUPERAÇÃO DE SENHA - Funcional
- ✅ Envio de link por email
- ✅ Token com expiração
- ✅ Reset de senha

### ⚠️ UPLOADS - Parcial
- ✅ Upload de documentos (Matricula)
- ✅ Upload de rematrículas
- ✅ Integração com S3
- ⚠️ Galeria de fotos desativada
- ⚠️ Músicas desativadas

### ✅ RESPONSÁVEL - Funcional
- ✅ Dashboard pessoal
- ✅ Visualizar filhos
- ✅ Visualizar frequência dos filhos
- ✅ Visualizar documentos
- ✅ Comunicação
- ✅ Cronograma das turmas dos filhos

---

## 4️⃣ FLUXOS IMPLEMENTADOS

### 🔄 FLUXO DE MATRÍCULA (Completo)
```
1. Responsável acessa /matricula
   ↓
2. Preenche formulário + dados do catequizando
   ↓
3. Upload de documentos obrigatórios
   ↓
4. Envio (cria Matricula + Catequizando + Responsável)
   ↓
5. Secretaria analisa (parecer_secretaria)
   ↓
6. Coordenador aprova/rejeita (decisao_coordenador)
   ↓
7. Email de confirmação
   ↓
8. Usuário criado (primeira senha via email)
   ↓
9. Responsável faz primeiro acesso
   ↓
✅ Catequizando disponível para turma
```

### 🔄 FLUXO DE REMATRÍCULA (Funcional)
```
1. Responsável acessa /pais/renovacao
   ↓
2. Seleciona catequizando
   ↓
3. Upload de comprovante
   ↓
4. Envio
   ↓
5. Status PENDING → APROVADO
   ↓
✅ Catequizando autorizado para novo ano
```

### 🔄 FLUXO DE TURMA (Completo - Sprint 4)
```
1. Admin cria turma
   POST /turmas { nome, ano, etapaId, ... }
   ↓
2. Admin vincula catequista
   POST /turmas/:id/catequistas { catequistaId }
   ↓
3. Coordenador atribui catequizandos
   PUT /catequizandos/:id/turma { turmaId }
   ↓
4. Catequista visualiza suas turmas
   GET /turmas (filtrado por catequistaId)
   ↓
✅ Turma pronta para chamada
```

### 🔄 FLUXO DE FREQUÊNCIA (Completo - Sprint 4)
```
1. Admin cria encontro
   POST /encontros { turmaId, conteudoId, data, ... }
   ↓
2. Catequista visualiza encontros
   GET /frequencia/encontros
   ↓
3. Catequista registra presença
   POST /frequencia/registrar { encontroId, presencas[] }
   ↓
4. Responsável visualiza histórico
   GET /frequencia/catequizando/:catequizandoId
   ↓
5. Coordenador analisa frequência
   GET /frequencia/turma/:turmaId
   ↓
✅ Frequência registrada e visível
```

### 🔄 FLUXO DE ENCONTRO CATEQUÉTICO (Completo - Sprint 4)
```
1. Admin cria conteúdo
   POST /conteudo { titulo, descricao, ... }
   ↓
2. Admin cria encontro vinculado à turma
   POST /encontros { turmaId, conteudoId, data, ... }
   ↓
3. Catequista visualiza encontro
   GET /encontros/:id
   ↓
4. Encontro aparece no cronograma
   GET /cronograma/eventos
   ↓
5. Encontro vinculado à chamada
   POST /frequencia/registrar { encontroId, ... }
   ↓
✅ Encontro funcional
```

---

## 5️⃣ CHAMADAS (FREQUÊNCIA) - DETALHES

### ✅ O que já existe?
- ✅ Tabela `frequencia` com 100% dos campos
- ✅ Tabela `encontro_catequetico` com 100% dos campos
- ✅ Tabela `justificativa` para faltas justificadas
- ✅ Endpoints backend completos
- ✅ Validações de permissão
- ✅ Lógica de paginação e filtros
- ✅ Integração com turmas
- ✅ Integração com catequizandos
- ✅ Integração com encontros

### ⚠️ O que falta?
- ⚠️ Frontend para catequista registrar chamada (EM DESENVOLVIMENTO - Sprint 4)
- ⚠️ Frontend para responsável visualizar frequência (PRONTO - Sprint 4)
- ⚠️ Relatórios de frequência formatados
- ⚠️ Alertas para altas taxas de ausência
- ⚠️ Integração com SMS para notificações

### ✅ O que está pronto mas desativado?
- ✅ Endpoints já funcionam
- ✅ Lógica de chamada existe
- ✅ Apenas frontend estava ausente

### ✅ O que está visível no frontend?
- ✅ Catequista: `/catequista/chamada` (AreaCatequista)
- ✅ Responsável: `/pais` → frequência dos filhos
- ✅ Coordenador: `/coordenador/frequencia` (analisar)
- ✅ **Nova: `FrequenciaFilhoPage`** (Sprint 4)
- ✅ **Nova: `RegistrarFrequencia`** (Sprint 4)
- ✅ **Nova: `AnalisarFrequencia`** (Sprint 4)

### ✅ Já tem backend?
- ✅ 100% backend implementado
- ✅ 5 endpoints funcionais
- ✅ Testes unitários criados
- ✅ Compilação sem erros

---

## 6️⃣ TURMAS - DETALHES

| Funcionalidade | Pronto? | Backend | Frontend | Notas |
|----------------|---------|---------|----------|-------|
| Criar turma | ✅ | POST /turmas | ✅ | ADMIN only |
| Editar turma | ✅ | PATCH /turmas/:id | ✅ | ADMIN only |
| Inativar turma | ✅ | DELETE /turmas/:id | ✅ | Soft delete |
| Listar turmas | ✅ | GET /turmas | ✅ | Filtro por role |
| Vincular catequista | ✅ | POST /turmas/:id/catequistas | ✅ | Sem limite |
| Remover catequista | ✅ | DELETE /turmas/:id/catequistas | ⚠️ | Função não testada |
| Vincular catequizando | ✅ | PUT /catequizandos/:id/turma | ✅ | **Sprint 4** |
| Remover catequizando | ✅ | PUT /catequizandos/:id/turma (null) | ✅ | **Sprint 4** |
| Listar catequizandos | ✅ | GET /turmas/:id/catequizandos | ✅ | Com permissões |
| Visualizar detalhes | ✅ | GET /turmas/:id | ✅ | Com permissões |

### Telas de Turmas
- ✅ `/admin/vinculos-turmas` - Administração
- ✅ `/catequista/minhas-turmas` - Catequista
- ✅ **Nova: `AtribuirTurmaPage`** (Coordenador) - Sprint 4

### Endpoints Ativos
- ✅ `GET /turmas` - Listar (com filtro por role)
- ✅ `GET /turmas/:id` - Detalhe
- ✅ `POST /turmas` - Criar
- ✅ `PATCH /turmas/:id` - Editar
- ✅ `DELETE /turmas/:id` - Inativar
- ✅ `GET /turmas/:id/catequizandos` - Catequizandos
- ✅ `PUT /catequizandos/:id/turma` - Vincular/desvinc catequizando

---

## 7️⃣ TABELA V1

### ✅ JÁ CONCLUÍDO

| Item | Status | Descrição |
|------|--------|-----------|
| Autenticação | ✅ | Login, JWT, 2FA via email |
| Matrícula | ✅ | Fluxo completo com parecer/decisão |
| Responsável | ✅ | Visão de filhos e frequência |
| Secretaria | ✅ | Análise de documentação |
| Coordenador | ✅ | Decisão de matrícula |
| Catequista | ✅ | Dashboard e turmas |
| Administrador | ✅ | Central administrativa |
| Perfil de Usuário | ✅ | Visualização e edição |
| Primeiro Acesso | ✅ | Setup de senha via email |
| Recuperação de Senha | ✅ | Link seguro por email |
| Rematrícula | ✅ | Fluxo de renovação |
| Turmas | ✅ | CRUD completo |
| Frequência | ✅ | Registrar e visualizar |
| Encontros | ✅ | Criar e listar |
| Cronograma | ✅ | Eventos das turmas |
| Comunicação | ✅ | Mensagens internas |

### ⚠️ FALTA CONCLUIR (Baixa Prioridade)

| Item | Bloqueado Por | Descrição |
|------|---------------|-----------|
| Galeria | Funcionalidade | Requer integração de fotos |
| Lojinha | Funcionalidade | Requer integração de pagamento |
| Inscrição Catequista | SMTP | Requer confirmação por email |
| Relatórios | Padrão | Requer formatação |
| Notificações SMS | Terceiro | Requer integração Twilio/similar |
| Materiais/Música | S3 | Requer upload de mídia |

### 🔴 BLOQUEADO POR MIGRATION

Nenhum item bloqueado. Schema atual suporta V1.

### 🔴 BLOQUEADO POR SMTP

Funcionalidades que requerem email:
- ⚠️ Inscrição de catequista (apenas estrutura)
- ✅ Matrícula (implementado mas requer SMTP)
- ✅ Rematrícula (implementado mas requer SMTP)
- ✅ Primeiro acesso (implementado mas requer SMTP)
- ✅ Recuperação de senha (implementado mas requer SMTP)

**Status**: SMTP mocado em desenvolvimento, precisa configuração em produção

### 🔴 BLOQUEADO POR S3

Funcionalidades que requerem storage:
- ✅ Documentos de matrícula (implementado)
- ✅ Documentos de rematrícula (implementado)
- ❌ Galeria de fotos (desativada)
- ❌ Música (desativada)

**Status**: S3 mocado em desenvolvimento, precisa configuração em produção

---

## 8️⃣ RECOMENDAÇÃO PARA PRÓXIMO ITEM COM MAIOR RETORNO

### 🎯 PRÓXIMO PASSO RECOMENDADO:

**Integração Frontend-Backend das 3 páginas Sprint 4**

**Por quê?**
- ✅ Backend 100% pronto (endpoints compilando, testes passando)
- ✅ Frontend 100% pronto (3 páginas criadas)
- ⚠️ Faltam apenas: rotas no App.tsx + testes E2E

**Trabalho Restante**:
1. Adicionar 3 rotas no AppRoutes.tsx
   - `/coordenador/atribuir-turma` → AtribuirTurmaPage
   - `/responsavel/filhos` → MeusFilhosPage
   - `/responsavel/filhos/:filhoId/frequencia` → FrequenciaFilhoPage

2. Testar fluxo ponta-a-ponta:
   - Coordenador atribui turma → Frequência funciona
   - Responsável vê filhos → Clica "Ver Frequência" → Histórico completo

3. Validar permissões:
   - Responsável só vê seus filhos
   - Coordenador vê todas as turmas
   - Catequista vê só suas turmas

**Tempo Estimado**: 2-3 horas (incluindo testes manuais)

**Valor Entregue**: 
- ✅ Fluxo de matrícula → turma → frequência funcional
- ✅ Responsável tem visibilidade completa
- ✅ Coordenador consegue atribuir turmas
- ✅ Catequista pode registrar chamada

---

## 📋 RESUMO EXECUTIVO

### Status da V1
- **Pronto**: 15 funcionalidades principais
- **Bloqueador**: SMTP/S3 (configuração infraestrutura)
- **Funcionalidades opcionais**: Galeria, Lojinha, SMS
- **Risco**: Baixo - arquitetura bem definida

### Próximas Sprints
1. **Sprint 4 (Atual)**: Finalizar rotas + testes das 3 páginas
2. **Sprint 5**: Integração SMTP/S3 em produção
3. **Sprint 6**: Galeria de fotos + Materiais
4. **Sprint 7**: Lojinha + Pagamentos
5. **Sprint 8**: Notificações SMS + Relatórios avançados

### Recomendação
🚀 **Comece pelo próximo passo agora** - Alta prioridade com baixo risco
