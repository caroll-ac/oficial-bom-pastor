# 📋 ORIENTAÇÕES DE EXECUÇÃO SEGURA

**Documento:** Instruções para usar seed-homologacao.ts  
**Data:** 14 de dezembro de 2026  
**Status:** ⏳ Aguardando correções P0

---

## ⚠️ AVISOS CRÍTICOS

### ANTES DE EXECUTAR

```
❌ NÃO EXECUTE O SEED ATUAL SEM CORRIGIR OS 9 PROBLEMAS
```

### PROBLEMAS CRÍTICOS ENCONTRADOS

1. ❌ **Responsáveis desvinculados** → Fluxo quebra
2. ❌ **Sem validação NODE_ENV** → Pode executar em produção
3. ❌ **Math.random() em frequências** → Dados aleatórios
4. ❌ **Distribuição por posição** → Etapas erradas
5. ❌ **Sem transações** → Dados órfãos se falhar
6. ❌ **S3 fictício** → Downloads falham
7. ⚠️ **Idempotência parcial** → Pode duplicar
8. ⚠️ **Merge conflicts não resolvidos** → Build falha
9. ⚠️ **Marcadores incompletos** → Sem rastreabilidade

Ver: **ANALISE_SEED_HOMOLOGACAO.md** para detalhes

---

## ✅ DEPOIS DE CORRIGIR

### 1. VALIDAÇÕES PRÉ-EXECUÇÃO

#### Variáveis de Ambiente

```bash
# Linux/Mac
export NODE_ENV=development
export SEED_DESENVOLVIMENTO=true
export DATABASE_URL="postgresql://user:pass@localhost:5432/catequese_homolog"

# Windows PowerShell
$env:NODE_ENV="development"
$env:SEED_DESENVOLVIMENTO="true"
$env:DATABASE_URL="postgresql://user:pass@localhost:5432/catequese_homolog"
```

#### DATABASE_URL Validação

✅ **Aceito:**
- `postgresql://...catequese_homolog...`
- `postgresql://...catequese_test...`
- `postgresql://...catequese_dev...`

❌ **Rejeitado:**
- `postgresql://...catequese_prod...`
- `postgresql://...catequese_production...`
- Sem "homolog", "test" ou "dev" no nome

#### NODE_ENV Validação

✅ **Aceito:** `development`

❌ **Rejeitado:**
- `production`
- `staging`
- undefined

### 2. BACKUP DO BANCO

```bash
# Antes de executar, fazer backup
pg_dump catequese_homolog > backup_antes_seed_$(date +%Y%m%d_%H%M%S).sql
```

### 3. EXECUTAR SEED

```bash
# Primeira execução
npm run prisma:seed:homologacao

# Output esperado:
# 🚀 Iniciando seed de homologação...
# ✅ Validações de segurança OK
# 👤 Criando usuários...
# ...
# ✨ SEED CONCLUÍDO COM SUCESSO!
```

### 4. VERIFICAR DADOS CRIADOS

```bash
# SQL: Usuários de homologação
SELECT email, ativo FROM usuario WHERE email LIKE '%.teste.local%';

# SQL: Responsáveis vinculados
SELECT u.email, r.id FROM responsavel r 
JOIN usuario u ON r.usuario_id = u.id 
WHERE u.email LIKE '%.teste.local%';

# SQL: Matrículas com responsável
SELECT status, responsavel_id, catequizando_nome FROM matricula 
WHERE observacao LIKE 'SEED_HOMOLOGACAO%';

# SQL: Catequizandos nas turmas corretas
SELECT c.nome, t.nome as turma, e.nome as etapa 
FROM catequizando c
JOIN turma t ON c.turma_id = t.id
JOIN etapa_catequetica e ON t.etapa_id = e.id
WHERE c.nome LIKE '%Homologação%';

# SQL: Frequências criadas
SELECT COUNT(*) FROM frequencia f
WHERE EXISTS (
  SELECT 1 FROM catequizando c WHERE c.id = f.catequizando_id 
  AND c.nome LIKE '%Homologação%'
);
```

### 5. TESTAR IDEMPOTÊNCIA

```bash
# Reexecutar seed
npm run prisma:seed:homologacao

# Output esperado:
# ✅ Validações de segurança OK
# ℹ️  Usuário ... já existe
# ℹ️  Responsável já existe
# ℹ️  Matrícula já existe: ...
# ℹ️  Catequizando já existe: ...
# ...
# (Nenhum novo registro criado)
```

---

## 🔐 SEGURANÇA

### Checklist de Segurança

```
PRÉ-EXECUÇÃO:
☐ NODE_ENV=development (nunca production)
☐ DATABASE_URL contém "homolog" (nunca prod)
☐ SEED_DESENVOLVIMENTO=true (confirmação explícita)
☐ Backup do banco foi feito
☐ Nenhum usuário real será afetado
☐ Seed foi revisado por segunda pessoa

PÓS-EXECUÇÃO:
☐ Verificar que nenhum usuário real foi alterado
☐ Verificar que dados anteriores não foram apagados
☐ Verificar que responsáveis estão vinculados
☐ Verificar que catequizandos estão nas turmas corretas
☐ Verificar que frequências foram criadas
☐ Verificar que rematrículas foram criadas
```

### O que o Seed NÃO faz

✅ **Seguro - não apaga/altera:**
- Dados de matrículas reais
- Usuários de produção
- Dados históricos
- Configurações do sistema

❌ **Perigoso - pode fazer:**
- Criar 15-20 novos registros de teste
- Poluir o banco com dados fictícios
- Se executado em produção: DESASTRE

---

## 📊 DADOS QUE SERÃO CRIADOS

### Usuários (5)
| Email | Perfil | Senha |
|-------|--------|-------|
| admin@teste.local | ADMINISTRADOR | Teste@123 |
| secretaria@teste.local | SECRETARIA | Teste@123 |
| coordenador@teste.local | COORDENADOR | Teste@123 |
| catequista@teste.local | CATEQUISTA | Teste@123 |
| responsavel@teste.local | RESPONSAVEL | Teste@123 |

### Responsáveis Adicionais (4)
- Maria Silva (mãe de João)
- João Santos (pai de Ana)
- Carla Costa (mãe de Pedro)
- Roberto Oliveira (pai de Lucas)

### Matrículas (4)
- 1 PENDENTE (João Silva)
- 3 APROVADAS (Ana, Pedro, Lucas)

### Catequizandos (3)
- Ana Santos (Primeira Eucaristia II)
- Pedro Costa (Crisma I)
- Lucas Oliveira (Crisma II)

### Turmas (2)
- Turma A - Primeira Eucaristia (Etapa I)
- Turma B - Crisma (Etapa I)

### Encontros (4)
- 2 na Turma A
- 2 na Turma B

### Frequências (vários)
- Uma por catequizando por encontro
- 80% PRESENTE, 20% AUSENTE (determinístico)

### Rematrículas (3)
- Uma por catequizando aprovado
- Status: PENDING (sem arquivo)

---

## 🧪 TESTES MANUAIS (ORDEM)

### Fase 1: Setup (5 min)
1. ✅ Executar seed
2. ✅ Verificar dados no banco
3. ✅ Fazer backup

### Fase 2: Admin (10 min)
4. Login: admin@teste.local / Teste@123
5. Ir para /admin
6. Verificar turmas listadas
7. Logout

### Fase 3: Coordenador (10 min)
8. Login: coordenador@teste.local / Teste@123
9. Ir para /coordenador/atribuir-turma
10. Verificar catequizandos
11. Atribuir catequizando a turma
12. Logout

### Fase 4: Catequista (10 min)
13. Login: catequista@teste.local / Teste@123
14. Ir para /catequista/minhas-turmas
15. Ver turmas vinculadas
16. Ir para /catequista/registrar-frequencia
17. Registrar frequência
18. Logout

### Fase 5: Responsável (10 min)
19. Login: responsavel@teste.local / Teste@123
20. Ir para /pais/meus-filhos
21. Ver filhos
22. Ver frequência do filho
23. Logout

### Fase 6: Secretaria (5 min)
24. Login: secretaria@teste.local / Teste@123
25. Ir para /secretaria/matriculas
26. Verificar matrícula PENDENTE
27. Logout

---

## 🔄 REEXECUÇÃO

Se precisar reexecutar:

```bash
# 1. Validar ambiente
export NODE_ENV=development
export SEED_DESENVOLVIMENTO=true

# 2. Reexecutar
npm run prisma:seed:homologacao

# 3. Verificar que tudo é "já existe"
# (Sem criar novos registros)
```

### Se der erro:

```bash
# 1. Ler o erro completo
# 2. Verificar banco (ver comandos SQL acima)
# 3. Se necessário, deletar dados de teste:

DELETE FROM frequencia WHERE EXISTS (
  SELECT 1 FROM catequizando c WHERE c.id = frequencia.catequizando_id 
  AND c.nome LIKE '%Homologação%'
);

DELETE FROM encontro_catequetico WHERE EXISTS (
  SELECT 1 FROM turma t WHERE t.id = encontro_catequetico.turma_id 
  AND t.nome LIKE '%Homologação%'
);

# ... (ver arquivo ANALISE_SEED_HOMOLOGACAO.md para limpeza completa)

# 4. Reexecutar seed
npm run prisma:seed:homologacao
```

---

## 📞 TROUBLESHOOTING

### Erro: "Seed só pode executar em NODE_ENV=development"

```bash
# Windows PowerShell
$env:NODE_ENV="development"
npm run prisma:seed:homologacao

# Linux/Mac
NODE_ENV=development npm run prisma:seed:homologacao
```

### Erro: "DATABASE_URL deve conter 'homolog'"

```bash
# Verificar URL
echo $DATABASE_URL

# Deve conter "homolog", "test" ou "dev"
# Exemplo OK: postgresql://localhost/catequese_homolog
# Exemplo ERRADO: postgresql://localhost/catequese_production
```

### Erro: "Responsável não foi criado"

```
Significa que há um problema na lógica de responsáveis.
Ver arquivo CORRECOES_SEED_DETALHADAS.md, seção "CORREÇÃO 2"
```

### Dados não aparecem em GET /turmas

```
Verificar:
1. Backend está rodando? (npm run start)
2. Frontend consegue conectar? (ver console do navegador)
3. Dados de seed foram criados? (ver comandos SQL acima)
4. Usuário tem permissão? (verificar perfil)
```

---

## 📚 REFERÊNCIAS

| Documento | Conteúdo |
|-----------|----------|
| **ANALISE_SEED_HOMOLOGACAO.md** | Análise dos 9 problemas |
| **CORRECOES_SEED_DETALHADAS.md** | Código corrigido |
| **RESUMO_EXECUTIVO_SEED.md** | Visão geral |
| **schema.prisma** | Schema do banco |
| **seed.ts** | Seed original |

---

## ✅ CHECKLIST FINAL

Antes de considerar homologação pronta:

- [ ] Seed foi corrigido (9 problemas P0)
- [ ] Build passa sem erros
- [ ] Validações de segurança funcionam
- [ ] Dados foram criados no banco
- [ ] Idempotência funciona (rodar 2x OK)
- [ ] Responsáveis vinculados corretamente
- [ ] Catequizandos nas turmas corretas
- [ ] Frequências criadas determinísticamente
- [ ] Testes manuais passaram
- [ ] Documentação revisada

---

**Status:** ⏳ Aguardando implementação das correções  
**Prioridade:** 🔴 ALTA  
**Tempo estimado para executar (após correções):** 15-20 minutos
