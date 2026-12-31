# Catequese Bom Pastor — Frontend

Aplicação web (SPA) em React para Responsáveis, Catequistas, Secretaria, Coordenação e Administração. Consome a API descrita em [`../catequese-bom-pastor-back/README.md`](../catequese-bom-pastor-back/README.md).

## Tecnologias

React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix), React Router 6, React Query, React Hook Form + Zod, Axios, date-fns e Sonner.

## Execução

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check (tsc -b) e build de produção
npm run lint
```

Variável de ambiente (arquivo `.env`):

- `VITE_API_URL`: URL base da API. Sem ela, usa `http://localhost:3000` em desenvolvimento e a origem atual em produção.

## Organização

```text
src/
├── components/   Componentes compartilhados (auth, layout, ui, e blocos de domínio: encontros, frequencia, matriculas, turmas)
├── pages/        Telas agrupadas por área: public, responsavel, catequista, secretaria, coordenador, admin e shared
├── routes/       Definição das rotas e proteção por perfil (AppRoutes.tsx)
├── contexts/     Autenticação (AuthContext)
├── hooks/        Hooks de dados (frequência, encontros, etc.)
└── lib/          Cliente da API (api.ts), rotas por perfil, itens do menu e utilitários de domínio
```

## Convenções

- **Menu e perfil:** o menu lateral vem de `navItemsPorPerfil(role)` em `lib/sidebarNavItems.ts`; todas as telas administrativas usam `DashboardShell`.
- **Estados de tela:** `LoadingState`, `ErrorState`, `EmptyState`, `SuccessState` e `StatCard` (`components/layout/PageStates`) padronizam carregamento, erro e confirmação.
- **Telas compartilhadas por perfil:** Catequizandos, Eventos, Turmas e Configurações de frequência são uma única implementação reutilizada por Administrador, Coordenador e (quando aplicável) Secretaria; o prefixo da rota define o contexto (`/admin`, `/coordenador`, `/secretaria`).
- **Permissões:** a interface esconde ações indisponíveis, mas a autorização real é do backend. Nunca dependa apenas do frontend.
- **Chamadas à API:** use sempre o helper de `lib/api.ts` (`api.get/post/put/patch/delete`), que anexa o token e renova a sessão. IDs trafegam como strings.
- **Perfis múltiplos:** o login informa a lista de perfis; a interface usa um único perfil de navegação por sessão.
- **Estilo:** Tailwind CSS com componentes shadcn/ui; layouts responsivos pelos breakpoints do Tailwind.
