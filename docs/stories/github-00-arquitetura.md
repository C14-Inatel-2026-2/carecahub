# Plano técnico — arquitetura e contratos GitHub

**Estado:** proposta; não houve inspeção do repositório. Adaptar nomes, caminhos, ORM e convenções após leitura local. Base: NestJS/TypeScript, PostgreSQL/Drizzle, React/Vite; GitHub App privado somente leitura.

## Referências
[Especificação funcional](../../stories/github-00-especificacao.md). Planos 01, 02 e 03 são incrementais, não pressupõem infraestrutura adicional.

## Arquitetura
```mermaid
flowchart LR
  GH[GitHub App] -->|webhooks HMAC| API[NestJS]
  API -->|REST token instalação| GH
  API --> DB[(PostgreSQL)]
  UI[React Vite] -->|sessão HttpOnly| API
  API --> N[Notificações existentes]
```
- Reutilizar autenticação JWT do App, token de instalação em memória, OAuth/PKCE apenas para identidade, mapeamento imutável e autorização acadêmica existentes.
- REST para estado inicial e reconciliação; webhook para mudanças incrementais; PostgreSQL para fatos e estados que precisam sobreviver a reinício.
- Não introduzir Redis, broker ou microserviço. Para processamento recuperável, usar registro durável no PostgreSQL e consumidor periódico na API; esta é uma nova capacidade proposta, não uma fila existente.

## Contratos REST sugeridos (não rotas existentes)
| Método e rota relativa | Resposta | Autorização |
|---|---|---|
| GET /github/me/requested-reviews | PRs paginadas e cobertura | aluno ativo vinculado |
| GET /projects/:id/github/summary | resumo, cobertura, PRs abertas, última movimentação | contexto autorizado |
| GET /projects/:id/github/repositories | estado por repo | contexto autorizado |
| GET /projects/:id/github/pull-requests | itens, cursor, cobertura | contexto autorizado |
| GET /projects/:id/github/activity | eventos e marcos, cursor | contexto autorizado |
| GET /projects/:id/github/evolution | série agregada e período | contexto autorizado |
| GET /github/me/contributions | métricas pessoais | aluno vinculado |
| GET /projects/:id/github/contributions | distribuição individual | equipe institucional autorizada |
| GET /github/monitoring/signals | sinais e filtros | equipe institucional autorizada |
| GET/PATCH /github/monitoring/settings | parâmetros e versão | administrador autorizado (proposta D10) |

Manter rotas existentes de webhooks, vínculo e sincronização. Para listagem institucional, enriquecer o endpoint de projetos em lote ou criar endpoint agregado, sem uma requisição GitHub por card. Não expor tokens ou IDs internos desnecessários. `401` sem sessão; `403` ou `404` segundo convenção para contexto não autorizado; entradas inválidas `400`. Falhas de upstream não devem retornar zero como sucesso.

```ts
// DTO ilustrativo, adaptar convenções reais.
type Coverage = {
  status: 'available' | 'partial' | 'stale' | 'unavailable';
  repositoriesTotal: number;
  repositoriesAvailable: number;
  observedFrom: string | null;
  lastSyncedAt: string | null;
};
type Metric<T> = { value: T | null; coverage: Coverage };
```
Usar UTC para persistência, converter para fuso de exibição; janelas temporais [início, fim). Em consultas paginadas, informar ausência de cobertura quando truncadas; filtros validados no backend.

## GitHub REST e webhooks
| Fonte | Finalidade | Permissão |
|---|---|---|
| GET /repos/{owner}/{repo} | pushed_at, default_branch, archived | Metadata: read |
| GET /repos/{owner}/{repo}/branches | branches paginadas | Contents: read |
| GET /repos/{owner}/{repo}/commits?sha=...&since=...&until=... | histórico limitado ao escopo consultado | Contents: read |
| GET /repos/{owner}/{repo}/pulls?state=open ou all | PRs, requested_reviewers | Pull requests: read |
| GET /repos/{owner}/{repo}/pulls/{number}/requested_reviewers | revisores solicitados | Pull requests: read |
| GET /repos/{owner}/{repo}/pulls/{number}/reviews | reviews | Pull requests: read |
| GET /installation/repositories | reconciliação de seleção | token instalação |

Eventos existentes: push, pull_request, installation, installation_repositories. Ações PR: opened, reopened, closed (merged boolean), synchronize, review_requested, review_request_removed. Inscrições adicionais propostas: pull_request_review e repository, confirmar configuração e permissões antes de ativar; reviews podem ser consultadas via REST inicialmente. Referências para validação na implementação: https://docs.github.com/en/rest/pulls ; https://docs.github.com/en/rest/commits ; https://docs.github.com/en/webhooks/webhook-events-and-payloads . Não foi realizada nova consulta externa nesta entrega.

## Semântica e consistência
- Commit observado: par (repo GitHub ID, SHA), único no repo; não contar repetição em branches. Mesmo SHA em repos distintos conta como evidência por repo, explicar agregação. Histórico não é garantia de todos os commits já existentes.
- Autor: `author.id` quando resolvido pelo GitHub; `committer`, sender e pusher são papéis distintos. Não inferir identidade por email, nome ou login isolado. IDs GitHub armazenados sem perda de precisão (bigint/string conforme stack). Separar desconhecido, não membro e membro verificado.
- Data de commit e momento de push são distintos: gráfico de commits usa data definida de modo consistente (proposta: committer date UTC); timeline de push usa tempo do evento/recebimento identificado. Não retroagir observação sem fonte. Não contar criação/remoção de ref sem commits como progresso de código.
- Movimentação proposta D11: push de conteúdo em branch ou evento PR relevante (abertura, atualização de conteúdo, merge); excluir simples metadados/review request do indicador. Se usar pushed_at isolado na fase 1, rotular último push, não última movimentação completa. Validar regra antes de alertas.
- PR aberta inclui draft com indicação; review pendente é solicitação direta atual; atualizar via REST quando reviews submetidas modificarem a lista. PR merge = merged_at ou merged confirmado; closed sem merge é distinto.
- Push pode truncar commits; consultar REST quando necessário. Backfill por branches acessíveis não recupera refs apagadas nem todos os eventos históricos; marcar cobertura parcial e data inicial. Não fabricar eventos push a partir de datas de commits.
- Eventos fora de ordem: não substituir snapshot atual por payload antigo; usar versão/tempo verificável ou refetch REST. Renomeação preserva ID imutável e atualiza URL apenas conforme política existente.

## Persistência proposta (incremental)
| Registro | Campos mínimos / invariantes |
|---|---|
| GithubWebhookDelivery existente | delivery_id único; estender estado de processamento se necessário, tentativas, próximo retry, erro sanitizado |
| GithubRepositoryState | repo FK/ID único, disponibilidade, lastPushAt, lastObservedAt, lastSyncedAt, coverage, causa |
| GithubActivityEvent | repo, tipo, action, occurredAt, receivedAt, actor ID opcional, referência externa, chave idempotente, título mínimo |
| GithubCommit | repo + SHA unique, author ID nullable, timestamp, link/referência |
| GithubPullRequest | repo + number unique, estado, draft, autor ID, timestamps, URL, branches, título |
| GithubPullRequestReviewer | PR + reviewer ID unique, estado atual (somente se necessário) |
| GithubPullRequestReview | PR + review ID unique, reviewer ID, estado, submittedAt (fase 3 se necessário) |
| GithubMonitoringSettings | escopo institucional único, versão, parâmetros, updatedBy/At |
| ProjectMonitoringSignal | projeto, tipo, escopo auxiliar, estado open/resolved/suppressed, episode, timestamps, versão de regra, evidência mínima |
| Notification existente | reutilizar; chave idempotente por episódio/evento + destinatário + tipo |

Índices: repo/tempo, projeto/tipo/estado, PR/estado, autor/tempo; constraints únicas para idempotência. FKs e exclusão lógica alinhadas ao schema real. Migração aditiva antes de ativação; não criar tabelas da fase 3 antecipadamente.

## Segurança, LGPD e operações
- Checar autorização também na leitura de histórico, URLs externas e notificações antigas; revogação de acesso bloqueia consulta imediatamente. Não tornar metadados privados visíveis só porque token do App os lê.
- HMAC SHA-256 sobre raw body, comparação segura, validação de evento/instalação/repo, dedupe e logs sanitizados. Limitar payload e concorrência. Nunca persistir token, segredo, diffs ou emails; se necessário persistir envelope normalizado mínimo para retry, com expurgo definido.
- Planejar retenção D05, revogação de vínculo e tratamento de histórico antes de ativar armazenamento. Restringir visibilidade de títulos/mensagens conforme contexto e evitar conteúdo sensível em notificações.
- Monitorar falhas, lag, retries, cobertura, orçamento API e última reconciliação. Respeitar Retry-After/rate limit e usar backoff; falha transitória não prova remoção. Não inferir indisponibilidade por 404 isolado sem contexto.
- Testar acesso cruzado entre turmas/grupos, aluno vs institucional, revogação, repos inativos, token ausente, HMAC inválida, eventos duplicados/fora de ordem e limites de API.

## Gates e rollback
Fase 1: consultas e UX, sem novas tabelas obrigatórias. Fase 2: migração, replay seguro, reconciliação e sinais após D05–D07/D11; fase 3: atribuição e concentração após D01/D02. Ativar por configuração/feature flag se mecanismo existir; caso contrário, prever mecanismo mínimo. Em rollback, desativar consumidores/sinais/notificações, preservar dados necessários segundo retenção, não apagar tabelas sem plano de migração reversível e backup. Não reexpor gráfico individual ao aluno após remoção.
