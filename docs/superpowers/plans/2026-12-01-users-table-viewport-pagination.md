# Users Table Viewport Pagination Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Paginar a tabela de usuários conforme as linhas que cabem no espaço restante do painel de conteúdo.

**Architecture:** A página de usuários controlará `skip` e `take` enviados a `/users`; ela observará a área da tabela e recalculará `take` quando a altura mudar. O `DataTable` aceitará uma variação de paginação adaptativa para fixar seu rodapé no fim do bloco e ocultar o seletor manual de tamanho.

**Tech Stack:** React 19, TypeScript, SWR, Tailwind CSS, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-users-table-viewport-pagination-design.md`

## Global Constraints

- Não adicionar dependências ou abstrações genéricas além da tabela reutilizável já existente.
- Preservar a autorização e os filtros de papéis e turma existentes.
- Manter o painel de conteúdo e a tabela sem overflow vertical.

## Review Focus

- Uma área menor que uma linha deve ainda consultar e mostrar uma linha, sem `take` zero.
- Redimensionar a área deve voltar para uma página válida, sem manter um `skip` além do total.
- Busca ou troca de turma deve voltar para a primeira página.
- O rodapé deve ficar visível mesmo quando há mais registros que o tamanho calculado.
- A busca vazia e a lista vazia devem preservar os estados vazios existentes.

### Task 1: Cálculo e consulta paginada na página de usuários

**Files:**
- Modify: `web/src/modules/users/users-page.tsx`
- Test: `web/src/modules/users/users-and-mentors-page.test.tsx`

**Interfaces:**
- Produces: `getUsersTablePageSize(availableHeight: number): number`, usado pela página para configurar `PaginateParams.take`.

- [ ] **Step 1: Write the failing test**

```ts
expect(getUsersTablePageSize(352)).toBe(5)
expect(getUsersTablePageSize(40)).toBe(1)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test src/modules/users/users-and-mentors-page.test.tsx`
Expected: FAIL because `getUsersTablePageSize` is not exported.

- [ ] **Step 3: Implement measured pagination in `users-page.tsx`**

Use `ResizeObserver` to update `take`, reset `skip` for changed filters/search, and pass the API total and state setter to `DataTable`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test src/modules/users/users-and-mentors-page.test.tsx`
Expected: PASS.

### Task 2: Fix the table geometry for adaptive pagination

**Files:**
- Modify: `web/src/components/data-table.tsx`
- Test: `web/tests/data-table-navigation.test.tsx`

**Interfaces:**
- Consumes: `pagination.fitToContainer?: boolean` supplied by the users page.
- Produces: a flex-height table whose pagination footer stays at its bottom and has no manual page-size control when adaptive.

- [ ] **Step 1: Write the failing test**

Render `DataTable` with adaptive pagination and assert that it presents the navigation controls but not the manual items-per-page selector.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/data-table-navigation.test.tsx`
Expected: FAIL because adaptive pagination does not exist.

- [ ] **Step 3: Implement the `fitToContainer` pagination layout**

Make the root and table region flex containers only when the option is supplied; retain all current behavior for existing callers.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/data-table-navigation.test.tsx`
Expected: PASS.

- [ ] **Step 5: Run focused integration verification**

Run: `pnpm test src/modules/users/users-and-mentors-page.test.tsx tests/data-table-navigation.test.tsx && pnpm typecheck`
Expected: PASS.
