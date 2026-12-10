# GitHub — MVP de visibilidade técnica Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar visibilidade técnica imediata e autorizada de repositórios e pull requests, usando somente o GitHub App já existente, sem armazenar histórico novo nem automatizar acompanhamento pedagógico.

**Architecture:** O MVP será uma camada de consulta sob demanda: serviços do recurso `projects` autorizam o contexto acadêmico, consultam o GitHub App com concorrência limitada e devolvem resumos normalizados com cobertura explícita. O frontend busca dados em lote para a lista institucional e em endpoints específicos para Meu Projeto, detalhes do projeto e Home do aluno. O contrato atual de projeto deixa de disparar chamadas GitHub por card; os dados técnicos passam a vir exclusivamente da camada GitHub dedicada.

**Tech Stack:** NestJS 11, TypeScript, Drizzle/PostgreSQL, Axios, Vitest; React 19, Vite, React Router, SWR, Zustand, shadcn/Tailwind.

**Spec:** `docs/superpowers/specs/github-00-especificacao.md`; stories `docs/stories/github-01-epico.md` e plano funcional `docs/stories/github-01-mvp-visibilidade.md`.

## Global Constraints

- Reutilizar o GitHub App privado, `GitHubAppService`, token de instalação em memória, OAuth/PKCE de vínculo e mapeamentos `githubUserId`/`githubRepositoryId` existentes.
- Não adicionar permissões do App: somente Metadata, Contents e Pull requests em leitura.
- Não persistir payload bruto de webhook, token, segredo, diff, conteúdo de arquivo, e-mail de autor ou token OAuth de aluno.
- Não criar filas, broker, microserviço, cache distribuído, worker ou migração neste MVP.
- Não executar chamada GitHub por card renderizado; páginas institucionais devem consultar resumos por uma única requisição CarecaHub, com fan-out limitado no servidor.
- Toda leitura deve cruzar projeto ativo, repositório ativo integrado e autorização acadêmica. Aluno só acessa o projeto do próprio grupo; os demais papéis preservam o escopo atual de leitura institucional.
- Respostas precisam distinguir `available`, `partial` e `unavailable`; ausência de cobertura nunca deve virar zero observado. `stale` só será introduzido quando houver persistência/reconciliação no plano 02.
- Não exibir ranking, comparação quantitativa de colegas ao aluno, pontuação, streak, nota automática ou sinal pedagógico nesta entrega.
- Preservar atividades, entregas, notas, vínculo/desvínculo GitHub, sincronização manual existente e navegação atual.

## Review Focus

- Projeto com dois repositórios, sendo um integrado e um indisponível: retornar `partial`, com os números somente dos repositórios observados. **Task 2:** teste de agregação parcial.
- Repositório com URL válida, mas fora da instalação ou arquivado: explicar indisponibilidade/estado sem expor metadados privados e sem retornar zero como dado real. **Task 2:** teste de normalização e cobertura.
- Aluno tentando consultar ID de projeto de outro grupo: responder pela convenção atual de autorização, sem revelar PRs, URL ou cobertura. **Task 3:** teste de autorização direta.
- Lista institucional com muitos projetos/repositórios: limitar concorrência de chamadas upstream e não executar uma solicitação web por card. **Task 3:** teste de lote e limite de concorrência.
- Conta não vinculada, PR sem reviewer direto ou falha parcial do GitHub: Home do aluno mostra orientação/cobertura e não uma lista vazia apresentada como sucesso. **Task 4:** teste de estados vazios e indisponíveis.

---

## Estado de partida confirmado

- `GitHubAppService` já emite JWT do App, obtém token de instalação e mantém cache em memória até perto da expiração.
- `GitHubService` já valida URLs GitHub, consulta metadados, branches, commit count, contribuidores e perfil público; ele ainda não possui contratos normalizados para PRs, cobertura ou consultas em lote.
- `users.githubUserId`, `users.githubLinkedAt` e `repositories.githubRepositoryId` já existem; o vínculo de aluno é exclusivo e `githubName` pode permanecer como dado histórico após desvinculação.
- `GitHubIntegrationService` já faz diagnóstico de instalação e sincronização manual de IDs de repositório. Ele não deve se tornar um serviço de dados pedagógicos.
- Webhooks atuais validam HMAC, deduplicam e registram envelope mínimo, mas `push` e `pull_request` não produzem fatos pedagógicos persistidos.
- `ProjectService.withRepositoryStats()` ainda chama GitHub para cada repositório ao construir DTOs de projetos/grupos. Isso viola o requisito de fan-out controlado e precisa ser removido antes de enriquecer telas.

## File Structure

- `api/src/providers/github/github.types.ts` — contratos normalizados de repositório, cobertura e PR; sem DTO de tela ou entidade Drizzle.
- `api/src/providers/github/github.service.ts` — consultas REST paginadas e limitadas para resumo por repositório, PRs abertas/fechadas e revisões solicitadas diretamente.
- `api/src/providers/github/github.service.test.ts` — paginação, normalização, falha parcial, IDs grandes e limite de concorrência.
- `api/src/resources/projects/project.service.ts` — deixa de fazer chamadas GitHub ao montar o DTO acadêmico base.
- `api/src/resources/projects/project-github.service.ts` — novo serviço focado em autorização, lote e agregação de dados técnicos de projetos ativos.
- `api/src/resources/projects/project-github.interface.ts` e `dto/get-project-github.dto.ts` — contratos HTTP seguros para summary, PRs e revisões do aluno.
- `api/src/resources/projects/project.controller.ts` — rotas GitHub estáticas antes de `GET ':id'`; não criar controlador genérico paralelo.
- `api/src/resources/projects/project.module.ts` — registra o novo serviço.
- `api/src/resources/projects/*.test.ts` — autorização, agregação, cobertura e contratos de rota.
- `web/src/types/github-project.ts` — tipos de visualização GitHub, independentes do DTO acadêmico `Project`.
- `web/src/api/use-list.tsx` e `web/src/api/writer.types.ts` — mapear somente novos reads tipados necessários.
- `web/src/modules/projects/components/project-github-summary.tsx` — resumo reutilizável de estado técnico e cobertura.
- `web/src/modules/projects/components/project-pull-requests.tsx` — lista paginada/filtrável de PRs no detalhe.
- `web/src/modules/projects/components/project-card.tsx`, `projects-page.tsx`, `project-details-page.tsx` — consomem summary dedicado; não usam `commitCount`/`branchCount` como dados GitHub atuais.
- `web/src/modules/my-project/my-project-page.tsx` — mostra vínculo verificado dos membros e resumo dos repositórios do grupo.
- `web/src/modules/home/home-page.tsx` — troca o gráfico comparativo de commits por revisões solicitadas e orientação de vínculo/cobertura.
- testes adjacentes de componentes/páginas — comportamentos observáveis por papel e por estado de cobertura.

## Contratos a criar

Os nomes abaixo são contratos do MVP; o implementador deve manter DTOs, tipos web e respostas alinhados.

```ts
type GitHubCoverageStatus = 'available' | 'partial' | 'unavailable'

type GitHubCoverage = {
  status: GitHubCoverageStatus
  repositoriesTotal: number
  repositoriesAvailable: number
  observedAt: string
  reason?: 'not_integrated' | 'archived' | 'upstream_error' | 'rate_limited'
}

type ProjectGitHubSummary = {
  coverage: GitHubCoverage
  lastPushAt: string | null
  branches: number | null
  openPullRequests: number | null
  repositories: Array<{
    repositoryId: string
    url: string
    name: string | null
    defaultBranch: string | null
    archived: boolean | null
    lastPushAt: string | null
    branches: number | null
    openPullRequests: number | null
    coverage: GitHubCoverage
  }>
}

type ProjectPullRequest = {
  repositoryId: string
  repositoryName: string
  number: number
  title: string
  url: string
  state: 'open' | 'merged' | 'closed'
  draft: boolean
  authorLogin: string | null
  baseBranch: string
  headBranch: string
  createdAt: string
  updatedAt: string
  mergedAt: string | null
  closedAt: string | null
}
```

- `GET /projects/github/summaries?ids=<uuid[,uuid...]>` — `admin`, `teacher`, `mentor`; devolve `{ data: Record<string, ProjectGitHubSummary> }`, omitindo IDs não autorizados somente depois de a autorização validar o conjunto solicitado. Limite de 100 IDs, UUIDs validados.
- `GET /projects/:id/github/summary` — todos os papéis com acesso ao projeto; devolve `ProjectGitHubSummary`.
- `GET /projects/:id/github/pull-requests?state=open|merged|closed&cursor=<opaque>` — todos os papéis com acesso ao projeto; devolve itens normalizados, cobertura e cursor seguinte. Limite fixo de página definido no backend.
- `GET /github/me/requested-reviews` — somente aluno ativo com `githubUserId`; devolve PRs abertas nas quais o ID verificado aparece em `requested_reviewers`. Sem vínculo, devolve resposta explícita de cobertura/orientação; não consulta por `githubName`.

## Tasks

### Task 1: Separar DTO acadêmico de consultas GitHub sob demanda

**Files:**
- Modify: `api/src/resources/projects/project.service.ts`
- Modify: `api/src/resources/projects/project.service.test.ts`
- Modify: `api/src/resources/projects/dto/get-project.dto.ts`
- Modify: `web/src/types/project.ts`
- Modify: testes de card/detalhe que afirmam `commitCount` ou `branchCount` como dado atual

**Interfaces:**
- Consumes: repositórios ativos e `githubRepositoryId` já persistido.
- Produces: `GetProjectDto` acadêmico sem chamadas GitHub; os campos técnicos deixam de ser usados pelas telas como dados atuais.
- Consumed by: Tasks 2–4.

- [ ] **Step 1: Write failing API regression tests**

Adicione teste de `ProjectService.findAll()` e de agregação de grupo comprovando que listar projetos/grupos não chama `GitHubService.getRepositoryFromUrl`. Afirme que repositórios continuam no DTO e que `githubIntegrated` permanece disponível.

- [ ] **Step 2: Run the API regression tests to verify they fail**

Run: `cd api && pnpm test -- src/resources/projects/project.service.test.ts src/resources/groups/group.service.test.ts`

Expected: FAIL porque `withRepositoryStats()` ainda consulta o GitHub por repositório.

- [ ] **Step 3: Implement the academic-only projection**

Altere `withRepositoryStats()` para montar somente repositórios e membros provenientes do banco. Remova `commitCount` e `branchCount` do contrato acadêmico, em vez de preenchê-los com zero. Preserve `githubIntegrated` como indicação de mapeamento, não de disponibilidade atual.

- [ ] **Step 4: Update web types and consumers to stop rendering removed aggregate counters**

Remova as contagens do card e do painel de detalhes até Task 4 substituir essas áreas pelo resumo GitHub dedicado. Não apresente zero ou “sem commits” como fallback de falha.

- [ ] **Step 5: Run focused verification**

Run: `cd api && pnpm test -- src/resources/projects/project.service.test.ts src/resources/groups/group.service.test.ts && pnpm build`

Run: `cd web && pnpm vitest run src/modules/projects/components/project-card.test.tsx src/modules/projects/project-details-page.test.tsx && pnpm build`

Expected: PASS; listagens acadêmicas não chamam GitHub e a interface não mostra dado técnico inventado.

- [ ] **Step 6: Commit the boundary change**

```bash
git add api/src/resources/projects api/src/resources/groups web/src/types/project.ts web/src/modules/projects
git commit -m "refactor: separate project data from github reads"
```

### Task 2: Criar consultas GitHub normalizadas, paginadas e com cobertura

**Files:**
- Modify: `api/src/providers/github/github.types.ts`
- Modify: `api/src/providers/github/github.service.ts`
- Modify: `api/src/providers/github/github.service.test.ts`

**Interfaces:**
- Consumes: token de instalação de `GitHubAppService`, URL GitHub já validada e ID do repositório integrado.
- Produces: `GitHubService.getRepositoryTechnicalSummary(url)`, `listRepositoryPullRequests(url, input)` e `listRequestedReviews(repositories, githubUserId)`.
- Consumed by: Task 3.

- [ ] **Step 1: Write failing provider tests**

Crie casos para: repositório acessível com `pushed_at`, branch padrão, branches e PRs abertas; paginação `Link` para PRs; PR `closed` com `merged_at` classificada como `merged`; PR fechada sem merge classificada como `closed`; ID numérico grande preservado como string; falha de um repositório retornando resultado indisponível sem derrubar os demais; e máximo de quatro requisições simultâneas em consulta de lote.

- [ ] **Step 2: Run provider tests to verify they fail**

Run: `cd api && pnpm test -- src/providers/github/github.service.test.ts`

Expected: FAIL porque não existem os contratos normalizados de summary/PR/revisão nem controle de concorrência.

- [ ] **Step 3: Implement normalized repository and pull-request reads**

Use cliente autenticado por instalação e endpoints REST de repositório, branches e pulls. Projete somente os campos do contrato; trate falha upstream, 404, arquivo arquivado e rate limit como cobertura indisponível conhecida. Para múltiplos repositórios, use helper local de concorrência máxima quatro; não introduza pacote de fila. Nunca use login, nome ou e-mail para resolver autoria/revisor quando o ID numérico estiver disponível.

- [ ] **Step 4: Implement direct requested-review lookup**

Receba somente repositórios autorizados e `githubUserId` verificado. Liste PRs abertas paginadas e compare `requested_reviewers[].id` preservado com esse ID. Ignore assignees e teams. Retorne cobertura parcial quando uma fonte falhar; não converta falha em array vazio de sucesso.

- [ ] **Step 5: Run focused verification**

Run: `cd api && pnpm test -- src/providers/github/github.service.test.ts && pnpm lint && pnpm build`

Expected: PASS; todos os IDs GitHub grandes permanecem precisos, paginação é limitada e nenhum resultado de erro é reportado como zero.

- [ ] **Step 6: Commit the GitHub read layer**

```bash
git add api/src/providers/github/github.types.ts api/src/providers/github/github.service.ts api/src/providers/github/github.service.test.ts
git commit -m "feat: add github repository and pull request summaries"
```

### Task 3: Expor dados por projeto com autorização e agregação em lote

**Files:**
- Create: `api/src/resources/projects/project-github.service.ts`
- Create: `api/src/resources/projects/project-github.interface.ts`
- Create: `api/src/resources/projects/dto/get-project-github.dto.ts`
- Create: `api/src/resources/projects/project-github.service.test.ts`
- Modify: `api/src/resources/projects/project.controller.ts`
- Modify: `api/src/resources/projects/project.module.ts`
- Modify: `api/src/resources/projects/project.controller.test.ts`
- Modify: `web/src/api/use-list.tsx`
- Create: `web/src/types/github-project.ts`

**Interfaces:**
- Consumes: Task 2 provider methods; banco de projetos/repositórios/grupos/usuários; `UserMetadata` da sessão.
- Produces: os quatro endpoints definidos em **Contratos a criar**.
- Consumed by: Task 4.

- [ ] **Step 1: Write failing service and controller tests**

Teste: aluno acessa somente summary/PRs do projeto do próprio grupo; aluno não acessa projetos de outro grupo; staff preserva acesso institucional atual; repositório inativo ou projeto removido é excluído; batch de até 100 IDs consulta cada projeto autorizado uma vez; ID inválido é rejeitado; e `GET /projects/github/summaries` não é capturado por `GET /projects/:id`.

- [ ] **Step 2: Run the resource tests to verify they fail**

Run: `cd api && pnpm test -- src/resources/projects/project-github.service.test.ts src/resources/projects/project.controller.test.ts`

Expected: FAIL porque o serviço, DTOs e rotas ainda não existem.

- [ ] **Step 3: Implement authorization-first project aggregation**

Crie `ProjectGitHubService` no recurso `projects`. Primeiro carregue e autorize projeto/grupo ativo; só depois leia URLs dos repositórios ativos com `githubRepositoryId` não nulo. Agregue último push como máximo, branches e PRs abertas como soma dos repositórios disponíveis. Monte `GitHubCoverage` com total, disponíveis e causa sanitizada. Não inclua URL, título ou metadata de um repositório que não passou pela interseção projeto ativo + instalado + contexto autorizado.

- [ ] **Step 4: Implement static routes before dynamic project routes**

No `ProjectController`, declare `GET 'github/summaries'` antes de qualquer rota `:id`, e declare as subrotas `:id/github/...` antes de `GET ':id'`. Valide `ids`, `state` e cursor no backend. `GET /github/me/requested-reviews` pode ficar no `GitHubIntegrationController` somente se ele continuar restrito ao próprio aluno; prefira um controlador `GitHubMeController` no provider GitHub se isso evitar misturar papel institucional com identidade pessoal.

- [ ] **Step 5: Run focused verification**

Run: `cd api && pnpm test -- src/resources/projects/project-github.service.test.ts src/resources/projects/project.controller.test.ts src/providers/github/github.service.test.ts && pnpm build`

Expected: PASS; chamadas diretas não ultrapassam autorização acadêmica e lote não cria fan-out de navegador.

- [ ] **Step 6: Commit authorized project GitHub endpoints**

```bash
git add api/src/resources/projects api/src/providers/github web/src/api/use-list.tsx web/src/types/github-project.ts
git commit -m "feat: expose authorized github project summaries"
```

### Task 4: Entregar as superfícies de visibilidade do MVP

**Files:**
- Create: `web/src/modules/projects/components/project-github-summary.tsx`
- Create: `web/src/modules/projects/components/project-github-summary.test.tsx`
- Create: `web/src/modules/projects/components/project-pull-requests.tsx`
- Create: `web/src/modules/projects/components/project-pull-requests.test.tsx`
- Modify: `web/src/modules/projects/projects-page.tsx`
- Modify: `web/src/modules/projects/components/project-card.tsx`
- Modify: `web/src/modules/projects/project-details-page.tsx`
- Modify: `web/src/modules/projects/project-details-page.test.tsx`
- Modify: `web/src/modules/my-project/my-project-page.tsx`
- Modify: `web/src/modules/my-project/my-project-page.test.tsx`
- Modify: `web/src/modules/my-project/components/user-card.tsx`
- Modify: `web/src/modules/home/home-page.tsx`
- Modify: `web/src/modules/home/home-page.test.tsx`
- Modify: `web/src/types/user.ts`
- Modify: `web/src/components/profile-details.tsx` only if the verified-state DTO needs a shared presentation primitive

**Interfaces:**
- Consumes: Task 3 read endpoints and `githubConnected` already present in authenticated user data.
- Produces: GH-01 to GH-05 user-facing surfaces, preserving existing cards, actions, search and navigation.

- [ ] **Step 1: Write failing component/page tests**

Add cases proving: Meu Projeto distinguishes `Conexão verificada` from `Login informado`; repository summary displays last push, branch count, PR count and coverage; unavailable/partial state does not show zero; Projects issues one batch-summary fetch instead of a per-card request; project detail filters open/merged/closed PRs and links valid GitHub URLs; Home aluno shows requested reviews only for linked students and replaces the existing comparative “Commits por integrante” chart.

- [ ] **Step 2: Run UI tests to verify they fail**

Run: `cd web && pnpm vitest run src/modules/projects/components/project-github-summary.test.tsx src/modules/projects/components/project-pull-requests.test.tsx src/modules/projects/projects-page.test.tsx src/modules/projects/project-details-page.test.tsx src/modules/my-project/my-project-page.test.tsx src/modules/home/home-page.test.tsx`

Expected: FAIL porque summaries, PRs, vínculo visual e novo conteúdo da home não existem.

- [ ] **Step 3: Implement shared summary and coverage UI**

Crie um componente pequeno que recebe `ProjectGitHubSummary` ou resumo de repositório e sempre mostra estado de cobertura, instante de observação e texto claro para indisponibilidade. Mostre último push, branch padrão, branches e PRs abertas apenas quando o valor não for `null`. Preserve links atuais para o GitHub, ações de repositório e ações de grupo.

- [ ] **Step 4: Wire pages by audience**

Na Home do aluno, substitua o gráfico individual por lista de revisões solicitadas, orientação de vínculo para aluno sem `githubConnected` e estado parcial/indisponível. Em Meu Projeto, acrescente selo de vínculo dos membros e summaries por repositório. Em Projetos, carregue summaries uma vez para os IDs de cards visíveis e apresente último push/PRs/cobertura. No detalhe, acrescente a seção técnica de PRs com filtros, paginação e links, sem misturar PRs com entregas acadêmicas.

- [ ] **Step 5: Run focused and full web verification**

Run: `cd web && pnpm vitest run && pnpm lint && pnpm build`

Expected: PASS; aluno não recebe comparativo de colegas, e estados de falha/sem vínculo são explícitos.

- [ ] **Step 6: Commit MVP visibility UI**

```bash
git add web/src
git commit -m "feat: show github visibility in project views"
```

### Task 5: Revisar operação, documentação e rollout do MVP

**Files:**
- Modify: `docs/github-app.md`
- Modify: `docs/superpowers/specs/github-00-especificacao.md` only to mark approved MVP decisions or link the delivered plan; do not silently close D01–D11.
- Create: `docs/github-mvp-pilot.md`
- Modify: API/web tests affected by final contracts

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: checklist de piloto, limites conhecidos e decisão explícita sobre continuidade ao plano 02.

- [ ] **Step 1: Write failing documentation/checklist assertions where practical**

Não criar teste artificial para texto. Em vez disso, crie uma checklist de validação manual com casos observáveis: aluno vinculado/não vinculado, projeto multirepo parcial, repo fora da instalação, PR merged/closed, acesso negado e rate limit simulado.

- [ ] **Step 2: Perform the pilot-readiness review**

Documente permissões efetivas do App, limites de paginação/concorrência, o fato de que dados são sob demanda e não históricos, e como interpretar cobertura. Inclua instruções para testar com repositórios autorizados e sem dados sensíveis.

- [ ] **Step 3: Run final verification**

Run: `cd api && pnpm test && pnpm lint && pnpm build`

Run: `cd web && pnpm test && pnpm lint && pnpm build`

Expected: PASS; o MVP não introduz migrações, novas permissões ou escrita externa.

- [ ] **Step 4: Commit the MVP handoff**

```bash
git add docs api web
git commit -m "docs: prepare github visibility mvp pilot"
```

## Roadmap after this plan

Não iniciar estas etapas como extensão informal do MVP. Elas dependem de decisões ainda abertas na especificação.

1. **Plano 02 — acompanhamento contínuo:** persistir fatos normalizados de webhook, processamento recuperável em PostgreSQL, reconciliação/backfill, série coletiva, timeline e notificações. Antes de implementar, resolver D05, D06, D07, D08 e D11.
2. **Plano 03 — acompanhamento pedagógico:** configuração global, sinal de ausência de movimentação e central pedagógica. Antes de implementar, resolver D03, D07 e D10; o sinal deve permanecer explicativo, não avaliativo.
3. **Plano 04 — contribuições pessoais/restritas:** dados por ID GitHub verificado, reviews e possível sinal de concentração. Antes de implementar, resolver D01, D02 e D05; não disponibilizar payload comparativo ao aluno em nenhuma rota.

## Self-review

- **Cobertura da especificação:** este plano cobre E01/GH-01 a GH-06 que não dependem de histórico persistido. GH-07 a GH-18 ficam explicitamente fora do recorte e mapeados no roadmap.
- **Proteção contra regressão:** Task 1 remove o fan-out atual escondido nos DTOs acadêmicos; Tasks 2 e 3 cobrem fonte, autorização e agregação; Task 4 cobre a visualização sem ranking; Task 5 verifica operação real.
- **Decisões abertas:** nenhuma decisão D01–D11 é assumida como aprovada. O plano não introduz sinal de inatividade, concentração, retenção ou scheduler.
- **Tipos:** `ProjectGitHubSummary`, `ProjectPullRequest` e `GitHubCoverage` são produzidos pelo provider/recurso e consumidos exclusivamente por tipos e componentes web novos.
- **Proporção:** o plano define interfaces e testes, sem antecipar schemas de eventos ou tabelas próprias das fases futuras.
