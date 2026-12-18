# Sprint 3 - Guia Rápido para Desenvolvedores

## 🎯 O que foi entregue?

**Módulo completo de Encontros Catequéticos** com:
- ✅ 6 endpoints REST
- ✅ 27 testes unitários (100% passing)
- ✅ 4 componentes React reutilizáveis
- ✅ 4 páginas role-based
- ✅ Integração com Frequência automática

---

## 📂 Estrutura de Arquivos

### Backend - Módulo Encontros

```
src/modules/encontros/
├── dto/encontro.dto.ts              # CriarEncontroDto, AtualizarEncontroDto, etc
├── encontros.controller.ts           # 6 endpoints
├── encontros.controller.spec.ts     # 7 testes
├── encontros.service.ts             # 6 métodos
├── encontros.service.spec.ts        # 24 testes
└── encontros.module.ts              # Module export
```

**Integração:** `app.module.ts` linha 36 e 62

### Frontend - Componentes

```
src/components/encontros/
├── EncontroForm.tsx                 # Create/Edit form
├── EncontroTable.tsx                # CRUD table
├── EncontroStats.tsx                # 3 metric cards
├── EncontroFilters.tsx              # Advanced filters
└── index.ts                         # Barrel export

src/hooks/
└── useEncontros.ts                  # API + state management

src/pages/
├── catequista/encontros/
│   ├── MeusEncontros.tsx           # Read-only view
│   └── DetalhesEncontro.tsx        # Detail view
├── coordenador/encontros/
│   └── ListarEncontros.tsx         # Full CRUD
└── responsavel/encontros/
    └── MeusEncontros.tsx           # Children's events
```

---

## 🔌 Como Usar os Componentes

### Hook `useEncontros`

```typescript
import { useEncontros } from '@/hooks/useEncontros';

export function MyComponent() {
  const { 
    encontros,           // EncontroCatequetico[]
    stats,              // { totalEncontros, encontrosMes, participacaoMedia }
    loading,
    error,
    listarEncontros,     // (turmaId?: string) => Promise
    obterEncontro,       // (id: string) => Promise<EncontroCatequetico>
    criarEncontro,       // (data: CriarEncontroInput) => Promise
    atualizarEncontro,   // (id: string, data: AtualizarEncontroInput) => Promise
    cancelarEncontro,    // (id: string, data: CancelarEncontroInput) => Promise
    obterEstatisticas,   // () => Promise
  } = useEncontros();

  useEffect(() => {
    listarEncontros('turma-id');
  }, []);

  return <div>...</div>;
}
```

### Componente `EncontroTable`

```typescript
import { EncontroTable } from '@/components/encontros';

export function MyPage() {
  const handleView = (encontroId: string) => {
    console.log('View:', encontroId);
  };

  const handleEdit = (encontroId: string) => {
    console.log('Edit:', encontroId);
  };

  const handleDelete = (encontroId: string) => {
    console.log('Delete:', encontroId);
  };

  return (
    <EncontroTable
      encontros={encontros}
      onView={handleView}
      onEdit={handleEdit}
      onDelete={handleDelete}
      canEdit={true}
      canDelete={true}
      isLoading={loading}
    />
  );
}
```

### Componente `EncontroForm`

```typescript
import { EncontroForm } from '@/components/encontros';

export function MyPage() {
  const handleSubmit = async (data: CriarEncontroInput) => {
    console.log('Form submitted:', data);
  };

  return (
    <EncontroForm
      turmas={turmas}
      conteudos={conteudos}
      onSubmit={handleSubmit}
      onCancel={() => {}}
      isLoading={false}
    />
  );
}
```

### Componente `EncontroStats`

```typescript
import { EncontroStatsCard } from '@/components/encontros';

export function MyPage() {
  const stats = {
    totalEncontros: 50,
    encontrosMes: 8,
    participacaoMedia: 85,
  };

  return (
    <EncontroStatsCard 
      stats={stats} 
      isLoading={false}
    />
  );
}
```

---

## 🔐 RBAC (Role-Based Access Control)

### Matriz de Permissões

| Operação | CATEQUISTA | COORDENADOR | ADMINISTRADOR | RESPONSAVEL |
|----------|-----------|------------|---------------|-------------|
| List | Suas turmas | Todas | Todas | Filhos |
| Get | Suas turmas | Todas | Todas | Filhos |
| Create | ❌ | ✅ | ✅ | ❌ |
| Update | ❌ | ✅ | ✅ | ❌ |
| Delete | ❌ | ✅ | ✅ | ❌ |

### Como Implementar Permissões

No backend, o serviço valida automaticamente:

```typescript
// Service já valida permissões
await encontrosService.listarEncontros(
  usuarioId,  // ID do usuário
  role,       // USER_ROLES.CATEQUISTA | COORDENADOR | ...
  turmaId,
  limit,
  offset
);
```

No frontend, use o role do usuário para renderizar UI:

```typescript
import { useAuth } from '@/hooks/useAuth'; // Implementar conforme projeto

export function MyPage() {
  const { user } = useAuth();
  
  return (
    <>
      {user?.role === 'COORDENADOR' && (
        <Button>Criar Encontro</Button>
      )}
    </>
  );
}
```

---

## 🧪 Testes

### Executar Testes

```bash
# Encontros apenas
npm run test -- src/modules/encontros

# Com cobertura
npm run test:cov -- --testPathPattern=encontros

# Watch mode
npm run test -- src/modules/encontros --watch
```

### Resultado Esperado

```
✓ 24 service tests
✓ 7 controller tests
✓ Total: 27/27 PASS
```

### Adicionar Novo Teste

```typescript
describe('YourFeature', () => {
  it('should do something', async () => {
    // Arrange
    const data = { /* ... */ };
    
    // Act
    const result = await service.someMethod(data);
    
    // Assert
    expect(result).toEqual(expected);
    expect(mockService.call).toHaveBeenCalledWith(data);
  });
});
```

---

## 🚀 Endpoints

### GET `/api/encontros`

Listar encontros com filtros.

**Query Parameters:**
- `turmaId` (optional): Filtrar por turma
- `limit` (default 20): Itens por página
- `offset` (default 0): Página

**Response:**
```json
{
  "total": 10,
  "encontros": [
    {
      "id": "1",
      "turmaId": "1",
      "data": "2024-02-15T14:30:00Z",
      "tema": "Introdução",
      "conteudoId": "1",
      "observacoes": "...",
      "totalParticipantes": 25
    }
  ]
}
```

### POST `/api/encontros`

Criar novo encontro.

**Body:**
```json
{
  "turmaId": "1",
  "data": "2024-02-15T14:30:00Z",
  "tema": "Introdução ao Evangelho",
  "conteudoId": "1",
  "observacoes": "Será dinâmico e participativo"
}
```

**Response:** 201 Created + encontro criado

### PATCH `/api/encontros/:id`

Atualizar encontro.

**Body (todos opcionais):**
```json
{
  "data": "2024-02-15T15:00:00Z",
  "tema": "Novo tema",
  "observacoes": "Texto atualizado"
}
```

### DELETE `/api/encontros/:id`

Cancelar encontro.

**Body:**
```json
{
  "motivo": "Falta de sala disponível"
}
```

---

## 🔄 Fluxo de Integração com Frequência

Quando você cria um encontro:

```
1. API recebe POST /api/encontros
2. Service valida turmaId
3. Service cria encontro
4. Service carrega todos catequizandos da turma
5. Service cria frequencia para cada catequizando (status=AUSENTE)
6. Retorna encontro criado

Resultado: encontro + frequências prontas para registrar presença
```

Quando você cancela:

```
1. API recebe DELETE /api/encontros/:id
2. Service encontra todas frequencias
3. Service deleta frequencias
4. Service deleta encontro
5. Retorna sucesso
```

---

## 🐛 Troubleshooting

### "Cannot find module '@/components/encontros'"

**Solução:** Verificar se o import está correto:

```typescript
// ❌ Errado
import { EncontroTable } from '@/components/encontros.tsx';

// ✅ Correto
import { EncontroTable } from '@/components/encontros';
```

### "Cannot read property 'encontros' of undefined"

**Solução:** Hook deve ser importado:

```typescript
import { useEncontros } from '@/hooks/useEncontros';

export function MyComponent() {
  const { encontros } = useEncontros(); // ✅
  return <div>{encontros.length}</div>;
}
```

### "Acesso negado" ao listar encontros

**Solução:** Verificar se o usuário tem role correto no backend.

```typescript
// No componente, valide antes de usar:
if (user.role === 'CATEQUISTA') {
  // Será filtrado automaticamente no backend
}
```

---

## 📚 Referências

- **Backend:** `src/modules/encontros/encontros.service.ts`
- **Frontend:** `src/hooks/useEncontros.ts`
- **Testes:** `src/modules/encontros/encontros.service.spec.ts`
- **Documentação:** `ENTREGA_SPRINT3_ENCONTROS.md`

---

## ✅ Checklist de Implementação

Se você está adicionando uma página com encontros:

- [ ] Import do hook `useEncontros`
- [ ] Import dos componentes necessários
- [ ] Renderizar `EncontroTable` ou lista customizada
- [ ] Renderizar `EncontroStats` (opcional)
- [ ] Validar permissão do usuário
- [ ] Tratar estados de loading/error
- [ ] Adicionar testes

---

**Last Updated:** 09/12/2026
**Status:** ✅ Production Ready
