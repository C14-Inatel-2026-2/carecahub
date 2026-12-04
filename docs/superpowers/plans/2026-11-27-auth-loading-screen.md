# Auth Loading Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exibir uma tela de carregamento responsiva entre a autenticação concluída e a área protegida do CarecaHub.

**Architecture:** Uma rota pública transitória recebe um destino interno seguro por query string, mantém a tela visível por 800 ms e redireciona com `replace`. Login e confirmação de cadastro passam a navegar para essa rota; a própria página impede acesso sem sessão autenticada.

**Tech Stack:** React 19, React Router 7, TypeScript, Tailwind CSS, Vitest, lucide-react.

**Spec:** `docs/superpowers/specs/2026-11-27-auth-loading-screen-design.md`

## Global Constraints

- Usar o `HolographicCard` existente e os tokens `bg-card` e `muted-foreground`.
- O gradiente radial azul deve ficar centralizado na parte inferior da viewport.
- A duração mínima da transição é 800 ms.
- Não introduzir dependências nem esperar as requisições independentes da home.
- Preservar somente destinos internos seguros, com fallback para `appRoutes.home`.

## Review Focus

- Query string ausente ou inválida deve encaminhar à home — teste da página de loading.
- Uma URL externa (`//`, `https:`) nunca deve ser seguida — teste da página de loading.
- A página deve encaminhar visitantes sem sessão para login — teste da página de loading.
- Login com `next` deve preservar a rota interna pelo loading — teste do login.
- Confirmação de cadastro deve passar pelo loading antes da home — teste do cadastro.

---

### Task 1: Rota e página de transição

**Files:**
- Create: `web/src/modules/auth/auth-loading-page.tsx`
- Create: `web/src/modules/auth/auth-loading-page.test.tsx`
- Modify: `web/src/router/routes.ts`
- Modify: `web/src/router/route-config.tsx`

**Interfaces:**
- Consumes: `useUser`, `appRoutes`, `useNavigate`, `useSearchParams`, `HolographicCard`.
- Produces: `AuthLoadingPage`, disponível em `appRoutes.authLoading`.

- [ ] **Step 1: Write the failing tests**

Testar que sessão ausente redireciona a `/login`, `next=/projects` redireciona após temporizador, e valores externos ou ausentes redirecionam à home.

- [ ] **Step 2: Run test to verify it fails**

Run: `./node_modules/.bin/vitest run src/modules/auth/auth-loading-page.test.tsx`

Expected: FAIL porque o módulo e a rota ainda não existem.

- [ ] **Step 3: Implement `AuthLoadingPage` and register `appRoutes.authLoading`**

Renderizar uma viewport `bg-card` com gradiente radial azul inferior, `HolographicCard`, `LoaderCircle` animado e a mensagem especificada. Redirecionar após 800 ms apenas para caminhos iniciados por `/` que não iniciem por `//`.

- [ ] **Step 4: Run test to verify it passes**

Run: `./node_modules/.bin/vitest run src/modules/auth/auth-loading-page.test.tsx`

Expected: PASS.

### Task 2: Encadear login e cadastro na rota transitória

**Files:**
- Modify: `web/src/modules/auth/login-page.tsx`
- Modify: `web/src/modules/auth/register-page.tsx`
- Test: `web/src/modules/auth/login-page.test.tsx` (criar se inexistente)

**Interfaces:**
- Consumes: `appRoutes.authLoading` criada na Task 1.
- Produces: autenticação concluída sempre navega à rota de loading com destino seguro.

- [ ] **Step 1: Write the failing tests**

Testar que o login inclui o `next` interno na navegação para loading e que confirmação de cadastro usa loading com a home como destino.

- [ ] **Step 2: Run tests to verify they fail**

Run: `./node_modules/.bin/vitest run src/modules/auth/login-page.test.tsx`

Expected: FAIL porque login e cadastro ainda navegam diretamente.

- [ ] **Step 3: Replace direct authenticated navigations**

Login deve trocar a navegação final por `authLoading?next=<destino seguro>`; a confirmação de cadastro deve usar a mesma rota com a home como destino.

- [ ] **Step 4: Run focused tests and verification**

Run: `./node_modules/.bin/vitest run src/modules/auth/auth-loading-page.test.tsx src/modules/auth/login-page.test.tsx && ./node_modules/.bin/tsc --noEmit`

Expected: PASS.
