# Sprint 2 - Frequência: Guia de Integração Completo

## 📋 Resumo de Implementação

Sprint 2 implementa o módulo completo de **Frequência** (Attendance Tracking) permitindo que catequistas registrem presença, coordenadores gerenciem frequências por turma, e responsáveis acompanhem histórico do filho.

**Status:** ✅ Implementação Completa

## 🏗️ Arquitetura Implementada

### Backend (`/src/modules/frequencia/`)

```
frequencia/
├── frequencia.controller.ts    (5 endpoints REST)
├── frequencia.service.ts       (5 métodos de negócio)
├── frequencia.module.ts        (DI + Prisma)
├── dto/
│   └── frequencia.dto.ts       (3 DTOs + enums)
├── frequencia.service.spec.ts  (10+ testes)
└── frequencia.controller.spec.ts (5+ testes)
```

### Frontend (`/src/components/frequencia/` + `/src/pages/*/frequencia/`)

```
components/frequencia/
├── FrequenciaForm.tsx          (Registrar presença)
├── FrequenciaTable.tsx         (Listar registros)
├── FrequenciaStats.tsx         (Estatísticas + gráficos)
├── FrequenciaFilters.tsx       (Filtros + busca)
└── index.ts                    (Exports)

pages/
├── catequista/frequencia/
│   └── RegistrarFrequencia.tsx
├── coordenador/frequencia/
│   └── AnalisarFrequencia.tsx
└── responsavel/frequencia/
    └── HistoricoFrequencia.tsx

hooks/
└── useFrequencia.ts            (5 métodos + estado)
```

## 📡 Endpoints API

Baseado em `/api/frequencia`

### 1. **GET /frequencia/encontros**
- **Acesso:** CATEQUISTA
- **Query Params:** 
  - `turmaId?` (string)
  - `limit?` (number, default: 20)
  - `offset?` (number, default: 0)
- **Response:** `Encontro[]`
- **Função:** Listar encontros disponíveis para registrar frequência

```ts
interface Encontro {
  id: string;
  dataEncontro: Date;
  conteudo?: string;
  turmaId: string;
  turmaNome: string;
}
```

### 2. **POST /frequencia/registrar**
- **Acesso:** CATEQUISTA
- **Body:** `RegistrarFrequenciaDto`
- **Response:** `{ message: string; count: number }`
- **Função:** Registrar presença de múltiplos catequizandos

```ts
interface RegistrarFrequenciaDto {
  encontroId: string;
  presencas: Array<{
    catequizandoId: string;
    status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
  }>;
}
```

### 3. **GET /frequencia/turma/:turmaId**
- **Acesso:** COORDENADOR, ADMINISTRADOR
- **Query Params:**
  - `limit?` (number, default: 20)
  - `offset?` (number, default: 0)
- **Response:** `Frequencia[]`
- **Função:** Listar frequências de uma turma

### 4. **GET /frequencia/catequizando/:catequizandoId**
- **Acesso:** COORDENADOR, ADMINISTRADOR, RESPONSAVEL
- **Query Params:**
  - `turmaId?` (string)
  - `limit?` (number, default: 20)
  - `offset?` (number, default: 0)
- **Response:** `Frequencia[]`
- **Função:** Listar frequências de um catequizando
- **Regra:** RESPONSAVEL só vê seus próprios filhos

### 5. **PATCH /frequencia/:frequenciaId**
- **Acesso:** CATEQUISTA, COORDENADOR, ADMINISTRADOR
- **Body:** `AtualizarFrequenciaDto`
- **Response:** `Frequencia`
- **Função:** Atualizar status e criar justificativa

```ts
interface AtualizarFrequenciaDto {
  status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
  motivo?: string;
}
```

## 🔐 Regras de Permissão

| Endpoint | ADMIN | COORDENADOR | CATEQUISTA | RESPONSÁVEL |
|----------|-------|-------------|-----------|------------|
| `/encontros` | ✓ Todos | ✓ Todos | ✓ Suas | ✗ |
| `/registrar` | ✓ | ✗ | ✓ | ✗ |
| `/turma/:id` | ✓ | ✓ Suas | ✗ | ✗ |
| `/catequizando/:id` | ✓ | ✓ | ✗ | ✓ Seus |
| `PATCH /:id` | ✓ | ✓ | ✓ | ✗ |

## 🎨 Componentes Frontend

### **FrequenciaForm**
Formulário para marcar presença de catequizandos

```tsx
<FrequenciaForm
  encontroId="enc-1"
  catequizandos={[{ id: 'cq-1', nome: 'João' }]}
  onSubmit={async (presencas) => { /* POST /frequencia/registrar */ }}
  onCancel={() => {}}
  loading={false}
/>
```

**Features:**
- Seleção de status (Presente/Ausente/Justificado)
- Marcar todos presentes/ausentes
- Resumo de contagem
- Validação obrigatória

### **FrequenciaTable**
Tabela de registros de frequência

```tsx
<FrequenciaTable
  frequencias={frequencias}
  loading={false}
  onEdit={(freq) => {}}
  sortBy="data"
  filterStatus="TODOS"
/>
```

**Features:**
- Sorting por: Catequizando, Status, Data
- Filtering por status
- Cores de status (verde/vermelho/amarelo)
- Paginação

### **FrequenciaStats**
Estatísticas e gráficos

```tsx
<FrequenciaStats
  stats={{
    totalAulas: 10,
    totalPresentes: 8,
    totalAusentes: 1,
    totalJustificados: 1,
    percentualPresenca: 80,
    percentualFaltas: 10,
    percentualJustificados: 10,
  }}
  titulo="Estatísticas"
  showChart={true}
/>
```

**Features:**
- Cards com métricas
- Gráfico de barras Recharts
- Cores baseadas em percentual
- Responsivo

### **FrequenciaFilters**
Painel de filtros

```tsx
<FrequenciaFilters
  turmas={turmas}
  onFilterChange={(filters) => {}}
  showTurmaFilter={true}
  showStatusFilter={true}
  showDateFilter={true}
/>
```

## 📄 Páginas

### **1. Catequista - Registrar Frequência**
Caminho: `/catequista/frequencia/registrar`

**Fluxo:**
1. Seleciona Turma
2. Seleciona Encontro
3. Marca Presença
4. Submete

**Features:**
- Carrega turmas do catequista
- Carrega encontros de cada turma
- Carrega catequizandos da turma
- Validação completa

### **2. Coordenador - Analisar Frequência**
Caminho: `/coordenador/frequencia/analisar`

**Fluxo:**
1. Seleciona Turma
2. Aplica filtros (status, data)
3. Visualiza tabela com sorting
4. Vê estatísticas

**Features:**
- Acesso a todas as turmas
- Filtros por status
- Gráficos de estatísticas
- Sorting dinâmico

### **3. Responsável - Histórico Frequência**
Caminho: `/responsavel/frequencia/historico`

**Fluxo:**
1. Seleciona Filho
2. Visualiza histórico completo
3. Vê percentual de presença

**Features:**
- Acesso apenas aos filhos
- Timeline de registros
- Destaque de faltas
- Percentual legível

## 🎣 Hook Custom: `useFrequencia`

```ts
const {
  loading,
  error,
  encontros,
  frequencias,
  listarEncontros,
  registrarFrequencia,
  listarFrequenciaTurma,
  listarFrequenciaCatequizando,
  atualizarFrequencia,
} = useFrequencia({ apiUrl: '/api/frequencia' });
```

**Métodos:**
- `listarEncontros(turmaId?, limit, offset)` → Encontro[]
- `registrarFrequencia(encontroId, presencas)` → void (throws)
- `listarFrequenciaTurma(turmaId, limit, offset)` → Frequencia[]
- `listarFrequenciaCatequizando(catequizandoId, turmaId?, limit, offset)` → Frequencia[]
- `atualizarFrequencia(id, status, motivo?)` → Frequencia

## 🧪 Testes

### Backend (20+ testes)

**FrequenciaService.spec.ts:**
- ✓ listarEncontros - acesso catequista
- ✓ listarEncontros - acesso coordenador
- ✓ listarEncontros - permissão negada
- ✓ registrarFrequencia - múltiplos registros
- ✓ registrarFrequencia - encontro não existe
- ✓ listarFrequenciaTurma - coordenador
- ✓ listarFrequenciaTurma - permissão negada
- ✓ atualizarFrequencia - atualizar status
- ✓ atualizarFrequencia - criar justificativa
- ✓ atualizarFrequencia - não encontrado
- ✓ permissões - ADMINISTRADOR acesso total
- ✓ permissões - COORDENADOR limitado
- ✓ permissões - CATEQUISTA restrito

**FrequenciaController.spec.ts:**
- ✓ listarEncontros - parâmetros
- ✓ registrarFrequencia - dados válidos
- ✓ listarFrequenciaTurma - coordenador
- ✓ listarFrequenciaCatequizando - responsável
- ✓ atualizarFrequencia - atualização
- ✓ autorização por role

## 📦 Dependências

**Backend:**
- `@nestjs/common` - Framework
- `@nestjs/swagger` - Documentação API
- `@prisma/client` - ORM
- `class-validator` - Validação DTO
- `class-transformer` - Transform DTO

**Frontend:**
- `react` - UI Framework
- `recharts` - Gráficos
- `lucide-react` - Ícones
- `shadcn/ui` - Componentes

## 🔄 Fluxo de Dados Completo

### Registrar Frequência (Catequista)
```
1. GET /frequencia/encontros?turmaId=X
   ├─ Verifica vinculação catequista-turma
   ├─ Retorna encontros da turma
   └─ Componente: FrequenciaForm carrega catequizandos

2. POST /frequencia/registrar
   ├─ Recebe presencas de múltiplos catequizandos
   ├─ Valida encontro existe
   ├─ Verifica vinculação catequista-turma
   ├─ Faz UPSERT de cada frequencia (atomic)
   └─ Retorna { message, count }
```

### Consultar Frequência (Coordenador/Responsável)
```
1. GET /frequencia/turma/:turmaId OU /frequencia/catequizando/:id
   ├─ Verifica permissão do usuário
   ├─ Aplica filtros opcionais
   ├─ Pagina resultados
   └─ Retorna array com histórico completo

2. Frontend calcula:
   ├─ Totais (presentes, ausentes, justificados)
   ├─ Percentuais
   └─ Renderiza gráficos
```

### Atualizar Justificativa
```
1. PATCH /frequencia/:frequenciaId
   ├─ Verifica permissão do usuário
   ├─ Atualiza status
   ├─ Se JUSTIFICADO + motivo:
   │  └─ Cria registro de Justificativa
   └─ Retorna frequencia atualizada
```

## 🚀 Como Usar

### 1. Backend - Inicializar

```bash
# Já foi adicionado ao app.module.ts
# Apenas rode os testes
npm run test -- frequencia
```

### 2. Frontend - Integrar Rotas

Adicione ao `AppRoutes.tsx`:

```tsx
{
  path: '/catequista/frequencia/registrar',
  element: <RequireRole roles={['CATEQUISTA']}><RegistrarFrequenciaPage /></RequireRole>,
},
{
  path: '/coordenador/frequencia/analisar',
  element: <RequireRole roles={['COORDENADOR', 'ADMINISTRADOR']}><AnalisarFrequenciaPage /></RequireRole>,
},
{
  path: '/responsavel/frequencia/historico',
  element: <RequireRole roles={['RESPONSAVEL']}><HistoricoFrequenciaPage /></RequireRole>,
},
```

### 3. Frontend - Integrar Nav

Adicione ao `sidebarNavItems.ts`:

```ts
{
  title: 'Frequência',
  roles: ['CATEQUISTA', 'COORDENADOR', 'ADMINISTRADOR', 'RESPONSAVEL'],
  items: [
    {
      title: 'Registrar',
      href: '/catequista/frequencia/registrar',
      roles: ['CATEQUISTA'],
    },
    {
      title: 'Analisar',
      href: '/coordenador/frequencia/analisar',
      roles: ['COORDENADOR', 'ADMINISTRADOR'],
    },
    {
      title: 'Histórico',
      href: '/responsavel/frequencia/historico',
      roles: ['RESPONSAVEL'],
    },
  ],
},
```

## ✅ Checklist de Validação

- [x] Backend: Endpoints criados (5)
- [x] Backend: Service implementado (5 métodos)
- [x] Backend: DTOs criados (3)
- [x] Backend: Permissões validadas
- [x] Backend: Testes (20+)
- [x] Backend: Integrado ao app.module
- [x] Frontend: Componentes criados (4)
- [x] Frontend: Hook criado (useFrequencia)
- [x] Frontend: Páginas criadas (3)
- [x] Frontend: Validações implementadas
- [ ] Frontend: Rotas integradas (manual)
- [ ] Frontend: Nav integrada (manual)
- [ ] E2E: Testes de fluxo completo
- [ ] Docs: API documentada (Swagger)

## 📊 Métricas

| Métrica | Valor |
|---------|-------|
| Arquivos Criados | 15 |
| Linhas de Código | ~2800 |
| Testes Unitários | 20+ |
| Endpoints API | 5 |
| Componentes React | 4 |
| Páginas Implementadas | 3 |
| Cobertura Esperada | >80% |

## 🔧 Troubleshooting

**Q: Erro "FrequenciaModule not found"**
A: Execute `npm run build` no backend para compilar

**Q: 403 Forbidden ao acessar endpoints**
A: Verifique permissões de usuário via JWT token

**Q: Encontros vazios para catequista**
A: Verifique se existe `TurmaCatequista` e `EncontroCatequetico` no banco

**Q: Gráficos não aparecem**
A: Instale `recharts`: `npm install recharts`

## 📝 Notas Importantes

1. **Schema Existente:** Utiliza tabelas já existentes (Frequencia, Justificativa, EncontroCatequetico)
2. **Sem Migrations:** Nenhuma migration foi criada (reutiliza schema atual)
3. **Atomic Operations:** Registrar múltiplas frequências usa $transaction para consistência
4. **Permissões Dinâmicas:** Baseadas em roles + relacionamentos no banco (TurmaCatequista, etc)
5. **Frontend Desacoplado:** Componentes reutilizáveis podem ser usados em outras páginas

## 🎯 Próximos Passos

1. Integrar rotas no frontend
2. Integrar nav items
3. Executar testes E2E
4. Deploy para staging
5. Validar com catequistas reais
6. Cobertura de edge cases
7. Documentação do usuário

---

**Versão:** 1.0.0  
**Data:** 2024-12-09  
**Status:** Pronto para Integração ✅
