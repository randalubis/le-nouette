# Batch stock on the storefront (design)

Status: approved by the owner on 10 December 2026. Size: project (one table, domain rules, two founder actions, storefront and Stok UI changes).

## Intent

Le Nouette sells in batches. Today the storefront does not know how many Milieu or Grande the owner can make for the current batch, and `createOrder` never refuses an order. The owner wants to enter a stock number per product for each batch, show customers what is left, and stop sales when it runs out.

## Goals

- The founder sets a total quota per product (Milieu, Grande) for the current batch.
- The storefront shows the remaining count on each product card ("Sisa N", "Habis" at 0).
- The quantity stepper cannot go above the remaining count. The server rejects any order that asks for more.
- When both products reach 0 remaining, the store pauses itself in the same transaction, which shows the existing sold-out popup.
- The founder can start a new batch for a product, which resets what counts as sold.

## Non-goals

- Auto-reopen. Entering new stock does not reopen the store. The owner presses "Buka pemesanan".
- Linking the quota to ingredient inventory, reservations or recipes. The quota is only a sales cap.
- Low-stock alerts, a Beranda attention row, or stock history. Add when asked.
- Reserving stock during checkout. Stock drops when the order is placed.

## Anti-goals

- Overselling the last unit when two buyers submit together.
- A cancelled order from an old batch adding units to a new batch.
- Exposing orders or customer data to the browser to compute stock.

## Constraints

- Orders, payments and stock live in Postgres through Drizzle. Every command runs inside `withDomainTransaction`, which takes a global advisory lock, loads state, runs a pure function from `operations.ts`, and writes the diff. A quota check inside `createOrder` is therefore race free with no extra locking.
- New tables need a hand-written migration plus a journal entry (see 0008). Apply to `le_nouette_dev` and `le_nouette_e2e` first. Production is applied only when the owner says so.
- Founder UI follows `docs/technical/founder-os-design-system.md`. UI changes are checked at 390px and 1440px, light and dark, with the Playwright kit.
- Storefront copy goes through `app/src/lib/i18n.ts` in both Indonesian and English.

## Approaches considered

- **A. Remaining counter.** A table stores `remaining` per product. Orders subtract, cancels add back if the order is newer than the last founder reset. Simple, but the number is stored state that can drift from the orders.
- **B. Quota minus sold (chosen by the owner).** A table stores `quota` and `started_at` per product. Remaining is computed as `quota` minus units in non-cancelled orders created at or after `started_at`. It cannot drift, and cancels and batch resets need no special handling. The cost is two founder actions (edit total, start new batch) instead of one.

## Design

**Data.** New table `batch_stock(product_id text primary key, quota integer not null default 0, started_at timestamptz not null default now())`, The migration inserts one row per product at quota 0 with `started_at` set to the migration time, so earlier orders never count as sold. A missing row (after an e2e or dev truncate) reads as quota 0 and `started_at` 1970-01-01. RLS on, no policies, like `buyers`. `State` gains `batchStock: Record<ProductId, { quota: number; startedAt: string }>`, loaded by `load-state.ts` and written by `diff-and-write.ts`.

**Domain (`operations.ts`).**
- `soldInBatch(state, productId)` sums `quantity` of items for that product across orders where `status !== "CANCELLED"` and `createdAt >= startedAt`.
- `batchRemaining(state, productId)` is `quota - soldInBatch`.
- `createOrder` fails with "Stok {product} tinggal {n}." when a requested quantity exceeds the remaining count, and with "{product} habis." when it is 0. After adding the order, if every product has 0 remaining, set `storeStatus` to `PAUSED` and add the audit event `AUTO_PAUSED_SOLD_OUT`.
- `setBatchQuota(state, productId, quota, now)` rejects a non-integer or negative number, and a number below the units already sold ("Total tidak boleh di bawah yang sudah terjual ({n})."). It keeps `startedAt`.
- `startNewBatch(state, productId, quota, now)` sets the quota and `startedAt = now`.
- Both write an audit event.

**Actions (`actions.ts`).** `setBatchQuotaAction` and `startNewBatchAction`, both founder only, both through `withDomainTransaction` and `revalidateAll()`.

**Storefront.** `app/src/app/page.tsx` passes `remaining: Record<ProductId, number>` to `Storefront`, computed on the server. No order data goes to the client. Each product card shows "Sisa N" or "Habis"; at 0 the card uses the existing disabled treatment. The stepper's `updateQty` clamps at `remaining`. While the store is open, the existing 30 second `router.refresh()` also runs on the shop step so the counts stay fresh. A rejected order shows the server message and refreshes the counts. Strings go in `i18n.ts` in both languages.

**Founder OS (Stok page).** A "Stok batch" card with one row per product: sold, remaining, a total input with "Simpan total", and "Mulai batch baru" that asks for the new total. Pending states use "Memproses...". Components and tokens come from the design system, with no hard-coded colors.

**Tests.** Unit tests in `domain.test.ts` for: remaining math, an over-order rejected, an exact-remaining order accepted, a cancel frees units, a new batch resets sold, an old-batch order is ignored after a reset, auto-pause when both reach 0 (and no pause when only one does), and an edit below sold rejected. An integration case for `createOrderAction` is left out because that case already fails on `after()` (see implementation status 0.26.0).

**Docs and process.** Version 0.28.0. The docs persona updates `inventory-model.md`, `storefront-experience.md`, `data-model.md`, `ui-requirements.md`, `implementation-status.md` and the changelog. Work runs engineer, designer, reviewer (Playwright) and docs, per `AGENTS.md`.

## Calls I made (owner can change)

- New products start at quota 0, so the owner sets numbers before reopening.
- The cap counts every order, including units that would be filled from Ready-to-Sell extras. To sell extras beyond the batch, raise the total.
- Editing the total below what is already sold is refused.
- The remaining count refreshes every 30 seconds while the store is open, plus on any rejected order. It is not live.
- Each product has its own batch start, so one product can restart without touching the other.

## Left to the builder

Exact component layout of the Stok card, label wording within the Indonesian and English copy, and the migration filename (next is 0009).
