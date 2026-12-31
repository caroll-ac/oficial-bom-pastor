# Catequese Bom Pastor

Plataforma web para a gestão da catequese paroquial: matrículas e rematrículas, catequizandos e turmas, encontros, frequência, conteúdos catequéticos, cronograma de eventos e comunicação entre a paróquia e as famílias.

O projeto substitui fichas, planilhas e grupos de mensagens por um sistema único, com controle de acesso por perfil e rastreabilidade das decisões da coordenação.

## Perfis de acesso

Um usuário pode ter mais de um perfil. A autorização é sempre calculada no backend, a partir dos perfis atuais do usuário no banco.

| Perfil | Responsabilidades principais |
| --- | --- |
| Responsável | Solicita matrícula e rematrícula, acompanha filhos, frequência, encontros, documentos e eventos; troca mensagens com a catequese. |
| Catequista | Consulta as turmas e os conteúdos liberados para ele, cria encontros, registra a chamada, acessa materiais e responde mensagens. |
| Secretaria | Confere documentos, emite pareceres de matrícula, consulta catequizandos e acompanha rematrículas. |
| Coordenador | Administra a operação catequética: turmas, vínculos de catequistas e catequizandos, correção de etapa, conteúdos, encontros, frequência, eventos de turma, decisões de matrícula e rematrícula, alertas de frequência. |
| Administrador | Tudo o que o Coordenador faz e, de forma exclusiva: usuários e perfis, cadastro de catequistas, exclusões, período de rematrícula, eventos gerais e configurações administrativas. |

A matriz detalhada está em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## Tecnologias

- **Backend:** Node.js, NestJS, TypeScript, Prisma ORM 5, PostgreSQL, autenticação JWT, e-mail via SMTP, armazenamento de objetos compatível com S3.
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, React Query, React Hook Form e Zod.
- **Infraestrutura de desenvolvimento:** Docker Compose (PostgreSQL, MinIO e pgAdmin).

## Estrutura do repositório

```text
oficial-bom-pastor/
├── catequese-bom-pastor-back/    API NestJS, schema Prisma, migrations, seeds e testes
├── catequese-bom-pastor-front/   Aplicação React (SPA)
└── docs/                         Arquitetura, operação e histórico de mudanças
```

## Início rápido

Pré-requisitos: Node.js 18+ (LTS), PostgreSQL 14+ (ou Docker) e Git.

```bash
# Backend
cd catequese-bom-pastor-back
npm install
cp .env.example .env          # ajuste DATABASE_URL, segredos JWT, SMTP e S3
npm run prisma:deploy         # aplica as migrations existentes
npm run start:dev             # http://localhost:3000  (Swagger em /api/docs)

# Frontend (outro terminal)
cd catequese-bom-pastor-front
npm install
npm run dev                   # http://localhost:5173
```

Seeds, testes, migrations e implantação estão descritos em [docs/OPERACAO.md](docs/OPERACAO.md). Os seeds só rodam em bancos de desenvolvimento ou homologação, nunca no banco principal.

## Qualidade

- Backend: `npm test` (unitários), `npm run test:e2e` (exige banco de testes), `npm run lint` e `npm run build`.
- Frontend: `npm run lint` e `npm run build` (executa o type-check).
- Regras de negócio sensíveis (permissões, frequência, matrícula) têm testes automatizados próprios.

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Autorização, perfis e permissões, regras de frequência, vínculo catequizando-turma e decisões de projeto em andamento. |
| [docs/OPERACAO.md](docs/OPERACAO.md) | Ambiente, variáveis, migrations, seeds, testes, homologação e solução de problemas. |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | Histórico de mudanças por entrega. |
| [catequese-bom-pastor-back/README.md](catequese-bom-pastor-back/README.md) | Referência da API (autenticação, matrícula, rematrícula, áreas por perfil). |
| [catequese-bom-pastor-front/README.md](catequese-bom-pastor-front/README.md) | Organização e convenções do frontend. |

## Licença

MIT
