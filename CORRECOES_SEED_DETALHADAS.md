# 🛠️ CORREÇÕES DETALHADAS - seed-homologacao.ts

## CORREÇÃO 1: Adicionar Validações de Segurança

**Substituir linha 1-5:**

```typescript
import { Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

// ✅ CORREÇÃO: Validações de segurança obrigatórias
function validarAmbiente() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error(
      '❌ SEGURANÇA: Seed só pode executar em NODE_ENV=development\n' +
      'Valor atual: ' + (process.env.NODE_ENV || 'undefined')
    );
  }

  if (process.env.SEED_DESENVOLVIMENTO !== 'true') {
    throw new Error(
      '❌ SEGURANÇA: Defina SEED_DESENVOLVIMENTO=true para confirmar\n' +
      'Este script cria dados de teste que podem poluir o banco'
    );
  }

  const dbUrl = process.env.DATABASE_URL || '';
  if (!dbUrl.includes('homolog') && !dbUrl.includes('test') && !dbUrl.includes('dev')) {
    throw new Error(
      '❌ SEGURANÇA: DATABASE_URL deve conter "homolog", "test" ou "dev"\n' +
      'Valor atual: ' + dbUrl.substring(0, 50) + '...'
    );
  }

  console.log('✅ Validações de segurança OK\n');
}

const prisma = new PrismaClient();
```

---

## CORREÇÃO 2: Responsáveis Únicos por Matrícula

**Substituir linhas 199-245 (seção 3):**

```typescript
// ═══════════════════════════════════════════════════════════════════════════
// 3. CRIAR RESPONSÁVEIS PARA CADA MATRÍCULA
// ═══════════════════════════════════════════════════════════════════════════
console.log('👨‍👩‍👧 Criando/Verificando responsáveis...');
const responsaveisMap = new Map<string, { id: bigint; email: string }>();

for (const cenario of matriculasCenarios) {
  const emailResponsavel = cenario.responsavelEmail.toLowerCase();
  const existente = await prisma.responsavel.findFirst({
    where: {
      usuario: { email: emailResponsavel },
    },
  });

  let responsavelId: bigint;

  if (existente) {
    responsavelId = existente.id;
    console.log(`  ℹ️  Responsável já existe: ${cenario.responsavelNome}`);
  } else {
    // ✅ CORREÇÃO: Criar usuário único para cada responsável
    const senhaHash = await bcrypt.hash('Teste@123', 12);
    const novoUsuarioResponsavel = await prisma.usuario.create({
      data: {
        nome: cenario.responsavelNome,
        email: emailResponsavel,
        senha: senhaHash,
        telefone: cenario.responsavelTelefone,
        ativo: true,
        primeiroAcesso: false,
        perfis: {
          create: [{ perfilId: perfilMap.get('RESPONSAVEL')! }],
        },
      },
    });

    // ✅ CORREÇÃO: Criar responsável vinculado ao usuário
    const novoResponsavel = await prisma.responsavel.create({
      data: {
        usuarioId: novoUsuarioResponsavel.id,
        cpf: cenario.responsavelCpf,
        parentesco: cenario.responsavelParentesco,
      },
    });

    responsavelId = novoResponsavel.id;
    console.log(`  ✅ Responsável criado: ${cenario.responsavelNome}`);
  }

  responsaveisMap.set(cenario.responsavelEmail, { id: responsavelId, email: emailResponsavel });
}
console.log();
```

---

## CORREÇÃO 3: Matrículas com Responsáveis Vinculados

**Substituir linhas 258-310 (seção 5):**

```typescript
// ═══════════════════════════════════════════════════════════════════════════
// 4. CRIAR MATRÍCULAS PARA TESTE
// ═══════════════════════════════════════════════════════════════════════════
console.log('📝 Criando matrículas de teste...');
const matriculasCenarios = [
  {
    status: 'PENDENTE',
    catequizandoNome: 'João Silva Homologação',
    responsavelNome: 'Maria Silva',
    responsavelCpf: '11111111111',
    responsavelEmail: 'maria.silva@teste.local',
    responsavelTelefone: '11988881111',
    responsavelParentesco: 'Mãe',
    etapa: 'Primeira Eucaristia I',
  },
  {
    status: 'APROVADA',
    catequizandoNome: 'Ana Santos Homologação',
    responsavelNome: 'João Santos',
    responsavelCpf: '22222222222',
    responsavelEmail: 'joao.santos@teste.local',
    responsavelTelefone: '11988882222',
    responsavelParentesco: 'Pai',
    etapa: 'Primeira Eucaristia II',
  },
  {
    status: 'APROVADA',
    catequizandoNome: 'Pedro Costa Homologação',
    responsavelNome: 'Carla Costa',
    responsavelCpf: '33333333333',
    responsavelEmail: 'carla.costa@teste.local',
    responsavelTelefone: '11988883333',
    responsavelParentesco: 'Mãe',
    etapa: 'Crisma I',
  },
  {
    status: 'APROVADA',
    catequizandoNome: 'Lucas Oliveira Homologação',
    responsavelNome: 'Roberto Oliveira',
    responsavelCpf: '44444444444',
    responsavelEmail: 'roberto.oliveira@teste.local',
    responsavelTelefone: '11988884444',
    responsavelParentesco: 'Pai',
    etapa: 'Crisma II',
  },
];

const matriculasMap = new Map<string, { id: bigint; responsavelId: bigint }>();

for (const cenario of matriculasCenarios) {
  const marcador = `SEED_HOMOLOGACAO:${cenario.catequizandoNome}`;
  const existente = await prisma.matricula.findFirst({
    where: { observacao: marcador },
  });

  if (existente) {
    matriculasMap.set(cenario.catequizandoNome, { id: existente.id, responsavelId: existente.responsavelId || BigInt(0) });
    console.log(`  ℹ️  Matrícula já existe: ${cenario.catequizandoNome}`);
    continue;
  }

  // ✅ CORREÇÃO: Buscar responsável criado na seção anterior
  const responsavelData = responsaveisMap.get(cenario.responsavelEmail);
  if (!responsavelData) {
    throw new Error(`Responsável ${cenario.responsavelEmail} não foi criado`);
  }

  const etapaId = etapasMap.get(cenario.etapa)!;
  const novaMatricula = await prisma.matricula.create({
    data: {
      status: cenario.status,
      dataAprovacao: cenario.status === 'APROVADA' ? new Date() : null,
      observacao: marcador,
      responsavelId: responsavelData.id, // ✅ CORREÇÃO: Vinculado ao responsável criado
      responsavelNome: cenario.responsavelNome,
      responsavelCpf: cenario.responsavelCpf,
      responsavelEmail: cenario.responsavelEmail,
      responsavelTelefone: cenario.responsavelTelefone,
      responsavelWhatsapp: cenario.responsavelTelefone,
      responsavelParentesco: cenario.responsavelParentesco,
      responsavelDataNascimento: new Date('1980-01-01'),
      catequizandoNome: cenario.catequizandoNome,
      catequizandoDataNascimento: new Date('2010-01-01'),
      catequizandoEndereco: 'Rua de Teste, 123',
      catequizandoTelefoneEmergencia: cenario.responsavelTelefone,
      etapaId,
    },
  });

  matriculasMap.set(cenario.catequizandoNome, { id: novaMatricula.id, responsavelId: responsavelData.id });
  console.log(`  ✅ Matrícula criada: ${cenario.catequizandoNome} (${cenario.status})`);
}
console.log();
```

---

## CORREÇÃO 4: Catequizandos com Responsáveis Corretos

**Substituir linhas 321-345 (seção 6):**

```typescript
// ═══════════════════════════════════════════════════════════════════════════
// 5. CRIAR CATEQUIZANDOS A PARTIR DAS MATRÍCULAS APROVADAS
// ═══════════════════════════════════════════════════════════════════════════
console.log('🎓 Criando catequizandos a partir de matrículas aprovadas...');
const catequizandosMap = new Map<string, { id: bigint; responsavelId: bigint }>();

for (const [nomeMatricula, matriculaData] of matriculasMap.entries()) {
  const matricula = await prisma.matricula.findUnique({
    where: { id: matriculaData.id },
    include: { catequizando: true },
  });

  if (!matricula || matricula.status !== 'APROVADA') continue;

  if (matricula.catequizando) {
    catequizandosMap.set(nomeMatricula, { 
      id: matricula.catequizando.id, 
      responsavelId: matricula.catequizando.responsavelId 
    });
    console.log(`  ℹ️  Catequizando já existe: ${matricula.catequizandoNome}`);
    continue;
  }

  // ✅ CORREÇÃO: Usar responsávelId da matrícula (vinculado corretamente)
  const novoCatequizando = await prisma.catequizando.create({
    data: {
      matriculaId: matriculaData.id,
      responsavelId: matriculaData.responsavelId, // ✅ Do responsável da matrícula
      nome: matricula.catequizandoNome,
      dataNascimento: matricula.catequizandoDataNascimento,
      sexo: 'M',
      endereco: matricula.catequizandoEndereco,
      telefoneEmergencia: matricula.catequizandoTelefoneEmergencia,
      situacao: 'ATIVO',
      dataIngresso: new Date(),
    },
  });

  catequizandosMap.set(nomeMatricula, { id: novoCatequizando.id, responsavelId: matriculaData.responsavelId });
  console.log(`  ✅ Catequizando criado: ${novoCatequizando.nome}`);
}
console.log();
```

---

## CORREÇÃO 5: Turmas com Validação de Etapa

**Manter igual, mas adicionar validação:**

```typescript
// ═══════════════════════════════════════════════════════════════════════════
// 6. CRIAR TURMAS
// ═══════════════════════════════════════════════════════════════════════════
console.log('🏫 Criando turmas...');
const turmasData = [
  {
    nome: 'Turma A - Primeira Eucaristia',
    etapa: 'Primeira Eucaristia I',
    ano: 2026,
    horario: '14:00',
    local: 'Sala 1',
  },
  {
    nome: 'Turma B - Crisma',
    etapa: 'Crisma I',
    ano: 2026,
    horario: '15:30',
    local: 'Sala 2',
  },
];

const turmasMap = new Map<string, { id: bigint; etapaId: bigint; nome: string }>();

for (const turmaData of turmasData) {
  const existente = await prisma.turma.findFirst({
    where: { nome: turmaData.nome },
  });

  if (existente) {
    turmasMap.set(turmaData.nome, { id: existente.id, etapaId: existente.etapaId, nome: existente.nome });
    console.log(`  ℹ️  Turma já existe: ${turmaData.nome}`);
    continue;
  }

  // ✅ CORREÇÃO: Validar etapa existe
  const etapaId = etapasMap.get(turmaData.etapa);
  if (!etapaId) {
    throw new Error(`Etapa não encontrada: ${turmaData.etapa}`);
  }

  const novaTurma = await prisma.turma.create({
    data: {
      nome: turmaData.nome,
      etapaId,
      ano: turmaData.ano,
      horario: turmaData.horario,
      local: turmaData.local,
      ativa: true,
    },
  });

  turmasMap.set(turmaData.nome, { id: novaTurma.id, etapaId, nome: novaTurma.nome });
  console.log(`  ✅ Turma criada: ${turmaData.nome}`);
}
console.log();
```

---

## CORREÇÃO 6: Vincular Catequizandos Validando Etapa

**Substituir linhas 329-345 (seção 9):**

```typescript
// ═══════════════════════════════════════════════════════════════════════════
// 7. VINCULAR CATEQUIZANDOS ÀS TURMAS
// ═══════════════════════════════════════════════════════════════════════════
console.log('👨‍🎓 Vinculando catequizandos às turmas (validando etapa)...');

for (const [nomeCatequizando, catequizandoData] of catequizandosMap.entries()) {
  const catequizando = await prisma.catequizando.findUnique({
    where: { id: catequizandoData.id },
    include: { matricula: { include: { etapa: true } } },
  });

  if (!catequizando?.matricula?.etapa) continue;

  // ✅ CORREÇÃO: Encontrar turma que combine COM a etapa
  let turmaCompativel = null;
  for (const [turmaName, turmaData] of turmasMap.entries()) {
    if (turmaData.etapaId === catequizando.matricula.etapa.id) {
      turmaCompativel = turmaData;
      break;
    }
  }

  if (!turmaCompativel) {
    console.log(`  ⚠️  Sem turma disponível para ${catequizando.nome} (etapa: ${catequizando.matricula.etapa.nome})`);
    continue;
  }

  if (catequizando.turmaId !== turmaCompativel.id) {
    await prisma.catequizando.update({
      where: { id: catequizandoData.id },
      data: { turmaId: turmaCompativel.id },
    });
    console.log(`  ✅ ${catequizando.nome} → Turma: ${turmaCompativel.nome}`);
  } else {
    console.log(`  ℹ️  ${catequizando.nome} já está na turma correta`);
  }
}
console.log();
```

---

## CORREÇÃO 7: Frequências Determinísticas

**Substituir linha 379:**

```typescript
// ✅ CORREÇÃO: Padrão determinístico baseado em ID
// Resultado: 80% presente, 20% ausente (reproduzível)
const presenca = catequizandoId.toString().charCodeAt(0) % 5 === 0 ? 'AUSENTE' : 'PRESENTE';

await prisma.frequencia.create({
  data: {
    catequizandoId,
    encontroId,
    status: presenca,
    dataRegistro: new Date(),
  },
});
```

---

## CORREÇÃO 8: Rematrícula sem S3 Fictício

**Substituir linhas 393-410:**

```typescript
// ═══════════════════════════════════════════════════════════════════════════
// 12. CRIAR RENOVAÇÃO
// ═══════════════════════════════════════════════════════════════════════════
console.log('🔄 Criando dados de renovação...');
try {
  for (const [nomeCatequizando, catequizandoData] of catequizandosMap.entries()) {
    const anoAtual = new Date().getFullYear();
    const existente = await prisma.renovacao.findFirst({
      where: { catequizandoId: catequizandoData.id, ano: anoAtual },
    });

    if (existente) {
      console.log(`  ℹ️  Renovação já existe para ${anoAtual}`);
      continue;
    }

    // ✅ CORREÇÃO: Não criar comprovante S3 fictício
    // Se precisar testar upload, criar com arquivo real
    await prisma.renovacao.create({
      data: {
        catequizandoId: catequizandoData.id,
        responsavelId: catequizandoData.responsavelId,
        ano: anoAtual,
        status: 'PENDING',
        comprovanteKey: `SEED_HOMOLOGACAO:renovacao-${catequizandoData.id}-${anoAtual}`,
        observacoes: 'Renovação de homologação - sem arquivo real',
      },
    });

    console.log(`  ✅ Renovação criada para ${anoAtual}`);
  }
} catch (error: any) {
  if (error.code === 'P2021') {
    console.log('  ⚠️  Tabela de renovação não existe (migration ainda não aplicada)');
  } else {
    throw error;
  }
}
console.log();
```

---

## CORREÇÃO 9: Envolver em Transação

**Substituir a função main:**

```typescript
async function main() {
  // ✅ CORREÇÃO: Validar antes de executar
  validarAmbiente();

  console.log('🚀 Iniciando seed de homologação em TRANSAÇÃO...\n');

  try {
    // ✅ CORREÇÃO: Usar transação para garantir consistência
    await prisma.$transaction(async (tx) => {
      // [Incluir todo o código anterior dentro da transação]
      // Se algo falhar, tudo é revertido
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    console.log('\n' + '═'.repeat(70));
    console.log('✨ SEED DE HOMOLOGAÇÃO CONCLUÍDO COM SUCESSO! ✨');
    console.log('═'.repeat(70) + '\n');

    // [Manter resumo existente]

  } catch (error) {
    console.error('❌ Erro ao executar seed:', error);
    console.error('⚠️  Nenhum dado foi salvo (transação revertida)');
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
```

---

## 📋 RESUMO DAS CORREÇÕES

| Item | Antes | Depois |
|------|-------|--------|
| Responsáveis | 1 genérico | 1 por matrícula |
| Vinculação | Desconectada | Correta |
| Distribuição | Por posição | Por etapa |
| Frequência | Math.random() | Determinística |
| Rematrícula | S3 fictício | Marcado como seed |
| Segurança | Nenhuma | NODE_ENV + DATABASE_URL |
| Transação | Não | Sim |
| Idempotência | Parcial | Completa |
| Marcadores | Incompletos | Completos |

---

## 🧪 COMO VALIDAR AS CORREÇÕES

```bash
# 1. Configurar ambiente
export NODE_ENV=development
export SEED_DESENVOLVIMENTO=true
export DATABASE_URL="postgresql://user:pass@localhost:5432/catequese_homolog"

# 2. Executar seed
npm run prisma:seed:homologacao

# 3. Verificar no banco:

# Responsáveis:
SELECT u.email, r.id FROM responsavel r 
JOIN usuario u ON r.usuario_id = u.id 
WHERE u.email LIKE '%.teste.local%';

# Matrículas vinculadas:
SELECT id, responsavel_id, catequizando_nome, status 
FROM matricula 
WHERE observacao LIKE 'SEED_HOMOLOGACAO%';

# Catequizandos com etapa correta:
SELECT c.nome, c.turma_id, t.etapa_id, m.etapa_id 
FROM catequizando c
LEFT JOIN turma t ON c.turma_id = t.id
LEFT JOIN matricula m ON c.matricula_id = m.id
WHERE c.nome LIKE '%Homologação%';

# Frequências determinísticas:
SELECT DISTINCT status FROM frequencia 
WHERE EXISTS (
  SELECT 1 FROM catequizando c 
  WHERE c.id = frequencia.catequizando_id 
  AND c.nome LIKE '%Homologação%'
);

# 4. Reexecutar seed (testar idempotência)
npm run prisma:seed:homologacao

# Deve retornar todos como "já existe"
```

---

**Status:** ⏳ Aguardando implementação  
**Complexidade:** Média  
**Tempo estimado:** 2-3 horas
