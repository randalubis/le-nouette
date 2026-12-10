# Batch stock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. In this repo the implementer is `le-nouette-engineer`, UI polish is `le-nouette-designer`, the review is `le-nouette-reviewer`, and docs are `le-nouette-docs` (see `AGENTS.md`).

**Goal:** The founder sets a per-product batch quota, the storefront shows what is left and caps orders at it, and the store pauses itself when both products reach 0.

**Architecture:** Remaining is derived, not stored: `quota - units in non-cancelled orders created at or after started_at`. A `batch_stock` table holds `quota` and `started_at` per product. The rule lives in pure functions in `operations.ts`, run inside the existing `withDomainTransaction` (global advisory lock, so no race on the last unit).

**Tech Stack:** Next.js 16 (read `app/node_modules/next/dist/docs` before writing Next code), Drizzle + Postgres, `node --test` for unit tests, Playwright kit in `.claude/playwright/`.

**Spec:** `docs/superpowers/specs/2026-12-10-batch-stock-design.md`

## Global Constraints

- Run commands from `./app`. Never touch `app/.env.local` (production). Local dev DB is `le_nouette_dev`, e2e DB is `le_nouette_e2e`.
- Migration is hand-written `app/drizzle/0009_batch_stock.sql` plus a journal entry (`idx` 9, `when` greater than 1791000000000, tag `0009_batch_stock`). RLS on, no policies. Do not apply to production.
- Founder UI follows `docs/technical/founder-os-design-system.md`: reuse its components and tokens, no hard-coded colors, pending label "Memproses...".
- Storefront copy goes through `app/src/lib/i18n.ts` in both `id` and `en`.
- Version is 0.28.0. Error strings are Indonesian like the rest of `operations.ts`.
- Compare timestamps with `Date.parse`, never as strings. DB rows return `2026-09-14 03:00:00+00`, domain code writes ISO `...T...Z`.

## Review Focus

- An order for exactly the remaining count is accepted, one more is rejected (Task 1).
- One product at 0 does not pause the store, both at 0 does (Task 1).
- A duplicate submit (same `idempotencyKey`) after stock ran out returns the existing order, not an error (Task 1).
- `createdAt` in the DB string format still compares correctly against `startedAt` (Task 1).
- A quota edit below the sold count, a non-integer, a negative number and an unknown product id are all rejected (Task 1).
- The cart holds more than the remaining count after a refresh (Task 4). The stepper clamps and a rejected submit shows the server message.

---

### Task 1: Domain rules

**Files:**
- Modify: `app/src/lib/domain/operations.ts` (State type ~line 35, `emptyState` ~line 44, `createOrder` ~line 127, new functions near `setStoreStatus` ~line 372)
- Modify tests: `app/src/lib/domain/domain.test.ts`, `app/src/lib/export.test.ts`, `app/src/lib/notify.test.ts`

**Interfaces:**
- Produces, all exported from `operations.ts`:
  - `type BatchStock = Record<ProductId, { quota: number; startedAt: string }>`
  - `State.batchStock: BatchStock`; `emptyState()` sets both products to `{ quota: 0, startedAt: "1970-01-01T00:00:00.000Z" }`
  - `soldInBatch(state: State, productId: ProductId): number`
  - `batchRemaining(state: State, productId: ProductId): number`
  - `setBatchQuota(state: State, productId: ProductId, quota: number, now: Date): State` (keeps `startedAt`)
  - `startNewBatch(state: State, productId: ProductId, quota: number, now: Date): State` (sets `startedAt = now.toISOString()`)
  - `withQuota(state: State, quota: number): State` (both products, keeps `startedAt`; used by tests and seeds)

- [ ] **Step 1: Make existing tests keep passing.** Replace every `op.emptyState()` that is followed by `createOrder` in the three test files with `op.withQuota(op.emptyState(), 1000)`. The `withQuota` function does not exist yet, so the suite fails until Step 3.
- [ ] **Step 2: Write failing tests in `domain.test.ts`**, using the existing `order()` helper and `wib()`:
  - `batch stock: remaining is quota minus non-cancelled units since startedAt`. Quota 5 milieu, order 2, expect `batchRemaining` 3. Cancel it, expect 5.
  - `batch stock: exact remaining accepted, one over rejected`. Quota 3, order 3 ok, then a second order of 1 throws `/habis/`; with quota 3 a first order of 4 throws `/tinggal 3/`.
  - `batch stock: auto-pauses only when every product is at 0`. Quota 2 each; order 2 milieu leaves store `OPEN`; then order 2 grande makes `storeStatus` `PAUSED` and adds audit action `AUTO_PAUSED_SOLD_OUT`.
  - `batch stock: duplicate submit after sell-out returns the same state`. Order with key `k1` takes the last unit, repeat with key `k1` does not throw and `orders.length` stays 1.
  - `batch stock: startNewBatch ignores earlier orders`. Sell 2, `startNewBatch(..., 5, later)`, expect remaining 5 and `soldInBatch` 0. Cancelling the earlier order leaves remaining 5.
  - `batch stock: DB-format createdAt compares as a date`. Place the order, then set its `createdAt` to `"2026-09-14 03:00:00+00"` and `startedAt` to `"2026-09-14T02:00:00.000Z"`; expect it counted. With `startedAt` `"2026-09-14T04:00:00.000Z"` expect not counted.
  - `batch stock: quota edits are validated`. `setBatchQuota` throws `op.DomainError` for `1.5`, `-1`, an unknown product id (`"x" as never`), and a quota below sold (`/terjual/`).
- [ ] **Step 3: Implement** the interface above. `createOrder` checks each requested item after the items are built and before ready-unit allocation: remaining 0 throws `"{Name} habis."`, a quantity above remaining throws `"Stok {Name} tinggal {n}."`. The duplicate-key early return stays first. After the new `State` is built, if every product has 0 remaining, set `storeStatus: "PAUSED"` and append audit `{ action: "AUTO_PAUSED_SOLD_OUT" }`. The two setters append an audit event (`BATCH_QUOTA_SET`, `BATCH_STARTED`) with `ref` the product id.
- [ ] **Step 4: Run** `node --test src/lib/domain/*.test.ts src/lib/export.test.ts src/lib/notify.test.ts`. Expected: all pass, including the 82 existing tests.
- [ ] **Step 5: Commit** `feat: batch stock domain rules` (docs are committed with the final change, see Task 6).

### Task 2: Persistence

**Files:**
- Create: `app/drizzle/0009_batch_stock.sql`
- Modify: `app/drizzle/meta/_journal.json`, `app/src/lib/db/schema.ts`, `app/src/lib/db/load-state.ts`, `app/src/lib/db/diff-and-write.ts`, `app/src/lib/domain/actions.ts` (`resetSeedAction`), `app/e2e/db.ts`, `app/drizzle/dev-seed.ts`, `app/drizzle/seed.ts`

**Interfaces:**
- Consumes: `BatchStock` and `emptyState` from Task 1.
- Produces: `schema.batchStock` table (`productId` pk, `quota` integer, `startedAt` timestamp string mode, default now).

- [ ] **Step 1: Write the migration and journal entry** as in Global Constraints. Columns: `product_id text primary key`, `quota integer not null default 0`, `started_at timestamptz not null default now()`. No seed rows.
- [ ] **Step 2: Add `batchStock` to `schema.ts`**, same style as `storeStatus`.
- [ ] **Step 3: `loadState`** selects the table and fills `batchStock` for both products, defaulting a missing row to the `emptyState()` value.
- [ ] **Step 4: `diffAndWrite`** upserts a row (`onConflictDoUpdate` on `productId`) for each product whose `quota` or `startedAt` differs from `prev`. Compare `startedAt` with `Date.parse` so a format difference alone does not write.
- [ ] **Step 5: Reset paths.** Add `batch_stock` to the truncate lists in `e2e/db.ts` and `dev-seed.ts`, and `tx.delete(schema.batchStock)` in `resetSeedAction`. Wrap the seeded state in `e2e/db.ts`, `dev-seed.ts` and `seed.ts` with `op.withQuota(state, 100)` so seeded orders and e2e checkouts have stock.
- [ ] **Step 6: Apply and verify.** Run `psql -d le_nouette_dev -f drizzle/0009_batch_stock.sql` and the same for `le_nouette_e2e`. Run `npx tsc --noEmit` and `npm run test:integration`. Expected: tsc clean, integration unchanged (5 pass, 1 known failure).
- [ ] **Step 7: Commit** `feat: batch_stock table and persistence`.

### Task 3: Founder actions and Stok card

**Files:**
- Modify: `app/src/lib/domain/actions.ts`, `app/src/components/founder-boards.tsx` (`StockBoard`, line 88), `app/src/components/founder.module.css` if a new class is needed

**Interfaces:**
- Consumes: `op.setBatchQuota`, `op.startNewBatch`, `op.batchRemaining`, `op.soldInBatch`.
- Produces: `setBatchQuotaAction(productId: ProductId, quota: number): Promise<{ error: string | null }>` and `startNewBatchAction(productId: ProductId, quota: number)` with the same return. Both call `requireFounder()` first, then `withDomainTransaction`, then `revalidateAll()` on success, copying `setStoreStatusAction`.

- [ ] **Step 1: Add the two actions** in `actions.ts`.
- [ ] **Step 2: Add a "Stok batch" panel** at the top of `StockBoard`, above "Inventaris utama". One row per product: name, "Terjual N", "Sisa N", a number input for the total, "Simpan total" and "Mulai batch baru" buttons. Both buttons are disabled when the input is empty or a request is pending, and show "Memproses..." while pending. Show the server error in a `role="alert"` hint like the existing cards. Mark "Mulai batch baru" with a `window.confirm`-free pattern the design system already uses (see §7 of the design doc); if none exists, use a second click on the same button within the row that changes its label to "Yakin? Reset terjual".
- [ ] **Step 3: Verify** in the browser at 390px and 1440px, light and dark, against `npm run dev:db` data. Set a total, see remaining update, start a new batch, see sold reset to 0, try a total below sold and see the error.
- [ ] **Step 4: Commit** `feat: founder batch stock controls`.

### Task 4: Storefront

**Files:**
- Modify: `app/src/app/page.tsx`, `app/src/components/storefront.tsx` (product card ~line 183, `updateQty` ~line 90, poll effect ~line 82), `app/src/components/storefront.module.css`, `app/src/lib/i18n.ts`

**Interfaces:**
- Consumes: `op.batchRemaining`.
- Produces: `Storefront` prop `remaining: Record<ProductId, number>`, computed in `page.tsx` from `session`. No order data goes to the client.

- [ ] **Step 1: Pass `remaining`** from `page.tsx`.
- [ ] **Step 2: Product card.** Show "Sisa N" (EN "N left") under the price, and "Habis" (EN "Sold out") at 0, with the existing `productPaused` look. `updateQty` clamps at `remaining[id]`, the plus button is disabled at the cap, and the spinbutton `aria-valuemax` is the remaining count. When `remaining` drops below the cart quantity after a refresh, clamp the cart down in an effect.
- [ ] **Step 3: Refresh.** The existing 30 second `router.refresh()` effect runs when the store is paused or the step is `"shop"`. After a failed submit (`setError`), also call `router.refresh()` so the counts update.
- [ ] **Step 4: Copy.** Add `stockLeft` ("Sisa {n}" / "{n} left") and `stockOut` ("Habis" / "Sold out") to both locales.
- [ ] **Step 5: Verify** at 390px and 1440px, light and dark, ID and EN, with stock 5, stock 1 and stock 0 on one product. Check that a 1 unit stock disables plus after one tap.
- [ ] **Step 6: Commit** `feat: storefront shows batch stock`.

### Task 5: Verification

- [ ] **Step 1: Run** `npx tsc --noEmit`, `npm test`, `npm run lint`, `npm run build`. Expected: all clean, 90 or more tests passing.
- [ ] **Step 2: Run** `npm run e2e`. Expected: 26/26 on `le_nouette_e2e`. If a customer spec fails on stock, raise the seeded quota in `e2e/db.ts` rather than changing the spec.
- [ ] **Step 3: Reviewer pass** with `le-nouette-reviewer` using the Playwright kit (`audit.js`, `flow.js`), mobile 390 and desktop 1440, light and dark. Fix its findings, at most one more pass.

### Task 6: Docs and ship

- [ ] **Step 1: Run `le-nouette-docs`** to update `docs/product/inventory-model.md`, `storefront-experience.md`, `docs/technical/data-model.md`, `ui-requirements.md`, `implementation-status.md` (0.28.0 entry, mention that migration 0009 is not applied to production) and `changelog.md`.
- [ ] **Step 2: Commit and push** to `main` once verification passes. Production migration stays unapplied until the owner says so.
