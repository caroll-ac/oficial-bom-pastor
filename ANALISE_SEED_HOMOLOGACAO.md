# 🔍 ANÁLISE CRÍTICA - seed-homologacao.ts

**Data:** 14 de dezembro de 2026  
**Status:** ❌ REQUER CORREÇÕES CRÍTICAS  
**Prioridade:** P0 - Bloqueador

---

## 📋 SUMÁRIO EXECUTIVO

O seed atual possui **9 problemas críticos** que podem causar:
- ❌ Associação incorreta de responsáveis
- ❌ Catequizandos órfãos
- ❌ Violação de constraints do banco
- ❌ Simulação de uploads sem arquivo real
- ❌ Falta de segurança (executável sem validação)
- ❌ Não-idempotência parcial
- ❌ Aleatoriedade em testes (Math.random)
- ❌ Falta de transações

---

## 🔴 PROBLEMAS ENCONTRADOS

### **1. RESPONSÁVEIS DESVINCULADOS (CRÍTICO)**

**Localização:** Linhas 199-245 e 290-336

**Problema:**
```javascript
// Seed cria 1 Responsável genérico
let responsavelId: bigint; // ID único para TODOS os catequizandos

// Mas Matricula.responsavelId pode ser NULL
matricula.responsavelId = null; // ❌ Desvinculado

// Catequizando herda do mesmo responsável único
catequizando.responsavelId = responsavelId; // ✅ OK
```

**Impacto:** 
- Se Matricula.responsavelId é NULL, não há vínculo responsável-matrícula
- Fluxo de matrícula quebra: "Matricula → Responsável → Catequizando"
- Coordenador não consegue rastrear responsáveis

**Solução:**
```javascript
// Para cada matrícula, criar OU usar responsável único
const novoResponsavel = await prisma.responsavel.create({
  data: {
    usuarioId: novoUsuario.id,  // Novo usuário = novo responsável
    cpf: responsavelCpf,
    parentesco: responsavelParentesco,
  },
});

matricula.responsavelId = novoResponsavel.id; // ✅ Vinculado
```

---

### **2. CATEQUIZANDOS DISTRIBUÍDOS POR POSIÇÃO (LÓGICA ERRADA)**

**Localização:** Linhas 329-345

**Problema:**
```javascript
for (let i = 0; i < catequizandosIds.length && i < turmasIds.length; i++) {
  const turmaId = turmasIds[i % turmasIds.length]; // ❌ Uso de índice
  
  // Resultado: Catequizandos são distribuídos por posição no array
  // Não respeita etapaId da matrícula vs etapaId da turma
}
```

**Impacto:**
- Catequizando da etapa "Primeira Eucaristia I" em turma de "Crisma II"
- Incompatibilidade de currículo
- Relatórios de frequência inconsistentes

**Solução:**
```javascript
// Validar: Matricula.etapaId === Turma.etapaId
for (const catequizandoId of catequizandosIds) {
  const catequizando = await prisma.catequizando.findUnique({
    where: { id: catequizandoId },
    include: { matricula: { include: { etapa: true } } },
  });

  // Buscar turma que combine com etapa
  const turmaCompativel = turmasIds.find(tid => {
    const turma = turmasData[tid.index].etapa === catequizando.matricula?.etapa.nome;
    return turma;
  });

  if (turmaCompativel) {
    await prisma.catequizando.update({ data: { turmaId: turmaCompativel } });
  }
}
```

---

### **3. FREQUÊNCIA COM Math.random() (TESTES NÃO-DETERMINÍSTICOS)**

**Localização:** Linha 379

**Problema:**
```javascript
status: Math.random() > 0.2 ? 'PRESENTE' : 'AUSENTE', // ❌ Aleatório
```

**Impacto:**
- Teste cria dados aleatórios cada execução
- Não reproduzível: resultado diferente a cada seed
- Validação de relatórios é inconsistente

**Solução:**
```javascript
// Padrão determinístico: 80% presente, 20% ausente
// Mas baseado em ID, não random
const presenca = catequizandoId % 5 === 0 ? 'AUSENTE' : 'PRESENTE';
```

---

### **4. REMATRÍCULA COM S3 FICTÍCIO (INSEGURO)**

**Localização:** Linhas 393-410

**Problema:**
```javascript
comprovanteKey: `renovacao-${catequizandoId}-${anoAtual}`, // ❌ Chave fake
// Este "arquivo" não existe em S3, não é real
```

**Impacto:**
- Se o frontend tenta baixar: 404 do S3
- Simula upload sem arquivo real
- Quebra fluxo de rematrícula

**Solução:**
```javascript
// NÃO criar rematrícula com comprovante fake
// Se não há arquivo real, deixar NULL ou status "INCOMPLETO"
// Ou marcar como "SEED_HOMOLOGACAO" com descrição clara
```

---

### **5. FALTA DE VALIDAÇÃO DE SEGURANÇA**

**Localização:** Linha 1 (início do script)

**Problema:**
```javascript
// Nenhuma validação de NODE_ENV ou SEED_DESENVOLVIMENTO
async function main() {
  // Executa em qualquer ambiente!
}
```

**Impacto:**
- Pode ser executado em produção acidentalmente
- Polui banco de dados real com dados fake
- Risco de segurança crítico

**Solução:**
```javascript
async function main() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('❌ Seed só pode executar em desenvolvimento');
  }

  if (process.env.SEED_DESENVOLVIMENTO !== 'true') {
    throw new Error('❌ Defina SEED_DESENVOLVIMENTO=true para confirmar');
  }

  if (!process.env.DATABASE_URL?.includes('homolog')) {
    throw new Error('❌ Banco deve ter "homolog" no nome da URL');
  }

  // Validações OK, continua...
}
```

---

### **6. MERGE CONFLICTS NÃO RESOLVIDOS**

**Localização:** 
- `src/modules/pre-matriculas/pre-matriculas.controller.ts:50`
- `src/modules/pre-matriculas/pre-matriculas.service.ts:42`

**Problema:**
```typescript
// <<<<<<< HEAD
// código versão A
// =======
// código versão B
// >>>>>>> branch
```

**Impacto:**
- Build falha se ESLint rodar
- Bloqueia testes

**Solução:**
Remover markers e consolidar código

---

### **7. TRANSAÇÕES AUSENTES**

**Localização:** Toda a função `main()`

**Problema:**
```javascript
// Se falhar na linha 300:
// - Usuários já criados ✅
// - Responsável criado ✅
// - Matrícula parcial ❌
// - Catequizando nunca criado ❌
// Estado inconsistente!
```

**Impacto:**
- Dados órfãos se erro ocorrer
- Reexecução do seed causa duplicatas

**Solução:**
```javascript
await prisma.$transaction(async (tx) => {
  // Todas as operações relacionadas juntas
  // Se uma falhar, todas são revertidas
});
```

---

### **8. IDEMPOTÊNCIA PARCIAL**

**Localização:** Linhas 95-110 e 130-156

**Problema:**
```javascript
// Verifica existência para usuários
const existente = await prisma.usuario.findUnique({
  where: { email: emailLower },
});

if (existente) {
  console.log(`ℹ️  ${usuarioData.nome} já existe`);
  continue; // ✅ OK
}

// Mas para Catequizando:
if (matricula.catequizando) {
  console.log(`ℹ️  Já existe`);
  continue; // ✅ OK
}

// Mas para Encontro:
const existente = await prisma.encontroCatequetico.findFirst({
  where: { turmaId, tema: encontroData.tema }, // ❌ Pode não ser único
});
```

**Impacto:**
- Se turma tiver 2 encontros com mesmo tema, cria duplicata
- Reexecução não é 100% segura

---

### **9. FALTA DE MARCADOR ÚNICO EM ALGUMAS ENTIDADES**

**Localização:** Encontros (linha 365)

**Problema:**
```javascript
// Define marcador mas não o usa para buscar
const marcador = `SEED_HOMOLOGACAO:${turmaId}:${encontroData.tema}`; // ❌ Nunca usado

const existente = await prisma.encontroCatequetico.findFirst({
  where: { turmaId, tema: encontroData.tema }, // ❌ Busca sem marcador
});
```

**Impacto:**
- Dados de seed não diferenciáveis de dados reais
- Impossível filtrar "dados de teste" vs "dados reais"

---

## 📊 MATRIZ DE PROBLEMAS

| ID | Problema | Crítico | Impacto | Solução |
|----|----------|---------|---------|---------|
| 1 | Responsáveis desvinculados | ✅ SIM | Fluxo quebra | Vincular cada matrícula |
| 2 | Distribuição por posição | ✅ SIM | Incompatibilidade | Validar etapaId |
| 3 | Math.random() | ✅ SIM | Não reproduzível | Determinístico |
| 4 | S3 fictício | ✅ SIM | Download falha | Sem comprovante |
| 5 | Sem validação segurança | ✅ SIM | Risco produção | NODE_ENV check |
| 6 | Merge conflicts | ⚠️ MÉDIO | Build falha | Remover markers |
| 7 | Sem transações | ⚠️ MÉDIO | Dados órfãos | Usar $transaction |
| 8 | Idempotência parcial | ⚠️ MÉDIO | Duplicatas | Melhorar queries |
| 9 | Marcadores incompletos | ⚠️ MÉDIO | Sem rastreabilidade | Usar em WHERE |

---

## ✅ CORREÇÕES OBRIGATÓRIAS (ORDEM)

### **P0 - Bloqueadores**
1. ✅ Adicionar validações de segurança (NODE_ENV, SEED_DESENVOLVIMENTO)
2. ✅ Criar responsáveis únicos para cada matrícula aprovada
3. ✅ Remover Math.random() - fazer frequências determinísticas
4. ✅ Validar etapaId (Matricula vs Turma)

### **P1 - Importantes**
5. ✅ Usar transações Prisma
6. ✅ Remover S3 fictício ou marcar claramente
7. ✅ Adicionar marcadores únicos a todas as entidades
8. ✅ Remover merge conflict markers (pre-matriculas)

### **P2 - Nice to have**
9. ✅ Melhorar idempotência com queries mais específicas
10. ✅ Adicionar validação de tipos

---

## 🔧 INSTRUÇÕES DE IMPLEMENTAÇÃO

**Não alterar:**
- Schema Prisma (sem migration)
- Dados existentes
- Usuários reais

**Alterar:**
- Lógica de responsáveis
- Validações de segurança
- Remoção de Math.random()
- Adição de transações

**Testar:**
- Build sem erros
- Validação de tipos TypeScript
- Idempotência (rodar 2x sem duplicatas)

---

## 📝 CHECKLIST DE VALIDAÇÃO

Antes de usar o seed:

- [ ] NODE_ENV=development está definido?
- [ ] SEED_DESENVOLVIMENTO=true está definido?
- [ ] DATABASE_URL contém "homolog"?
- [ ] Backup do banco foi feito?
- [ ] Nenhum usuário real será afetado?
- [ ] Seed roda sem erros?
- [ ] Reexecução não cria duplicatas?
- [ ] TypeScript compila sem erros?
- [ ] Responsáveis estão vinculados?
- [ ] Catequizandos estão nas turmas corretas?

---

## 🚀 PRÓXIMOS PASSOS

1. **Implementar correções** no seed-homologacao.ts
2. **Testar localmente** com DATABASE_URL de test
3. **Validar** com verificação de integridade
4. **Documentar** no README
5. **Versionar** no git

---

**Preparado por:** Arquiteto Técnico  
**Revisado:** 14 de dezembro de 2026  
**Status:** ⏳ Aguardando implementação de correções
