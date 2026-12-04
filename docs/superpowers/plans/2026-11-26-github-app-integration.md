# GitHub App Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the shared GitHub personal token with one institutional GitHub App, add a verified student-account link, and establish secure, idempotent webhook intake for the selected organization repositories.

**Architecture:** A `GitHubAppService` signs app JWTs and obtains short-lived installation tokens; the existing `GitHubService` keeps repository/profile reads but uses those tokens rather than a static PAT. Auth stores one-time PKCE states in the existing cache and persists only stable GitHub identity metadata. A small GitHub integration resource supplies staff diagnostics and batch repository reconciliation, while a webhook service verifies raw-body HMAC signatures and records each delivery before its inert event handler runs.

**Tech Stack:** NestJS 11, TypeScript, Drizzle/PostgreSQL, Axios, `@nestjs/jwt`, Node `crypto`, Vitest, React, React Router, SWR, Zustand, shadcn/Tailwind.

**Spec:** `docs/superpowers/specs/2026-11-26-github-app-integration-design.md`

## Global Constraints

- Use one private, institution-owned GitHub App and one configured organization installation; do not add multi-organization support.
- Use only the existing Axios, `@nestjs/jwt`, Node crypto, cache and database dependencies; do not add Octokit, a queue, an event bus or a generic provider abstraction.
- Production must refuse startup if GitHub App configuration is disabled, absent or invalid; local/test environments may explicitly disable it and must never fall back to `GITHUB_TOKEN`.
- Do not persist a student user-to-server token, refresh token, OAuth state or webhook payload. Never log secrets, signatures, tokens or raw webhook bodies.
- Request only `Contents: read`, `Pull requests: read` and required metadata permissions; do not create pedagogical actions from `push` or `pull_request` in this delivery.
- Keep backend authorization authoritative. `admin`, `teacher` and `mentor` may read and synchronize integration status; students only link/unlink their own account.
- Follow current API resource, DTO, `ServiceOutput<T>`, React `writer`, SWR and role-route patterns. Preserve unrelated working-tree changes.

## Review Focus

- Production starts with `GITHUB_APP_ENABLED=false` or one missing app secret: reject configuration rather than silently using a legacy token. **Task 1 test:** environment parser rejects both cases for `ENV_SCOPE=production`.
- A valid project URL outside the selected installation: retain the repository but clear/keep null `githubRepositoryId` and mark it non-integrated. **Task 3 test:** repository upsert and batch sync report `outsideInstallation` without deleting the record.
- A callback repeated with the same OAuth `state`, including a callback without CarecaHub cookies: consume state once and never link a second account. **Task 4 test:** second callback returns the sanitized failure redirect.
- A webhook with an altered body, signature, or delivery replay: reject invalid signatures before parsing and process one delivery only once. **Task 5 test:** signature and duplicate-delivery cases.
- An unlinked teacher/admin/mentor or an unlinked student who selects “Agora não”: do not force or show the student link dialog to staff, and keep the dismissal local to the current page session. **Task 6 test:** role and dismissal render cases.

---

## File structure

### API foundation and provider

- `api/src/providers/config/env.ts` — validates explicit GitHub App enablement and production-only required App configuration.
- `api/.env.example` — documents only placeholder App variables; removes the PAT requirement.
- `api/src/providers/github/github-app.service.ts` — creates App JWTs, installation tokens, authorization URLs and exchanges user authorization codes.
- `api/src/providers/github/github-app.types.ts` — focused App token, user identity and repository identity types.
- `api/src/providers/github/github.service.ts` — repository/profile operations that consume the App service; resolves an installed repository from a GitHub URL.
- `api/src/providers/github/github-webhook.service.ts` — validates and idempotently records GitHub webhook deliveries, then dispatches inert handlers.
- `api/src/providers/github/github-webhook.controller.ts` — public `/github/webhooks` endpoint using raw request bytes.
- `api/src/providers/github/github.module.ts` — registers and exports the App, API and webhook services/controllers.
- `api/src/providers/github/*.test.ts` — direct Vitest coverage for App auth, repository API, signature verification and delivery handling.

### Persistence and application resources

- `api/src/drizzle/schema/entities/user.ts` — verified GitHub user ID and linked timestamp.
- `api/src/drizzle/schema/entities/repository.ts` — nullable unique GitHub repository ID.
- `api/src/drizzle/schema/entities/githubWebhookDelivery.ts` — minimal idempotency/audit envelope, no JSON payload column.
- `api/src/drizzle/schema/entities/index.ts`, `api/src/drizzle/schema.ts`, generated `api/src/drizzle/migrations/0016_*.sql` and snapshot — schema exports and migration.
- `api/src/resources/auth/*` — one-time link state, callback, unlink, `githubConnected` response field and controller routes.
- `api/src/resources/repositories/repository.service.ts` — resolves/stores integration repository ID on create and update without rejecting an otherwise valid URL.
- `api/src/resources/github-integration/` — staff status and batch reconciliation resource (module, controller, service, DTOs, interface and tests).
- `api/src/app.module.ts`, `api/src/main.ts` — module registration and Nest raw-body capture.

### Web application

- `web/src/types/auth.ts`, `web/src/api/writer.types.ts`, `web/src/api/use-list.tsx` — typed link/status requests and responses.
- `web/src/modules/auth/dialogs/github-link-dialog.tsx` — student-only connection prompt.
- `web/src/components/layout/auth-layout.tsx` — invokes the prompt after the current user is loaded.
- `web/src/components/profile-details.tsx`, `web/src/modules/my-profile/my-profile-page.tsx` — personal link state and connect/disconnect actions.
- `web/src/types/github-integration.ts`, `web/src/modules/github-integration/github-integration-page.tsx` — staff status and batch-sync UI.
- `web/src/router/routes.ts`, `web/src/router/route-config.tsx`, `web/src/components/layout/auth-layout.tsx`, `web/src/components/layout/app-sidebar.tsx` — staff-only route, access matrix and navigation.
- Focused `*.test.tsx` files alongside each new UI module and existing layout/profile tests — observable dialog, route, authorization and sync-result behavior.

### Documentation

- `docs/github-app.md` — GitHub-side registration, permission, callback/webhook URL, organization installation, secret rotation and production rollout checklist.
- `README.md` — link to the operational guide when environment/setup documentation is surfaced from the repository root.

## Tasks

### Task 1: Enforce GitHub App configuration and persist integration identifiers

**Files:**
- Modify: `api/src/providers/config/env.ts`
- Modify: `api/.env.example`
- Modify: `api/src/drizzle/schema/entities/user.ts`
- Modify: `api/src/drizzle/schema/entities/repository.ts`
- Create: `api/src/drizzle/schema/entities/githubWebhookDelivery.ts`
- Modify: `api/src/drizzle/schema/entities/index.ts`
- Modify: `api/src/drizzle/schema.ts`
- Create: `api/src/providers/config/env.test.ts`
- Create: generated `api/src/drizzle/migrations/0016_*.sql` and `api/src/drizzle/migrations/meta/0016_snapshot.json`

**Interfaces:**
- Produces `env.GITHUB_APP_ENABLED`, `GITHUB_APP_ID`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_WEBHOOK_SECRET`, `GITHUB_APP_INSTALLATION_ID` and `GITHUB_APP_CALLBACK_URL`.
- Produces non-serialized `bigint | null` user/repository GitHub IDs, `users.githubLinkedAt: Date | null`, and `githubWebhookDeliveries` keyed uniquely by `deliveryId`.
- Consumed by Tasks 2–7.

- [ ] **Step 1: Write failing environment tests**

Create an exported pure parser from `env.ts` and test that a complete enabled production App config parses, while production with `GITHUB_APP_ENABLED=false` or a missing App secret fails. Test that local/test can parse only when `GITHUB_APP_ENABLED=false` and does not require a legacy `GITHUB_TOKEN`.

- [ ] **Step 2: Run the environment test to verify it fails**

Run: `cd api && pnpm vitest run src/providers/config/env.test.ts`

Expected: FAIL because the parser and App variables do not exist.

- [ ] **Step 3: Implement explicit App configuration in `env.ts`**

Add `GITHUB_APP_ENABLED` and the seven App variables. Use a schema refinement keyed to `ENV_SCOPE`: production requires enabled App configuration; local/test accept explicit disablement. Remove `GITHUB_TOKEN` from the schema, mock environment and `.env.example`; do not preserve a runtime fallback.

- [ ] **Step 4: Define the three persistence additions and generate the migration**

Use Drizzle 0.45's native `bigint(..., { mode: 'bigint' })` for GitHub numeric IDs, nullable unique indexes for user/repository IDs, and `GitHubWebhookDelivery` fields `id`, `deliveryId`, `eventName`, `action`, `githubRepositoryId`, `receivedAt`, `processedAt` and sanitized `outcome`. Convert external numeric IDs with `BigInt(...)` at persistence/comparison boundaries and do not serialize raw database IDs. Export all schema symbols, run `pnpm db:g`, and inspect the generated SQL before retaining it.

- [ ] **Step 5: Run focused verification**

Run: `cd api && pnpm vitest run src/providers/config/env.test.ts && pnpm build`

Expected: PASS; generated Drizzle schema compiles and production validation has no PAT fallback.

- [ ] **Step 6: Commit the foundation**

```bash
git add api/.env.example api/src/providers/config/env.ts api/src/providers/config/env.test.ts api/src/drizzle
git commit -m "feat: configure github app foundation"
```

### Task 2: Authenticate GitHub API calls as the institutional App

**Files:**
- Create: `api/src/providers/github/github-app.types.ts`
- Create: `api/src/providers/github/github-app.service.ts`
- Create: `api/src/providers/github/github-app.service.test.ts`
- Modify: `api/src/providers/github/github.service.ts`
- Modify: `api/src/providers/github/github.types.ts`
- Modify: `api/src/providers/github/github.interface.ts`
- Modify: `api/src/providers/github/github.module.ts`
- Modify: `api/src/providers/github/github.service.test.ts`

**Interfaces:**
- Consumes Task 1 App environment values.
- Produces `GitHubAppService.getInstallationToken(): Promise<string>`, `createUserAuthorizationUrl(input: { state: string; codeChallenge: string }): string`, and `exchangeUserAuthorization(input: { code: string; codeVerifier: string }): Promise<GitHubIdentity>`.
- Produces `GitHubService.getInstalledRepository(url: string): Promise<GitHubInstalledRepository | null>` for Tasks 3 and 5.

- [ ] **Step 1: Write failing App-service tests**

Test that `getInstallationToken` signs an RS256 JWT with the App ID as issuer and exchanges it only at `/app/installations/{installationId}/access_tokens`; test that the user authorization URL contains only configured callback URL, client ID, supplied `state` and PKCE challenge; test code exchange followed by authenticated `GET /user` maps `{ id: string, login: string }` without exposing the user token.

- [ ] **Step 2: Run the App-service tests to verify they fail**

Run: `cd api && pnpm vitest run src/providers/github/github-app.service.test.ts`

Expected: FAIL because `GitHubAppService` does not exist.

- [ ] **Step 3: Implement `GitHubAppService` with existing dependencies**

Use `JwtService.signAsync` with `RS256`, the configured PEM as private key, and an App JWT lifetime below GitHub's ten-minute limit. Use Axios directly for the installation-token and OAuth code exchanges. Keep access/refresh tokens local variables only; return the stable identity after calling `/user`.

- [ ] **Step 4: Refactor `GitHubService` to obtain installation authorization per repository operation**

Make `getRepositoryFromUrl`, contributors, branches, commits and GraphQL use a client built from `getInstallationToken()`. Keep `getUserDetails(username)` as a public-profile read. Add `getInstalledRepository(url)` that parses the existing safe URL format, reads the repository with the installation token, then verifies its installation ID through the App-authenticated repository-installation endpoint before returning the GitHub numeric repository ID. Project raw repository responses onto the supported `RepositoryDetails` fields; never spread an authenticated GitHub response into a DTO.

- [ ] **Step 5: Extend repository-provider tests and run them**

Add assertions that an unavailable installation/repository produces `null` for `getInstalledRepository`, while existing public-profile failure behavior remains unchanged.

Run: `cd api && pnpm vitest run src/providers/github/github-app.service.test.ts src/providers/github/github.service.test.ts`

Expected: PASS; no test reads `GITHUB_TOKEN`.

- [ ] **Step 6: Commit App authentication**

```bash
git add api/src/providers/github
git commit -m "feat: authenticate github requests with app installation"
```

### Task 3: Reconcile institutional repositories and expose staff status

**Files:**
- Create: `api/src/resources/github-integration/github-integration.module.ts`
- Create: `api/src/resources/github-integration/github-integration.controller.ts`
- Create: `api/src/resources/github-integration/github-integration.service.ts`
- Create: `api/src/resources/github-integration/github-integration.interface.ts`
- Create: `api/src/resources/github-integration/dto/get-github-integration.dto.ts`
- Create: `api/src/resources/github-integration/github-integration.service.test.ts`
- Create: `api/src/resources/github-integration/github-integration.controller.test.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/resources/repositories/repository.service.ts`
- Modify: `api/src/resources/repositories/repository.service.test.ts`
- Modify: `api/src/resources/repositories/dto/get-repository.dto.ts`

**Interfaces:**
- Consumes `GitHubService.getInstalledRepository(url)` from Task 2 and repository IDs from Task 1.
- Produces `GET /github/integration` and `POST /github/integration/repositories/sync`, both restricted to `admin`, `teacher`, and `mentor`.
- Produces `GitHubIntegrationService.getStatus()` and `syncRepositories(): Promise<GitHubRepositorySyncResult[]>` for Task 7.

- [ ] **Step 1: Write failing service/controller tests**

Test a status response with installation configured, last webhook timestamp, integrated count and pending repositories. Test batch sync maps an installed URL to its GitHub ID, keeps a valid URL outside the installation with `githubRepositoryId=null` and `outsideInstallation`, and continues after another repository fails. Test that student requester is forbidden and that the controller declares the static sync route without a dynamic-route collision.

- [ ] **Step 2: Run the integration-resource tests to verify they fail**

Run: `cd api && pnpm vitest run src/resources/github-integration/github-integration.service.test.ts src/resources/github-integration/github-integration.controller.test.ts`

Expected: FAIL because the resource does not exist.

- [ ] **Step 3: Implement the staff integration resource**

Use direct Drizzle queries over active repositories and webhook deliveries. The sync endpoint processes each active repository independently, updates only its `githubRepositoryId` and timestamp, and returns a per-record result (`integrated`, `outsideInstallation`, or `error`) without leaking provider details. Register the resource in `AppModule`.

- [ ] **Step 4: Integrate repository create/update with the installed-repository lookup**

Before saving a newly supplied URL, call `getInstalledRepository`. Persist the returned ID or `null`; do not reject a valid repository form merely because the repository is not yet selected in the GitHub App installation. Include a safe boolean/status field in the read DTO so the UI can explain the condition.

- [ ] **Step 5: Run focused tests**

Run: `cd api && pnpm vitest run src/resources/github-integration/github-integration.service.test.ts src/resources/github-integration/github-integration.controller.test.ts src/resources/repositories/repository.service.test.ts`

Expected: PASS; batch reconciliation is repeatable and external repositories remain intact but non-integrated.

- [ ] **Step 6: Commit repository reconciliation**

```bash
git add api/src/app.module.ts api/src/resources/github-integration api/src/resources/repositories
git commit -m "feat: reconcile repositories with github installation"
```

### Task 4: Add verified GitHub linking to authentication

**Files:**
- Modify: `api/src/providers/cache/cache.types.ts`
- Modify: `api/src/resources/auth/auth.interface.ts`
- Modify: `api/src/resources/auth/auth.module.ts`
- Modify: `api/src/resources/auth/auth.controller.ts`
- Modify: `api/src/resources/auth/auth.service.ts`
- Modify: `api/src/resources/auth/dtos/login.dto.ts`
- Modify: `api/src/resources/auth/dtos/me.dto.ts`
- Create: `api/src/resources/auth/dtos/github-link.dto.ts`
- Modify: `api/src/resources/auth/auth.service.test.ts`
- Create: `api/src/resources/auth/auth.controller.test.ts`

**Interfaces:**
- Consumes `GitHubAppService.createUserAuthorizationUrl` and `exchangeUserAuthorization` from Task 2 plus `users.githubUserId` from Task 1.
- Produces `POST /auth/github/link`, public `GET /auth/github/callback`, `DELETE /auth/github/link`, and `LoggedUser.githubConnected: boolean`.
- Consumed by Task 6.

- [ ] **Step 1: Write failing authentication tests**

Add service tests proving that only a student starts a link, start saves `{ userId, codeVerifier }` under a random `state` cache key with a ten-minute TTL, and returned authorization URL contains that state. Test callback consumes the state before exchange, links `githubUserId`/login once, rejects a GitHub identity already connected to another user, and maps missing/expired/reused state to a non-sensitive frontend redirect. Test unlink clears only verified ID/timestamp. Assert `me` includes `githubConnected` and public login but no tokens/state.

- [ ] **Step 2: Run auth tests to verify they fail**

Run: `cd api && pnpm vitest run src/resources/auth/auth.service.test.ts src/resources/auth/auth.controller.test.ts`

Expected: FAIL because link state/routes and response fields do not exist.

- [ ] **Step 3: Implement stateful link start, callback and unlink**

Add `CacheKey.githubLink` with `{ userId, codeVerifier }`; generate state and verifier using Node crypto, derive the SHA-256 challenge, and delete state before exchanging the callback code. Mark the callback `@Public()` and redirect only to `${WEB_URL}/profile` with a fixed `github=connected|cancelled|conflict|failed` result. Do not read a CarecaHub cookie in the callback and do not accept a caller-controlled return URL.

- [ ] **Step 4: Extend logged-user DTO mapping and controller delegation**

Include `githubName` and `githubConnected` in login, registration confirmation, refresh and `GET /auth/me` mappings. The controller returns `{ authorizationUrl }` to the authenticated browser for link start, performs the fixed callback redirect, and delegates unlink using `@User()`.

- [ ] **Step 5: Run focused tests**

Run: `cd api && pnpm vitest run src/resources/auth/auth.service.test.ts src/resources/auth/auth.controller.test.ts`

Expected: PASS; a replayed callback fails safely even without cookies, and student tokens never enter a DTO/cache/log.

- [ ] **Step 6: Commit verified account linking**

```bash
git add api/src/providers/cache api/src/resources/auth
git commit -m "feat: link student github accounts"
```

### Task 5: Receive signed, idempotent GitHub webhooks

**Files:**
- Create: `api/src/providers/github/github-webhook.service.ts`
- Create: `api/src/providers/github/github-webhook.controller.ts`
- Create: `api/src/providers/github/github-webhook.service.test.ts`
- Create: `api/src/providers/github/github-webhook.controller.test.ts`
- Modify: `api/src/providers/github/github.module.ts`
- Modify: `api/src/main.ts`

**Interfaces:**
- Consumes `githubWebhookDeliveries`, configured webhook secret and repository IDs from Task 1.
- Produces public `POST /github/webhooks` and `GitHubWebhookService.receive(input: GitHubWebhookInput): Promise<{ duplicate: boolean; outcome: GitHubWebhookOutcome }>`.
- Supplies latest delivery/status data to Task 3.

- [ ] **Step 1: Write failing webhook-service tests**

Use fixed raw JSON bytes and an HMAC generated in the test. Assert a valid `push` delivery is persisted once with sanitized metadata and `ignored` outcome, a modified signature/body throws before `JSON.parse`, and an identical `X-GitHub-Delivery` returns duplicate without calling an event handler. Add coverage for unknown event, unexpected installation and repository ID not present internally; all must be acknowledged and recorded as ignored.

- [ ] **Step 2: Run webhook tests to verify they fail**

Run: `cd api && pnpm vitest run src/providers/github/github-webhook.service.test.ts src/providers/github/github-webhook.controller.test.ts`

Expected: FAIL because the webhook service/controller do not exist.

- [ ] **Step 3: Enable raw bytes and implement signature validation**

Create Nest with raw-body support, then have the public controller pass `request.rawBody`, `X-Hub-Signature-256`, `X-GitHub-Event` and `X-GitHub-Delivery` unchanged to the service. Compare `sha256=<hex>` using equal-length buffers and `timingSafeEqual`; reject malformed/missing headers and invalid signatures before parsing JSON.

- [ ] **Step 4: Implement delivery persistence and inert dispatch**

Insert the minimal delivery row with `deliveryId` uniqueness; treat a unique conflict as a successful duplicate acknowledgement. After parse and installation/repository checks, dispatch only `installation`, `installation_repositories`, `push`, and `pull_request` to named no-op diagnostic handlers. Do not retain the payload or create activity, submission, grade or notification changes.

- [ ] **Step 5: Run focused verification**

Run: `cd api && pnpm vitest run src/providers/github/github-webhook.service.test.ts src/providers/github/github-webhook.controller.test.ts && pnpm build`

Expected: PASS; one valid delivery is auditable, invalid requests never parse, and replays are idempotent.

- [ ] **Step 6: Commit webhook foundation**

```bash
git add api/src/main.ts api/src/providers/github
git commit -m "feat: receive github app webhooks"
```

### Task 6: Prompt and manage the student's GitHub connection

**Files:**
- Modify: `web/src/types/auth.ts`
- Modify: `web/src/api/writer.types.ts`
- Create: `web/src/modules/auth/dialogs/github-link-dialog.tsx`
- Create: `web/src/modules/auth/dialogs/github-link-dialog.test.tsx`
- Modify: `web/src/components/layout/auth-layout.tsx`
- Create: `web/src/components/layout/auth-layout.test.tsx` or extend its existing focused test file
- Modify: `web/src/components/profile-details.tsx`
- Modify: `web/src/modules/my-profile/my-profile-page.tsx`
- Create: `web/src/modules/my-profile/my-profile-page.test.tsx`

**Interfaces:**
- Consumes `LoggedUser.githubConnected`, `githubName`, `POST /auth/github/link`, and `DELETE /auth/github/link` from Task 4.
- Produces a link prompt for unlinked students and own-profile connect/disconnect controls.

- [ ] **Step 1: Write failing UI tests**

Test that `GitHubLinkDialog` presents explanatory copy and redirects the browser to the returned `authorizationUrl`. Test `AuthLayout` opens it only after an authenticated student with `githubConnected=false` loads, does not render it for staff or connected students, and hides it for the current session after **Agora não**. Test own profile displays verified connection state and calls the unlink writer only after explicit confirmation.

- [ ] **Step 2: Run UI tests to verify they fail**

Run: `cd web && pnpm vitest run src/modules/auth/dialogs/github-link-dialog.test.tsx src/components/layout/auth-layout.test.tsx src/modules/my-profile/my-profile-page.test.tsx`

Expected: FAIL because connection components and fields do not exist.

- [ ] **Step 3: Add typed auth requests and the link dialog**

Add writer-map entries for link/unlink and `githubConnected`/nullable `githubName` to `LoggedUser`. The dialog calls `writer('POST /auth/github/link')`; on success it uses `window.location.assign(data.authorizationUrl)`. Its dismiss state stays component-local and no client receives OAuth state or token.

- [ ] **Step 4: Wire layout and personal profile UI**

Render the dialog in `AuthLayout` after `loadUser` completes. In the own profile, show verified/not-connected status separately from public GitHub profile data, preserve a legacy display name, read fixed `github` callback query outcomes, reload the user after callback/unlink, and show restrained success/error feedback.

- [ ] **Step 5: Run focused UI tests**

Run: `cd web && pnpm vitest run src/modules/auth/dialogs/github-link-dialog.test.tsx src/components/layout/auth-layout.test.tsx src/modules/my-profile/my-profile-page.test.tsx`

Expected: PASS; staff are never prompted and student identity never leaves the backend flow.

- [ ] **Step 6: Commit student connection UX**

```bash
git add web/src/types/auth.ts web/src/api/writer.types.ts web/src/modules/auth web/src/components/layout/auth-layout.tsx web/src/modules/my-profile web/src/components/profile-details.tsx
git commit -m "feat: prompt students to connect github"
```

### Task 7: Add the staff integration status and batch-sync page

**Files:**
- Create: `web/src/types/github-integration.ts`
- Modify: `web/src/api/use-list.tsx`
- Modify: `web/src/api/writer.types.ts`
- Create: `web/src/modules/github-integration/github-integration-page.tsx`
- Create: `web/src/modules/github-integration/github-integration-page.test.tsx`
- Modify: `web/src/router/routes.ts`
- Modify: `web/src/router/route-config.tsx`
- Modify: `web/src/components/layout/auth-layout.tsx`
- Modify: `web/src/components/layout/app-sidebar.tsx`

**Interfaces:**
- Consumes `GET /github/integration` and `POST /github/integration/repositories/sync` from Task 3.
- Produces staff-only `/github-integration` route and sidebar entry for `admin`, `teacher`, and `mentor`.

- [ ] **Step 1: Write failing page and route tests**

Test that an authorized staff user sees installation state, last delivery, integrated/pending counts and repository-specific sync results; that **Sincronizar repositórios** invokes the typed writer then revalidates data; and that student role has neither route access nor a sidebar item.

- [ ] **Step 2: Run the staff UI tests to verify they fail**

Run: `cd web && pnpm vitest run src/modules/github-integration/github-integration-page.test.tsx`

Expected: FAIL because the page, route and endpoint types do not exist.

- [ ] **Step 3: Implement typed status data and the restrained staff page**

Add exact status/sync response types and the read endpoint to `ResponseTypeMap`. Build one page using existing Card, Badge and Button primitives: installation state, last delivery, aggregate counts, pending repository list, and a batch-sync action whose individual results are visible. Keep secrets, payloads and private-key metadata out of the type and UI.

- [ ] **Step 4: Register route, authorization matrix and navigation**

Add `appRoutes.githubIntegration`, route configuration, `pagesByRole` entries for the three staff roles, and a sidebar item with the existing GitHub icon. Confirm direct navigation is redirected by existing `AuthLayout` authorization for students.

- [ ] **Step 5: Run focused web verification**

Run: `cd web && pnpm vitest run src/modules/github-integration/github-integration-page.test.tsx`

Expected: PASS; only staff can reach and trigger the batch operation.

- [ ] **Step 6: Commit staff operations UI**

```bash
git add web/src/types/github-integration.ts web/src/api web/src/modules/github-integration web/src/router web/src/components/layout
git commit -m "feat: add github integration status page"
```

### Task 8: Document App registration and verify the complete integration

**Files:**
- Create: `docs/github-app.md`
- Modify: `README.md`
- Modify: `api/.env.example`

**Interfaces:**
- Consumes the configuration, permission set, callback paths, webhook route and staff operation delivered by Tasks 1–7.
- Produces an operations runbook that an institution GitHub organization owner can follow without source inspection.

- [ ] **Step 1: Write the GitHub App runbook**

Document private-App registration, exact callback `${API_URL}/auth/github/callback`, webhook `${API_URL}/github/webhooks`, permissions (`Contents: read`, `Pull requests: read`, metadata), four subscriptions, selected-repository installation, all required environment variables, production startup behavior, secret rotation, revocation of the old PAT, and the staff batch synchronization action. Use placeholders only.

- [ ] **Step 2: Link the runbook from the README and reconcile `.env.example`**

Ensure no example contains usable credential material or `GITHUB_TOKEN`; make the root documentation link to the operational guide.

- [ ] **Step 3: Run API verification**

Run: `cd api && pnpm test && pnpm build && pnpm lint`

Expected: PASS; all existing and new API tests/build/lint succeed.

- [ ] **Step 4: Run web verification**

Run: `cd web && pnpm test && pnpm build && pnpm lint`

Expected: PASS; all existing and new web tests/build/lint succeed.

- [ ] **Step 5: Inspect the final diff and commit documentation**

Run: `git diff --check && git status --short`

Expected: no whitespace errors; only intended GitHub App changes plus pre-existing user changes remain unstaged.

```bash
git add docs/github-app.md README.md api/.env.example
git commit -m "docs: document github app setup"
```

## Self-review

- **Spec coverage:** Tasks 1–2 cover production configuration, PAT removal, App JWTs and installation tokens; Task 3 covers repository IDs, staff access and batch reconciliation; Task 4 covers verified student linking; Task 5 covers raw-body HMAC, idempotency and inert handlers; Tasks 6–7 cover both required web experiences; Task 8 covers institutional setup and deployment. No spec requirement is unassigned.
- **Step scan:** Each task begins from an observable failing test, names exact outputs, has focused verification and a commit boundary. Generated migrations are constrained to the schema task, and no task creates speculative automation behavior.
- **Type consistency:** `GitHubAppService`, `GitHubService.getInstalledRepository`, `GitHubIntegrationService`, `githubConnected`, `GitHubWebhookService.receive` and `githubRepositoryId` are defined before their consumers and retain the same names throughout.
- **Review focus:** The five high-risk states listed above are assigned to Tasks 1, 3, 4, 5 and 6 respectively.
- **Proportion:** The plan supplies exact interfaces, routes, files and tests but leaves implementation bodies to the executor; it does not prescribe future pedagogical automation handlers.
