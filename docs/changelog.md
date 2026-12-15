# Change Log

[← Product spec hub](./product-spec.md) · [← Technical spec hub](./technical-spec.md)

Merged, deduplicated history from the former `le-nouette-product-operating-specification.md` (§18) and `le-nouette-v1-technical-specification.md` (§23), which tracked the same dated decisions from two angles. Entries below combine both perspectives into one line per decision where they described the same change.

### 0.31.1 — 15 December 2026

- **Hero image warning fixed, and a founder warning when the store is OPEN with no stock.** Two changes. No migration and no DB change.
  - **Hero image.** On desktop, `.hero` is `position: sticky`. `next/image` with `fill` needs a relative, absolute or fixed parent. Next logged "Image with src /le-nouette/hero.png has fill and parent element with invalid position". The image now sits in an absolutely positioned `.heroImg` wrapper (`app/src/components/storefront.tsx`, `storefront.module.css`). The look does not change: cover, 47% 43%. The reviewer measured the hero image at 461x640 on desktop and 358x148 on mobile. The warning is gone at 1440, and the e2e output no longer shows it.
  - **OPEN with every quota at 0.** Setting the store to OPEN does not check stock. The founder could open the store with both batch quotas at 0, and customers still saw the sold-out popup. That happened in production on 15 December. The rule is now one function, `allSoldOut(state)` in `app/src/lib/domain/operations.ts`: every product's batch quota minus units sold is 0 or less. The storefront uses it to show the popup (`app/src/app/page.tsx`), and `pauseIfSoldOut` uses it to pause the store.
  - **Founder warning.** Beranda shows a danger banner when the store is OPEN and no product can be ordered: "Semua produk habis. Pelanggan melihat layar Habis. Isi stok batch". The link to Stok stays on one line (`.nowrap`). On Kalender, the store-status chip reads "Buka · stok habis" in the danger color instead of green "Buka". The panel copy says customers see the Habis screen until the batch stock is filled. Its header holds two buttons, "Isi stok batch" (primary, links to Stok) and "Jeda pemesanan" (quiet), in `.headerActions`. Design rules are in [design system §7.6, §7.10 and §7.12](./technical/founder-os-design-system.md).
  - **Tests.** `app/src/lib/domain/domain.test.ts` covers `allSoldOut`: every quota at 0 returns true, a quota of 5 returns false, and one product with stock left returns false.
  - **Review.** The reviewer persona ran the Playwright kit twice, at 390 and 1440, light and dark. Pass 1 scored 7/10. The fix link broke onto one word per line at 390, Kalender showed a green "Buka" above a red banner, and the copy was too long. Pass 2 scored 7/10. The Kalender link was 17px tall and read as body text. All of these are fixed. A final audit run (review3) shows no small tap targets, contrast failures, overflow or console errors on Beranda and Kalender in all four variants. That run is an audit, not a new reviewer score.
  - **Closed.** The hero image warning, and the "warn when the store is OPEN and every quota is 0" follow-up from 0.30.7.
  - **New Low follow-up.** At 1440 the console warns that `hero.png` and `milieu.png` were detected as LCP and suggests `loading="eager"`. `priority` does not seem to satisfy Next 16.3.5. The warning predates this release. See [prioritized follow-ups](./implementation-status.md#prioritized-open-follow-ups).
  - **Files.** `app/src/components/storefront.tsx`, `storefront.module.css`, `app/src/app/page.tsx`, `app/src/lib/domain/operations.ts`, `app/src/components/packing-panel.tsx`, `founder-boards.tsx`, `founder.module.css`, `app/src/lib/domain/domain.test.ts`.
  - **Verified locally.** `tsc`, lint, 92 unit tests, `npm run build`, and `npm run e2e` 28/28 on `le_nouette_e2e`. **Not verified:** production, which waits for the deploy.

### 0.31.0 — 15 December 2026

- **Storefront visual redesign (no behavior, DB, domain or i18n change).** The customer storefront gets a new layout and styling. Colors and tokens in `globals.css` are unchanged, and the storefront keeps its wine palette.
  - **Mobile first screen.** A full-bleed photo hero (`clamp(340px, 40dvh, 460px)`) sits directly under the header and fades into the catalog. The promise card and the first product card still show on the first screen. The header has a left-aligned wordmark and a right-side group: a ghost "Lacak" pill and an underlined ID/EN text toggle. Every tap target is 44px.
  - **Product cards.** A 3:4 photo sits under the name and copy, and the price and stepper share one row. A quiet stock line shows "Sisa N", or "Habis" at 0. A selected card has a wine ring, a tint and a count badge on the photo. A sold-out card is dashed and desaturated, with a "Habis" pill.
  - **Sticky bar.** The total is 20px bold, or 16px under 360px, where the arrow icon is also hidden. The bar slides in once.
  - **Desktop (900px and up).** The shell is 1120px wide. On the shop step the hero is pinned left and the catalog sits right. On the details step the form sits left and a sticky summary sits right. The sticky bar floats as a 560px card.
  - **Details step.** Fulfillment choices are cards with icon tiles. Fields are grouped in one card with 48px inputs. A pay-note banner sits in the summary.
  - **Success.** A filled check badge, a dashed order-number pill and a green WhatsApp notice.
  - **Tracking.** Only the order id (display font) and the card gap changed.
  - **Motion.** One entrance animation per screen. It is disabled under `prefers-reduced-motion`.
  - **Paused sold-out popup.** Only its inset top changed, from 68px to 64px, to match the new header height.
  - **Files.** `app/src/components/storefront.tsx` (JSX structure and classNames only: a `.tools` group in the header, restructured product cards, and a `.checkoutGrid` wrapper on the details step) and `app/src/components/storefront.module.css` (rewritten). Spokes: [storefront-experience §6.2](./product/storefront-experience.md) and [ui-requirements §13.8](./technical/ui-requirements.md).
  - **Migration.** None.
  - **Verified.** `tsc`, lint, `npm test` and `npm run build` pass. Playwright at 390, 320 and 1440, light and dark, on the shop, selected, details, validation error, success and tracking steps: no horizontal overflow and no console errors.
  - **Verified also:** `npm run e2e` 28/28. **Not verified.** The reviewer persona pass; the paused sold-out popup was not viewed after the redesign (its e2e case passes); a real Android device.

### 0.30.7 — 15 December 2026

- **Founder writes read their state in sequence, and the Telegram alert gets one retry.** Two fixes from the Vercel runtime logs of deployment `dpl_77gNvowGT9Pobsm6TKW6aSo3WPoR` (0.30.6).
  - **`loadState` reads run one after another.** `app/src/lib/db/load-state.ts` fired its 10 reads with `Promise.all`. Inside `withDomainTransaction` the executor is a transaction with one pg client, so the reads were concurrent on that client. POST `/founder/orders`, `/founder/stock` and `/founder/availability` logged `(node:8) DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0` four times, between 15:07 and 15:11 UTC. pg queues the reads today, so nothing failed. pg@9 would throw, and every founder action would break. `loadState` now awaits the 10 reads in turn, for both `db` and `tx`. The tables are small, so the storefront makes about 10 short round trips.
  - **One retry for the Telegram alert.** On POST `/` at 15:10:24 UTC, `notifyNewOrder` (`app/src/lib/notify.ts`) logged `Telegram notify failed: TimeoutError` for order LN-0044. The order was saved (and later cancelled), but the founder alert was lost, because the 5-second timeout had no retry. `notifyNewOrder` now retries once on a timeout or network error, HTTP 429 or 5xx. Other 4xx responses are not retried. Logs now say `Telegram notify failed (try N)`. **Trade-off:** if Telegram delivered the first message but replied late, the founder gets a duplicate alert. `app/src/lib/notify.test.ts` mocks `fetch`: a 200 makes one call; a timeout then a 200 makes two; a 502 then a 502 makes two; a 400 makes one.
  - **Production check of 0.30.6.** 24 parallel requests to `/`, `/founder` and `/founder/invoices` returned 200 or 307, with no errors logged. The storefront on 0.30.6 is confirmed in production. Founder pages after login still need the owner's check. The older error groups in the 24-hour window (300s and 30s timeouts, `toISOString` errors, `EMAXCONNSESSION`) all come from deployments before 0.30.6. None came from 0.30.6.
  - **Not a bug: sold-out overlay while the store is OPEN.** The overlay stays because both `batch_stock` quotas (Milieu and Grande) are 0 in production. The storefront takes "sold out" from the quota (`app/src/app/page.tsx`). The owner sets quotas in Founder OS, Stok, "Stok batch". A Low follow-up is in [implementation-status](./implementation-status.md#prioritized-open-follow-ups).
  - **Verified locally:** `tsc`, lint, 91 unit tests, `npm run build`, and `npm run e2e` 28/28 on `le_nouette_e2e`. The e2e output has no DeprecationWarning. **Not verified:** production for this release, which waits for the deploy. After the deploy, search the Vercel runtime logs for `DeprecationWarning` and `Telegram notify failed`.

### 0.30.6 — 15 December 2026

- **Production pooler exhaustion fixed by changing the database driver to node-postgres.** After 0.30.5 shipped, the founder reopened the store (PAUSED to OPEN), and the storefront showed "Halaman tidak bisa dimuat". The Vercel log for deployment `dpl_EvKSReQcD5DZassnsxEFeq9TM8fs` (0.31.0), `GET /` at 14:49 UTC, reads `(EMAXCONNSESSION) max clients reached in session mode - max clients are limited to pool_size: 15`. The error came from the orders query in `loadState`. Session mode allows 15 clients in total. Each Vercel instance keeps its sockets open, frozen instances included, so the visitors after the reopening used up all 15. The 0.31.0 storefront redesign changed styles and markup only, with no DB calls, and did not cause this.
  - **Fix.** `app/src/lib/db/client.ts` now uses `pg` (node-postgres, `^8.23.1`, with `@types/pg` as a dev dependency) through `drizzle-orm/node-postgres`. The connection is back on the transaction pooler, port 6543. `DATABASE_URL` is unchanged, and the 0.30.5 rewrite to port 5432 is removed. The pool uses `max: 3`, `idleTimeoutMillis: 10000` and `connectionTimeoutMillis: 10000`.
  - **Why node-postgres.** It sends one query at a time per connection, so nothing is pipelined through Supavisor. Pipelining caused the hangs and the wrong-shape rows in 0.30.2 to 0.30.5. postgres-js could not be made safe on this pooler. `max_pipeline: 1` still allows two queries in flight. `max_pipeline: 0` stops postgres-js from calling its `onexecute` hook, which breaks every transaction, because `begin` never gets a connection. node-postgres uses no prepared statements unless a query is named, so it needs no `prepare` option. Drizzle's node-postgres session keeps `timestamptz` and `date` as strings, as before.
  - **e2e helper.** `app/e2e/db.ts` (`resetDb`, `setQuota`) uses a node-postgres `Pool` with `max: 1`, so its transactions type-check against the app's `Db` and `Tx` types.
  - **Left for later.** The `postgres` package is still in `package.json`. No app or e2e code imports it now. Removing it is a later cleanup.
  - **Open, not changed.** The production `DATABASE_URL` has no `sslmode`, so the app talks to the pooler without TLS. This predates 0.30.6. The 0.31.0 e2e run also logs a Next.js warning: `next/image` with `fill` on `/le-nouette/hero.png` sits in a parent with `position: sticky`. Recorded as a Low item in [implementation-status](./implementation-status.md#prioritized-open-follow-ups).
  - **Verified:** `tsc`, lint, 90 unit tests, `npm run build`, and `npm run e2e` 28/28 on `le_nouette_e2e`. **Production:** the storefront is confirmed on deployment `dpl_77gNvowGT9Pobsm6TKW6aSo3WPoR` (see 0.30.7). Founder pages after login still need the owner's check. Open Invoice, Kalender, Stok and Keuangan on the live site, and check Vercel runtime logs for `EMAXCONNSESSION` and for hangs.

### 0.30.5 — 15 December 2026

- **Production timeouts: database connections moved to the session pooler.** Production `DATABASE_URL` points at Supabase's transaction pooler (Supavisor, `aws-0-ap-southeast-1.pooler.supabase.com:6543`). postgres-js pipelines queries on one connection. `max_pipeline: 1` from 0.30.2 did not stop this: postgres-js does not count the active query in `sent`, so a second query still goes out while the first is in flight. With `max: 3` and `loadState`'s 10 parallel reads, pipelining was constant.
  - **Evidence:** on deployment `dpl_8CDckK5KQmg4Z12w7QT4cnZiJLnL` (0.30.4), between 14:20 and 14:29 UTC, `[db-watch]` lines on `/` and `/founder` showed `loadState` queries (`ready_product_movements`, `store_status`, `reservations`) sent and never answered, followed by "Task timed out after 30 seconds". Other requests failed with "TypeError: a.toISOString is not a function" in Drizzle's date mapper, which means rows of the wrong shape. At the same time, `pg_stat_activity` showed the Supavisor backends idle, with those exact queries finished. Postgres answered, but the answer did not reach the client that asked, and some answers reached the wrong client. This matches an open postgres-js issue about hung pools through Supavisor transaction mode ([porsager/postgres#970](https://github.com/porsager/postgres/issues/970)). The 0.30.0 loading skeletons made it visible: `loading.tsx` makes every founder nav link prefetch its route, which raised concurrency on the pooler.
  - **Fix (`app/src/lib/db/client.ts`):** the URL is rewritten from `.pooler.supabase.com:6543/` to `.pooler.supabase.com:5432/`, which is Supavisor session mode. Session mode pins one backend to each client connection, so pipelined answers come back on the socket that sent them. Local and e2e URLs have no `:6543`, so they are unchanged. Removed: `max_pipeline` and the temporary `[db-watch]` debug hook and `onclose` handler. The hook also made postgres-js attach query parameters, which can include customer names and WhatsApp numbers, to error logs. Kept: `prepare: false`, `max: 3`, `idle_timeout: 10`, `connect_timeout: 10`, and `maxDuration` 30 in the root layout and the three route handlers.
  - **Trade-off:** session mode counts every client connection against the pooler pool size. `max: 3` per instance keeps that small. If "max clients reached in session mode" errors appear, lower `max`, or raise the pool size in Supabase (Database settings, Connection pooling).
  - **Data check:** the production tables are small (the largest has 173 rows) and the database looked healthy, so this is not a load or slow-query problem.
  - **Verified locally:** `tsc`, lint, 90 unit tests and `npm run build`. **Not run:** `npm run e2e`, because the local URL has no `:6543` and the change does nothing locally. **Not verified:** production. Confirm after deploy by opening Invoice, Kalender, Stok and Keuangan on the live site and checking Vercel runtime errors.

### 0.30.4 — 15 December 2026

- **Production timeouts: shorter route timeout and a temporary diagnostic.** On 15 December, production `/`, `/founder` and every founder tab hit "Task timed out after 300 seconds" in bursts, including on the 0.30.3 deployment, so the 0.30.3 pool cap did not fix it. Vercel runtime errors show 58 timeouts in 7 days (the first on 23 September). All were full 300-second hangs, and none was a database error. Supabase (ap-southeast-1) looked healthy: 18 of 60 connections in use, no locks, no active queries, no Postgres errors, and `statement_timeout` at 2 minutes. Supavisor logged client sockets closed in state "idle (transaction)" when functions were killed. A pool deadlock inside transactions was ruled out, because every `db.transaction` uses `tx` throughout.
  - **Local repro did not hang.** With the production options (`max_pipeline: 1`, `max: 3`) and with postgres-js defaults, 2 and 8 concurrent `loadState`-shaped jobs, a 60-job burst, and killing all pooled backends server-side followed by new queries all completed with no hang. So local tests did not show that `max_pipeline: 1` stalls transactions. The fault seems to depend on Supavisor behaviour that cannot be reproduced locally.
  - **Route timeout:** `export const maxDuration = 30;` in the root layout (`app/src/app/layout.tsx`), and the same export in the three route handlers `/founder/export/csv`, `/founder/export/xlsx` and `/founder/invoices/[id]/pdf`, because the layout export does not cover route handlers. The build manifest (`.next/server/functions-config-manifest.json`) shows 30 for every page and the three handlers. A hang now fails after 30 seconds, not 300.
  - **Temporary diagnostic (`app/src/lib/db/client.ts`):** a `debug` hook records the last query sent on each connection, and `onclose` forgets it. A 5-second unref'd interval logs `[db-watch] connection N open Ns after its last query was sent: <first 80 chars of query>` for any connection still open 20 seconds after its last send. `idle_timeout: 10` closes idle connections, so a connection still open after 20 seconds is waiting for an answer. The hook also makes postgres-js attach query text and parameters to query errors, so error logs can include parameters such as customer names or WhatsApp numbers. Remove the diagnostic once the cause is fixed.
  - **Reading the logs:** a `[db-watch]` line means a query was sent and never answered, which points at the pooler. Next, try the session pooler (port 5432) or a direct connection through `DATABASE_URL`, which only the owner can change in Vercel. A timeout with no `[db-watch]` line means the query was never sent, so look in the app or the pool queue.
  - **Verified locally:** `tsc`, lint, 90 unit tests and `npm run build`, which shows `maxDuration` 30 on all pages and the three route handlers. The watchdog ran against `le_nouette_dev` through the real `client.ts`: after one normal query and 25 seconds idle, no line was logged; a 27-second `select pg_sleep(27)` logged exactly one line, at 25 seconds. `npm run e2e` 28/28 on `le_nouette_e2e`. **Not verified:** production. Next step after deploy: open Invoice, Kalender, Stok and Keuangan on the live site, then search Vercel runtime logs for "db-watch" and check runtime errors. Hobby keeps only 1 hour of runtime logs, so check soon after reproducing.

### 0.30.3 — 15 December 2026

- **Production: every tab loads slowly or never after the Invoice tab is opened first.** Not reproducible locally. A production build against the local database loads every tab in about 100 ms, in either order, on desktop and mobile, and prefetching runs no `getState()` queries. The cause is probably on the pooler side. Supavisor (Supabase's transaction pooler, `mode: transaction`) has a small shared pool, and each Vercel instance opened up to 10 connections. The Supavisor log shows about 17 client connections opened at once for one person's page loads and 135 client sockets closed in about 40 minutes, but no explicit pool-limit error, so this is not proven. `app/src/lib/db/client.ts` now uses `max: 3` (a transaction holds one connection, and `loadState`'s 10 reads still finish quickly), `idle_timeout: 10` (frozen instances held their connections) and `connect_timeout: 10` (fail fast instead of hanging), alongside `max_pipeline: 1` from 0.30.2.
  - **Verified locally:** `tsc`, lint, 90 unit tests, `npm run e2e` 28/28, headless UAT on a production build (desktop and mobile, tabs with and without the Invoice tab first, all under 500 ms), and 40 simultaneous full-page requests finishing in 528 ms, all 200. **Not verified:** production, because the fault only occurs through the pooler. Confirm by opening Invoice first, then each other tab, and check Vercel runtime errors. If it still stalls, check the pool size under Supabase Database settings, Connection pooling, or switch `DATABASE_URL` to the session pooler or direct connection.

### 0.30.2 — 15 December 2026

- **Production crash fix: one query per database connection at a time.** On 15 December, `/founder/invoices` and `/founder/availability` threw `reading 'toISOString'` / `a.toISOString is not a function` in Drizzle's date mapper, and `/founder/stock` and `/founder/finance` timed out after 300s. The production `invoices` table and data were valid, and the production build rendered correctly against a local database. A temporary diagnostic (0.30.1) never fired, which showed the failure was in `getState()`, not in the invoice query. postgres-js pipelines up to 100 queries down one connection (`max_pipeline` 100), `loadState` fires 10 reads at once, and Supabase's transaction pooler (Supavisor) cannot track pipelined queries, so rows came back with missing or mis-typed columns and some queries never answered. `app/src/lib/db/client.ts` now sets `max_pipeline: 1`; the option works at runtime but is missing from postgres-js's typings, hence a cast. The 0.30.1 diagnostic was removed.
  - **Verified locally:** `tsc`, lint, 90 unit tests, `npm run build`, `npm run e2e` 28/28; `max_pipeline` reads back as 1. **Not verified:** that production is fixed. The failure only occurs through the pooler, so confirm by opening Invoice, Kalender, Stok and Keuangan on the live site and checking Vercel runtime errors.
  - **e2e:** the logout test now waits for the loading skeleton to disappear. The skeleton (0.30.0) draws a real Keluar button that is not hydrated yet, so the click could be lost (1 of 2 runs failed before the wait; 3 of 3 passed after).

### 0.30.0 — 15 December 2026

- **Per-page loading skeletons:** on a refresh or slow navigation, `/founder/*` used to stream one generic centered card, which looked like the login screen before the real page appeared. Each route now has its own `loading.tsx` that renders the real `FounderShell` (sidebar, title, subtitle, active nav, mobile nav) around placeholder content shaped like that page: stat tiles and panels for Beranda, Stok and Keuangan; a tab bar and order cards for Pesanan; panels for Kalender, Invoice, Buat Invoice, Edit Invoice and Pengaturan. The placeholders pulse slowly, and only when the visitor has not asked for reduced motion. Shared pieces live in `app/src/components/founder-skeleton.tsx`. The skeleton titles must match each page's own `FounderShell` props. No domain, DB or copy change.
  - **Verified:** `tsc`, lint, 90 unit tests and `npm run build`. Beranda, Pesanan and Keuangan skeletons were captured at 390 and 1440, light and dark, with a temporary 4s delay in each page (reverted, not committed). The other routes' skeletons were not viewed. `npm run e2e` 28/28 on `le_nouette_e2e` (mobile and desktop).

### 0.29.0 — 15 December 2026

- **Founder OS unslop pass (shell, Beranda, shared cards):** A visual pass with no behavior change. The sidebar rows are 36px with 2px gaps and 18px icons, and the active icon is no longer filled. Weights are 400, 500 and 600 only. Page titles are 24px, and large figures lost their negative tracking. Geist Mono carries order IDs, order meta, list-row values and ledger figures. Light mode now has one accent, deep sage (`--wine` `#3d5a43`), where the primary was slate. Borders are translucent hairlines. Radii are 16 for cards, 10 for controls and 12 for inner tiles. Spacing is on the 4px grid. Icons are one size per role. Buttons and tabs transition named properties on one easing curve, and page content fades in once. The red alert tile is now a surface tile with a red border and figure. Neutral metric figures use the ink color, not the accent. At 1100px and wider the Beranda stat row gives the hero tile 1.6 parts to 1 for each other tile.
  - **Packing slip:** the Beranda "Batch packing berikutnya" panel renders as a slip, with a dotted-leader ledger, a perforation and the same data as before. List rows use a dotted rule between them. Design: [design system §7.21](./technical/founder-os-design-system.md#721-packing-slip-and-ledger-rows-0290).
  - **Not changed:** the storefront, `/login`, the invoice wizard's own CSS, and every domain, DB and copy string. The e2e check for "Semua batch selesai." still matches.
  - **Verified:** `tsc` clean, lint clean, 90 unit tests, `npm run build` ok, `npm run e2e` 28/28 on `le_nouette_e2e`. The Playwright audit (390 and 1440, light and dark) shows 0 contrast failures, no horizontal overflow and no console errors. The only new small-target flags are the 8 desktop sidebar rows (design system §8.1). Pages were viewed at 320, 390 and 1440. The reviewer persona did not run.
  - **Open (Low):** `/login` and the invoice wizard keep the old slate primary, so the login button and the wizard stepper differ from the rest of Founder in light mode. The kit's tap-target check also flags the sidebar rows. The Beranda batch panel leaves empty space under it beside a long attention list.
  - **Files:** `app/src/components/founder.module.css`, `founder-shell.tsx`, `packing-panel.tsx`, `founder-boards.tsx`, `order-board.tsx`, `ui/metric-card.module.css`, `ui/list-row-card.module.css`, `ui/action-card.module.css`, `app/src/app/layout.tsx` (adds Geist Mono).

### 0.28.0 — 10 December 2026

- **Batch stock: a sales cap per product for the current batch:** The founder sets a total for Milieu and Grande on the Stok page. The storefront shows how many are left ("Sisa N"), or "Habis" at 0. The stepper cannot go above what is left, and the server refuses any order that asks for more. When both products reach 0, the store pauses itself, and the sold-out popup from 0.27.0 shows. Entering new stock does not reopen the store; the owner presses "Buka pemesanan". See [inventory-model §10.9](./product/inventory-model.md#109-batch-sales-cap-0280), [storefront-experience §6.2–6.3](./product/storefront-experience.md), [ui-requirements §12.4 and §13.1](./technical/ui-requirements.md) and [data-model §6.23](./technical/data-model.md#623-batch_stock).
  - **Count:** `remaining = quota − units in non-cancelled orders created at or after started_at`. The running count is never stored. A cancel gives its units back, and a reset means orders from the old batch no longer count. Each product has its own `started_at`, so one product can restart without touching the other.
  - **Founder actions:** `setBatchQuotaAction` edits the total. It keeps `started_at` and is refused below the units already sold ("Total tidak boleh di bawah yang sudah terjual (n)."). `startNewBatchAction` sets the total and `started_at` to now, which resets the sold count for that product. Both are founder-only, run in `withDomainTransaction`, and write `BATCH_QUOTA_SET` or `BATCH_STARTED` to the audit log.
  - **Auto-pause:** `createOrder` and both founder actions use the same check. When every product is at 0 remaining, the stored status becomes `PAUSED` in the same transaction, and `AUTO_PAUSED_SOLD_OUT` is audited. `app/src/app/page.tsx` also shows the sold-out popup when every product is at 0, even if the stored status is still `OPEN`.
  - **Refused orders:** the server message is Indonesian ("Stok {produk} tinggal {n}." or "{produk} habis."). The storefront maps those two patterns to English (`localizeStockError`). Other server errors stay Indonesian. The counts refresh every 30 seconds while the store is open, and after a rejected order. The refresh is not live.
  - **Stok page:** the "Stok batch" card (`BatchStock` in `founder-boards.tsx`) shows sold, remaining and a total field for each product, with "Simpan total" and "Mulai batch baru". The second action asks for confirmation first. Design: [design system §7.20](./technical/founder-os-design-system.md#720-stok-batch-card-batchstock-in-founder-boardstsx).
  - **Migration 0009** (`app/drizzle/0009_batch_stock.sql`, hand-written, with journal entry): new `batch_stock` table (`product_id`, `quota`, `started_at`), RLS on with no policies, like `buyers`. It inserts both products at quota 0 with `started_at` set to the migration time, so earlier orders never count as sold. **Applied to local `le_nouette_dev` and `le_nouette_e2e` only. Not applied to production.**
  - **Production note:** 0009 was applied to production on 10 December 2026 and both products sit at 0, so the storefront shows sold out until the founder sets totals in Stok. The code is deployed by pushing `main`.
  - **Reset:** `resetSeedAction` deletes `batch_stock` rows. A missing row reads as quota 0 with `started_at` 1970-01-01, so a reset store shows sold out until the totals are set.
  - **Design calls (owner can change):** new products start at 0, so totals are set before reopening. The cap counts every order, including units that would be filled from Ready-to-Sell extras; to sell extras beyond the batch, raise the total. An edit below what is already sold is refused. The remaining count is not live.
  - **Not linked to:** ingredient stock, reservations, recipes, or stock held during checkout. The cap is a sales limit only. The Medium row about ingredient overselling (`createOrder` never checks ingredient stock) is unchanged.
  - **Files:** `app/src/lib/domain/operations.ts`, `actions.ts`, `app/src/lib/db/schema.ts`, `load-state.ts`, `diff-and-write.ts`, `app/src/app/page.tsx`, `app/src/components/storefront.tsx`, `storefront.module.css`, `founder-boards.tsx`, `founder.module.css`, `app/src/lib/i18n.ts`, `app/drizzle/0009_batch_stock.sql`, `app/drizzle/meta/_journal.json`, `app/drizzle/seed.ts`, `app/drizzle/dev-seed.ts`, and tests `domain.test.ts`, `export.test.ts`, `notify.test.ts`, `app/e2e/customer.spec.ts`, `app/e2e/db.ts`.
  - **Verified:** `tsc` clean, 90 unit tests, lint clean, `npm run build` ok, `npm run e2e` 28/28 on `le_nouette_e2e`. Reviewer pass 1 scored 7/10; pass 2 scored 8/10 (ship). The design system §7.20 matches `founder.module.css`.
  - **Open (Low):** a sold-out card dims only the photo, and its text stays full contrast (the reviewer suggested a stronger cue). The cart shrinks silently when a refresh lowers "Sisa N". Whether "Sisa N" should show only at or below a threshold is an owner decision (it shows always now). The Android device re-check from 0.27.0 is unchanged and still open. See [prioritized follow-ups](./implementation-status.md#prioritized-open-follow-ups).

### 0.27.0 — 10 December 2026

- **Sold-out popup replaces the paused banner (storefront, `storeStatus` PAUSED):** When the store is paused, the small "Pemesanan ditutup sementara" banner is gone. A non-closable popup covers the shop step instead. The card is dark wine with cream text. The hero photo fills the top under a wine-deep gradient shade, and the eyebrow and title sit over the photo, as on the page hero. The body text is below. The copy follows the language picked with the header ID/EN switch (Bahasa Indonesia by default). Switching language while the popup is open swaps the text live. See [storefront-experience §6.3](./product/storefront-experience.md#63-availability-facing-behavior) and [ui-requirements §13.7](./technical/ui-requirements.md#137-paused-store-sold-out-popup-0270).
  - **Layout:** the popup is at least 50dvh tall and at most 520px wide. It sits below the sticky header (z-index 15, header 20), so the Lacak button and the ID/EN switch stay usable. Shop content is `inert` while paused. There is no close button, and Esc does nothing.
  - **Stamp and WhatsApp button:** a white "SOLD OUT" seal sits on the photo's top-right corner, `aria-hidden`. The seal is the owner's artwork, `app/public/le-nouette/stamp.png` (1254x1254, transparent PNG). It renders through `next/image` at 120px wide, or 72px under 360px viewport width, tilted -8deg, with a drop shadow. The seal is English-only and shows in both languages. Below the body, a WhatsApp button ("Kabari aku batch berikutnya" / "Notify me about the next batch") opens `wa.me` with a prefilled message. The number comes from `NEXT_PUBLIC_WHATSAPP_NUMBER`, and the button is hidden when that variable is unset. There is no backend, and nothing is stored.
  - **Motion:** only under `prefers-reduced-motion: no-preference`. The card fades up on entry, the photo zooms slowly over 14 seconds, and the stamp pops in.
  - **Photo seam (Android Chrome):** a thin light line showed between the photo and the dark wine text at fractional pixel sizes. The zoom-animated, scaled photo bleeds a 1px row past the fractional clip edge. The photo now sits in `.soldOutImg`, which stops 6px short of the bottom of the photo area. The gradient shade is solid wine-deep from 90%, the body overlaps the photo by 1px, and the photo container has a wine-deep background.
  - **Scope:** the shop step only. Tracking, details and success are unaffected.
  - **Reopen:** while paused, the page calls `router.refresh()` every 30 seconds (`REOPEN_POLL_MS`). The popup disappears on its own after the founder reopens the store, measured at about 30 seconds.
  - **Promise line:** the "open for orders" promise line is hidden while paused. The hero subtitle was already hidden.
  - **Files:** `app/src/components/storefront.tsx` (overlay markup, `REOPEN_POLL_MS`, title, body and notify button read through `t()`, stamp `next/image`, module-level `waLink` shared with tracking), `app/src/components/storefront.module.css` (`.soldOutLayer`, `.soldOut`, `.soldOutPhoto`, `.soldOutImg`, `.soldOutShade`, `.soldOutHead`, `.soldOutStamp`, `.soldOutBody`, `.soldOutCta`, reduced-motion block; `.promisePaused` removed), `app/src/lib/i18n.ts` (`soldOutTitle`, `soldOutBody`, `soldOutNotify` and `waNotifyMessage` added to both locales; `pausedTitle` and `pausedSub` removed from both locales), `app/public/le-nouette/stamp.png` (new static asset).
  - **Migration:** none. No DB change. The server still rejects new orders while paused (`operations.ts`).
  - **Verified:** `tsc --noEmit`, lint, 82 unit tests and `npm run build` pass. Browser check at 390px, 1440px and 320px, in light and dark, in ID and EN. The popup is 50% of viewport height at 390px and 1440px, and 61% at 320x568, where the CTA label wraps. No clipping or overflow. The photo seam was pixel-scanned at five phone sizes at 2.625 device scale, animation on and off: no seam row.
  - **Not verified:** `npm run e2e`; reviewer persona pass; a re-check on a real Android device (owner to confirm).

### 0.26.0 — 19 November 2026

- **Invoice buyer directory (owner request):** the invoice wizard's "Pembeli" step suggests earlier buyers as the owner types a name. Picking one fills phone and address. Typing a new name works as before. Creating or editing an invoice saves its buyer to a new `buyers` table when the phone is valid. A known phone keeps its stored name and takes the newest address; an empty address never erases a stored one. Invoices stay immutable snapshots. Founder-only. See [data-model §6.22](./technical/data-model.md#622-buyers) and [security §15.3](./technical/security.md#153-sensitive-data).
  - **Search:** `searchBuyersAction` (founder-only) starts at 2 characters, debounces 200 ms, prefix-matches the name, and returns at most 8 buyers, newest first. The combobox is documented in [design §7.19](./technical/founder-os-design-system.md#719-buyer-search-combobox).
  - **Backfill:** migration `app/drizzle/0008_buyers.sql` creates the table with RLS enabled and no policies. It loads buyers once from non-cancelled orders and from invoices, keeping the most recent row per valid phone.
  - **Migration status:** 0008 is applied to local `le_nouette_dev` and `le_nouette_e2e`, and to production (Supabase `xvbloiuwedrpcrjjusky`) on 19 November 2026. The production backfill created 9 buyers with 9 distinct phones, RLS is on with no policies, and the order and invoice row counts did not change. Migration 0007 is still unapplied in production.
  - **Reset and seed:** `resetSeedAction` and the dev seed clear `buyers`.
  - **Files:** `app/drizzle/0008_buyers.sql`, `app/drizzle/meta/_journal.json`, `app/src/lib/db/schema.ts`, `app/src/lib/db/buyers.ts` (new), `app/src/lib/domain/buyers.ts` (new), `app/src/lib/domain/buyers.test.ts` (new), `app/src/lib/domain/invoice-actions.ts`, `app/src/lib/domain/actions.ts`, `app/src/lib/db/actions.integration.test.ts`, `app/src/components/buyer-combobox.tsx` (new), `app/src/components/invoice-wizard.tsx`, `app/src/components/invoice.module.css`, `app/drizzle/dev-seed.ts`.
  - **Verified:** `tsc` clean, 82 unit tests pass, lint clean, `npm run build` ok, `npm run e2e` 26/26 on `le_nouette_e2e`. Browser-checked at 390px and 1440px, light and dark.
  - **Review:** reviewer pass scored 6/10 with 12 findings. All engineer and designer findings are fixed except one deferred minor: no loading state and no visible search-error state.
  - **Not passing:** `npm run test:integration` runs 6 tests, 5 pass and 1 fails. The failing case is the `createOrderAction` persistence test, "after was called outside a request scope". It comes from 0.25.0 and is unrelated to the directory. It is listed as Medium in the [prioritized follow-ups](./implementation-status.md#prioritized-open-follow-ups).

### 0.25.0 — 14 October 2026

- **Telegram push to the founder on every new customer order:** after a new order is created, the founder's Telegram chat receives a short message: order id, customer first name only, item count, total (Rp), pickup or delivery, and ready date. No phone, address or note is sent, because Telegram is a third-party service. No founder link is included (no site-URL env exists). See [notifications-and-reporting §16.3](./technical/notifications-and-reporting.md#163-founder-telegram-push-new-orders-0250).
  - **Trigger:** `createOrderAction` (`app/src/lib/domain/actions.ts`) calls `notifyNewOrder` through `after()` from `next/server`, only for a newly created order. A retried submit with a duplicate `idempotencyKey` does not notify again.
  - **Behaviour:** silent no-op when `TELEGRAM_BOT_TOKEN` or `TELEGRAM_CHAT_ID` is unset. 5-second timeout. Never throws; logs the failure without the token.
  - **Files:** `app/src/lib/notify.ts` (new; `formatNewOrderMessage` pure, `notifyNewOrder`), `app/src/lib/notify.test.ts` (new), `app/src/lib/domain/actions.ts`, `app/package.json` (`npm test` script), `app/.env.example` (commented `TELEGRAM_*` vars).
  - **Migration:** none. No DB change.
  - **Verified:** unit tests (79 passing, reported). **Not verified** against the live Telegram API.
  - **Deploy:** production needs `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` set in Vercel, then a redeploy. Until both are set the feature does nothing.
  - **Out of scope (backlog):** cancel and payment pings, retry or queue on failed sends, cron reminder for unattended orders, founder link in the message.

### 0.24.0 — 11 October 2026

- **Early delivery dispatch with one confirm (owner request):** a delivery order can be marked dispatched ("Tandai Dikirim") before its `current_ready_date` after a founder confirm. **This revises the LOCKED rule in [fulfillment-scheduling §7.1](./product/fulfillment-scheduling.md) that dispatch may occur on that date only.** The new server flag `allowEarly` is separate from `allowUnpaid`; `allowUnpaid` still does not bypass the date. `current_ready_date` is unchanged, so the original promise stays visible. The server cannot verify the confirm, same as `allowUnpaid`.
  - **Audit suffixes:** single `ORDER_DISPATCHED[:UNPAID][:EARLY]`; bulk `ORDERS_DISPATCHED[:UNPAID=<ids>][:EARLY=<ids>]`.
  - **Files:** `app/src/lib/domain/operations.ts`, `actions.ts`, `app/src/components/order-board.tsx`, `app/src/lib/domain/domain.test.ts`; docs in `docs/product/` and `docs/technical/`.
  - **Migration:** none.
  - **Verified:** `tsc --noEmit` clean, 78 unit tests, lint and `npm run build` pass.
  - **Not verified:** `npm run e2e` (blocked by a stray dev server on port 3000); browser check at 390px and 1440px, light and dark; reviewer pass.
  - **Uncommitted state:** the 0.23.0 single-pickup work is still uncommitted, and migration `app/drizzle/0007_pickup_single.sql` is still not applied to production. 0.24.0 does not change either.

### 0.23.0 — 11 October 2026

- **Single pickup option (Mandiri and BI merged into "Pickup"; fulfillment values `PICKUP` | `DELIVERY`):** Storefront shows "Ambil sendiri" (hint: "Gratis, lokasi kami konfirmasi lewat WhatsApp") and no office is named. The founder confirms the pickup location over WhatsApp; the WhatsApp pickup line is "Pengambilan: kami kirim lokasinya lewat chat ini." Founder order filter chips derive from the new labels. Migration `app/drizzle/0007_pickup_single.sql` (`UPDATE orders SET fulfillment='PICKUP' WHERE fulfillment IN ('PICKUP_MANDIRI','PICKUP_BI')`, hand-written, with journal entry). `normalizeFulfillment()` in `app/src/lib/domain/operations.ts` maps legacy values to `PICKUP` until 0007 is applied everywhere.
  - **Migration status:** applied to local `le_nouette_dev` only. **Not yet applied to production** (`xvbloiuwedrpcrjjusky`). It must be applied before or together with the deploy; afterwards confirm with a read-only `SELECT fulfillment, count(*) FROM orders GROUP BY 1`.
  - No DB CHECK on `orders.fulfillment` (Low, unchanged).
  - Files: `app/src/lib/domain/operations.ts`, `whatsapp.ts`, `app/src/lib/i18n.ts`, `app/src/components/storefront.tsx`, `order-board.tsx`, `founder-boards.tsx`, `app/drizzle/seed.ts`, `app/drizzle/dev-seed.ts`, `app/drizzle/meta/_journal.json`, `app/drizzle/0007_pickup_single.sql`, and tests `domain.test.ts`, `whatsapp.test.ts`, `export.test.ts`, `actions.integration.test.ts`, `app/e2e/founder.spec.ts`.
  - Verified: `tsc --noEmit` clean, 77 unit tests, lint and `npm run build` pass; `npm run test:integration` 2/2 on `le_nouette_dev`; `npm run e2e` 26/26 passed before the last wording change but was **not re-run after it** (port 3000 dev server blocked it). Reviewer pass 1 scored 6/10 (legacy-value issues, fixed afterwards; not re-reviewed).

### 0.22.0 — 9 October 2026

- **Founder OS UI pass on seeded data (responsive fixes, bulk bar, order cards, invoice list, Pengaturan, tokens, pending and route states; no migration):** Closes the 0.21.0 Top UI reviewer rows (except the stock domain gap, now a Medium row). Reviewer pass 1 on `le_nouette_dev` scored 7/10; after the fixes pass 2 scored 8.5/10 (SHIP). Three small fixes after pass 2 (S1 to S3) were measured by the engineer and not re-reviewed.
  - **Beranda and bottom nav:** no overflow at 320px (grid tracks `minmax(0,1fr)`, `min-width: 0`, wrapping); bottom nav labels fit 320, 340 and 360px; the hero shows full Rupiah (`shortMoney` deleted); attention rows use a three-column grid with a 44px anchor and an underlined quiet "Pesan ulang".
  - **Keuangan:** odd tiles span the row, the hero is one column with an auto-fit tile row on desktop, and money values are fluid (`cqi`).
  - **Bulk dispatch bar:** the list has bottom padding so the mobile bar (102px) does not cover cards; the desktop bar is one compact row (about 66px).
  - **Order cards:** "Buat Invoice" is a left-aligned footer text link; desktop Siap Diserahkan cards align through subgrid, with a flex fallback.
  - **Stock and dates:** negative stock shows "0" with "Kurang ..." (`formatAvailable`/`formatShortage` in `catalog.ts`). The cause was the dev seed over-reserving 25 g of cheese, but `createOrder` never checks stock before reserving, which is a real gap. `formatDateTime` in `schedule.ts` prints "9 Okt, 11.20" and the year only when it is not the current year.
  - **Invoice list:** cards up to 1279px, table from 1280px (Aksi wraps to two rows at 1280 to 1439px); buttons use `.btn`; the `.act` class is removed; 320px overflow fixed.
  - **Pengaturan and wizard:** the form uses two columns at 1000px and up; the logo uses a "Pilih berkas" file picker; wizard step pills are a 2x2 grid at 360px and below.
  - **Tokens and focus:** one global focus ring (`--focus-width`, `--focus-offset`) plus `--side-ring`; `--alert-*` is replaced by `--danger-*` (`--danger-line` added); side, hero, hover, shadow and nav tokens are defined. The bulk checkbox uses the `.check`/`.pickBox` pattern.
  - **Pending and route states:** "Memproses..." and disabled buttons while a write runs (order board, Stok, Kalender, store status, packing, invoice row actions, reset tool with an inline `role="alert"` error). New `founder/loading.tsx`, `founder/error.tsx`, `app/error.tsx`, `app/global-error.tsx` (Next 16.3.5 passes `retry`) and a styled `app/not-found.tsx`, all on the global `.route-state`/`.route-card` classes.
  - **Dev seed:** 15 orders (`LN-0015` is a second unshipped delivery order for bulk select); cheese stock raised so only the pouch is low; dispatch and complete timestamps fixed (the seed reset was failing).
  - **e2e:** the founder logout step waits for the menu, because `loading.tsx` streams a skeleton first (1 of 3 runs had flaked before).
  - Files: `app/src/components/founder.module.css`, `invoice.module.css`, `globals.css`, `ui/metric-card.module.css`, `ui/action-card.module.css`, `ui/list-row-card.module.css`, `order-board.tsx`, `founder-boards.tsx`, `packing-panel.tsx`, `invoice-row-actions.tsx`, `settings-form.tsx`, `reset-session.tsx`, `lib/domain/catalog.ts`, `lib/domain/schedule.ts`, `lib/domain/domain.test.ts`, `app/drizzle/dev-seed.ts`, `app/e2e/founder.spec.ts`, and the new `app/src/app/error.tsx`, `founder/error.tsx`, `founder/loading.tsx`, `global-error.tsx`, `not-found.tsx`.
  - Verified: `tsc`, 76 unit tests, lint, `npm run build`, `npm run e2e` 26/26 (run twice) on `le_nouette_e2e`, `npm run test:integration` 2/2 on `le_nouette_dev`, `npm run dev:db:reset` ok. Not verified: the error, global-error and loading screens were code-reviewed only; the S1 to S3 fixes were not re-reviewed; the flex fallback for subgrid was not exercised. Open items are in the [prioritized follow-ups](./implementation-status.md#prioritized-open-follow-ups).

### 0.21.0 — 9 October 2026

- **Local dev database and reset-tool guard (tooling and data safety; no customer-facing change):** Local development moves to `le_nouette_dev` (local Homebrew Postgres). `npm run dev:db` creates the database, enables pgcrypto, applies `drizzle/0*.sql` and seeds it (idempotent); `npm run dev:db:reset` reseeds. The seed has 14 fake orders `LN-0001`..`LN-0014` covering every Pesanan card state, 3 invoices (one paid), company settings, low-stock rows, 5 ready-to-sell units and 2 calendar rows. `app/.env.development.local` (gitignored) holds the local `DATABASE_URL`, a throwaway login and a random session secret; `next dev` loads it ahead of `.env.local`. `app/src/lib/db/local-guard.ts` (`assertLocalDb`) is used by the dev seed, `db:seed` and `test:integration`, which no longer load `.env.local`. `resetSeedAction` on a non-local database requires a matching `RESET_TOOL_SECRET`, and the reset now also deletes invoices and invoice counters (closes the Medium reset-tool and invoice-survival rows; the reset key handling is a Low residual in the prioritized follow-ups). The `test:integration` failure under `tsx` is fixed by a preload that stubs `next/cache` and `next/navigation` for that test only. `startup-check.sh` warns when `.env.development.local` is missing and reports `[RED]` when its `DATABASE_URL` is not local. Files: `app/scripts/dev-db.sh`, `app/scripts/stub-next-cache.cjs`, `app/drizzle/dev-seed.ts`, `app/drizzle/seed.ts`, `app/src/lib/db/local-guard.ts`, `app/src/lib/db/actions.integration.test.ts`, `app/src/lib/domain/actions.ts`, `app/package.json`, `app/.env.example`, `.claude/startup-check.sh`. Verified: `tsc`, 74 unit tests, lint, build, `npm run e2e` 26/26 on `le_nouette_e2e`, `npm run test:integration` 2/2 on `le_nouette_dev` (refuses a remote URL), and the dev server on :3100 reading the seeded orders. Not verified: the remote-database branch of `resetSeedAction` has no test and was not clicked in the UI. Known: `startup-check.sh` still runs one read-only store-status query against `.env.local` (production) by design; the integration test leaves one cancelled "Integration Test" order (run `npm run dev:db:reset` afterwards). A reviewer pass on the seeded data scored 7/10; its findings are in the [prioritized follow-ups](./implementation-status.md#prioritized-open-follow-ups).

### 0.20.5 — 9 October 2026

- **Founder OS order-card action order and Beranda attention icon chips (presentation only; phase 1 items 1 to 3 closed, item 4 dropped):** On Pesanan cards `.cardActions .btn-primary` has `order: -1`, so the single primary action renders first on every card. On unpaid ready orders "Tandai Lunas" leads, even though the quiet dispatch/complete button comes first in the markup. Mobile order cards have at most three button rows (primary; a quiet pair such as dispatch/complete plus Buat Invoice; Kirim WhatsApp) plus the text-link footer, down from about five. Beranda "Perlu perhatian" rows each get a 36px `aria-hidden` icon chip (`.attnIcon`): Package on warn tokens for low stock, Wallet on danger tokens for payment, base `--chip` otherwise. The inline WarningCircle is removed from the titles. The phase 1 idea of one-row mobile order filters is dropped, superseded by the 0.16.0 grid at ≤560px. Files: `app/src/components/founder.module.css`, `app/src/components/packing-panel.tsx`. No migration, no data or behaviour change. Verified: `tsc`, lint, 74 unit tests, `npm run build`, `npm run e2e` 26/26 on local `le_nouette_e2e`. One reviewer pass scored 7/10; items 1 to 3 pass on synthetic card states only. The local e2e database has 0 orders, so real card data and the Wallet chip on a real payment row were not viewed. Low follow-ups are in [implementation-status](./implementation-status.md#prioritized-open-follow-ups).

### 0.20.4 — 9 October 2026

- **Full read-only code audit and docs sync (docs only; no code change):** Audit at HEAD 4192f6c. Checks that passed in the audit run: `tsc --noEmit`, lint, 74 unit tests, `npm run build`, and `npm run e2e` (26/26 on local `le_nouette_e2e`). Docs corrected to match: the 0.17.0 phase 1 open items (Tandai Lunas primary fixed in 0.20.1; stacked mobile order buttons partial; attention-list icon chips open; one-row mobile filters superseded by the 0.16.0 grid), stale paths and line references in the status doc, Backlog rows that were built or partial, the founder action count in [security](./technical/security.md) (15 to 22), and the §15.1 target-vs-built wording. Integration test coverage and its shared-database warning are now stated accurately in [dev-workflow](./technical/dev-workflow.md). New prioritized follow-up list in [implementation-status](./implementation-status.md#prioritized-open-follow-ups). Migrations 0005 and 0006 are verified applied to production (Supabase project `xvbloiuwedrpcrjjusky`, read-only `list_migrations` on 9 October 2026, all 7 migrations listed), which closes the former High item. Code findings (0 high, 16 medium, rest low) are tracked there and are not fixed in this entry.

### 0.20.3 — 9 October 2026

- **Founder OS redesign reviewer pass on phases 2 to 4, and fixes:** Reviewer pass 1 scored 7.5/10; pass 2 scored 6/10 and found regressions. The fixes below were made after pass 2 and verified by engineer measurements and screenshots only; no third reviewer pass was run.
  - **F1 Invoice list (mobile and desktop):** on mobile/card layout, "Tandai Lunas" is the single primary action, Unduh and Edit share a compact row and Hapus is quiet at the end (`invoice-row-actions.tsx`, `invoice.module.css`). The card layout now applies up to 900px (was 600px) so the Aksi column is never clipped at 700 to 900px. Desktop table (901px and up) buttons are a compact 36px in one row; 44px applies only in the card layout.
  - **F2 Pengaturan contact fields:** `.contactRow` shows 3 columns on desktop and 1 column at 600px and below.
  - **F3 Checkboxes:** "Hapus logo" (Pengaturan) and the wizard "Perbarui info perusahaan" checkbox use the custom `.check` pattern: the real input is stretched over a row of at least 44px at opacity 0, and an `aria-hidden` `.box` span draws the 22px box. The `.box` span is required next to the input wherever `.check` is used.
  - **F4 Kalender "Tutup tanggal" form:** widths of `.closeField` and `.closeBtn` corrected (`founder.module.css`).
  - **F5 Locked invoice hint:** a lock icon with "Terkunci"; the hint has a `title` and visually hidden text linked to the disabled Edit and Hapus buttons via `aria-describedby`.
  - **F6 Wizard step pills:** on mobile they show "n. Name" with an `aria-label`.
  - **F9 Playwright audit:** `.claude/playwright/audit.js` now also visits invoices, invoices/new, invoice edit and settings; `.claude/playwright/README.md` updated.
  - **Build lesson:** a stray `}` in CSS passed dev and e2e but failed `npm run build`. Always run `npm run build` after CSS edits.
  - **Verified:** `tsc`, lint, `npm test` (74 passing), `npm run build`, `npm run e2e` 26/26 on local `le_nouette_e2e`.
  - **Still open (not fixed):** stock and history timestamps use the raw id-ID format; Keuangan on mobile looks sparse with Rp0 test data (judge with real data); Pengaturan desktop form leaves an empty strip at the right; the "4. Pratinjau" step pill is tight at 390px; dark theme of invoice list, Pengaturan and Kalender, and wizard desktop steps 1, 2 and 4, were not viewed by the reviewer; sidebar hover and active `rgba` values should become tokens; the `--alert-*` and `--danger-*` token families overlap (one canonical family should be chosen); invoice edit page PDF content not rendered or checked.
  - **Design system:** [founder-os-design-system.md](./technical/founder-os-design-system.md) gains the `.check`/`.box` pattern, the 900px invoice card layout and the audit page coverage.

### 0.20.2 — 9 October 2026

- **Founder OS Design System documented:** new `docs/technical/founder-os-design-system.md` captures the Cool Slate tokens (light and dark), typography, shape and spacing, responsive rules, every shared component and pattern, accessibility baseline, per-screen hierarchy and a new-page checklist. `CLAUDE.md`, `AGENTS.md` (new "Design system" section), the engineer, designer and reviewer agent files, `ui-requirements.md` and the technical spec hub now require developers to read it before building any Founder page or feature. Documentation only; no code change.

### 0.20.1 — 9 October 2026

- **Founder OS redesign review pass: Beranda now leads with the packing batch panel (attention list second); on unpaid orders that are ready for handover the primary button is "Tandai Lunas" and dispatch/complete become secondary; tighter mobile order cards; "Ubah stok" is an outlined pill and text links have a 44px minimum width; slimmer desktop header (76px, 22px title); lighter dark-mode muted text and brighter borders; invoice list status chip height on mobile.** Files: `founder.module.css`, `invoice.module.css`, `order-board.tsx`, `packing-panel.tsx`. Verified: `tsc`, lint, Playwright audit at 390/1440 light and dark on all Founder pages (clean). Not changed: Pengaturan stays reachable via the mobile avatar menu; timestamps, native date and file inputs are pre-existing.

### 0.20.0 — 9 October 2026

- **Founder OS "Cool Slate" redesign, phase 4: Pengaturan and Login (complete):** The founder login page carries the same light and dark Cool Slate tokens, scoped to its own `.page` wrapper in `app/src/app/login/login.module.css` (it sits outside the Founder shell): 24px title, 48px slate button, soft error banner. Pengaturan fields gain `[placeholder]` hints, an "LN" initials circle shows when no logo is uploaded, and the file input has a styled button. With this the redesign covers every Founder screen. Presentation only, no data or behavior change, no migration.

### 0.19.0 — 9 October 2026

- **Founder OS "Cool Slate" redesign, phase 3: Kalender and Invoice (partial):** Kalender gains a month calendar (`MonthCalendar` in `founder-boards.tsx`): Monday-first grid with previous/next month, closed dates filled, today ringed, the date picked for closing dashed; tapping a day (today or later) fills the "Tutup tanggal" date. Status toko shows a Buka/Dijeda chip, and the affected-orders notice is a warning box. Invoice list, wizard and settings forms use the Cool Slate tokens: 18px step fieldsets, 12px controls with the `--control` border, pill stepper with `--on-primary` active label, rounded table wrapper, and on mobile each invoice row is its own rounded card. Disabled invoice buttons no longer use opacity (solid sunken style per the UI baseline). Presentation only, no data or behavior change, no migration.

### 0.18.0 — 9 October 2026

- **Founder OS "Cool Slate" redesign, phase 2: Stok and Keuangan (partial):** Stok cards gain a threshold bar (fill = available against twice the threshold, tick at the threshold, dark for low and neutral for safe), 22px radius, soft red border for low items, 32px value; "Catat Produk Ekstra" is now a dark `ActionCard tone="dark"`. Keuangan: the payment-method share moves out of the hero into its own "Porsi metode pembayaran" panel with a stacked bar and legend (colors from `--chart-1..3`, light and dark); hero shows Omzet at 52px with four sub-tiles, and fixes the oversized nested hero tiles that phase 1 introduced (`.financeHero [data-variant="hero"]` resets). Presentation only, no data or behavior change, no migration.

### 0.17.0 — 9 October 2026

- **Founder OS "Cool Slate" redesign, phase 1 (partial):** Founder shell restyled to a calm slate palette (dark slate sidebar with sage active indicator and user card, white topbar, 22px cards, mobile bottom-nav active chip, outlined pill header actions), light and dark. The palette is scoped to the `.app` wrapper in `app/src/components/founder.module.css` by overriding the global tokens (`--canvas`, `--surface`, `--ink`, `--muted`, `--line`, `--wine*`, `--alert-*`, plus new `--on-primary`, `--primary-hover`, `--control`, `--chip`, `--side-*`, `--hero-*`), so the storefront keeps its wine palette and every founder screen (and shared `.btn`/`.status`/ui cards) picks it up. Beranda: "Batch packing berikutnya" is now the first KPI tile as a dark hero (`MetricCard variant="hero"`, full width on mobile, alert tile full width on mobile). Pesanan cards: 18px radius, larger Total. Design source: Design artifact "Founder OS Redesign" (Cool Slate). Stok, Keuangan, Kalender, Invoice, Pengaturan and Login are recolored through the tokens only; their layout redesign is phases 2 to 4. No data or behavior change, no migration.

### 0.16.0 — 8 October 2026

- **Delivery tracking timeline, Keuangan consistency, orders toolbar (partial):** Customer tracking for delivery orders shows a four-step timeline (Pesanan diterima, Dikemas, Sedang diantar, Selesai) with the date and time of each completed step in Asia/Jakarta, and a single "Dibatalkan {date}" line for cancelled orders; `createdAt` is added to the customer-safe view. Ready delivery orders read "Siap dikirim"; unpaid delivery orders show "Bayar saat pesanan diterima" until completion (the earlier pay-before-delivery note was removed). The dark-mode tracking total uses the neutral text colour. WhatsApp gains a `dispatched` message ("sedang kami antar", with remaining-payment line when a balance is due), and delivery "ready" reads "akan segera kami antar". The unpaid delivery confirmation says "tunai saat pesanan diterima". Keuangan splits receivables into Piutang (completed, unpaid) and Menunggu pembayaran (in progress, unpaid); the hero cards and Beranda "Belum dibayar" hint reflect this. Payment method shares are three cards (Transfer, QRIS, Tunai) that show "—" when nothing is received and total 100 under largest-remainder rounding. The "Pesanan & piutang" list is grouped with a badge per group, and its header reads "Pesanan & pembayaran". The orders toolbar is reflowed at small widths, with a 2x2 status grid at ≤560px and search and sort on their own row. Unit tests 74 passing; e2e 26 passing on local `le_nouette_e2e`. No migration. Still open: WhatsApp payment details, payment-policy wording against the LOCKED pay-before-dispatch rule, the Keuangan hero at 1440 and 320, the bottom-nav label at 320, and the bulk-dispatch bar selection state. See [technical/ui-requirements.md](./technical/ui-requirements.md) §12.5 and §13.4, [product/storefront-experience.md](./product/storefront-experience.md) §6.2, [technical/notifications-and-reporting.md](./technical/notifications-and-reporting.md) §16 and §17, [technical/acceptance-tests.md](./technical/acceptance-tests.md) §19.2, §19.5, §19.9, and [technical/decisions-and-deferred.md](./technical/decisions-and-deferred.md) §23.

### 0.15.0 — 8 October 2026

- **Per-order Selesai Packing and unpaid dispatch/complete (Founder OS, partial):** A Perlu Disiapkan order can be marked packed on its own card ("Selesai Packing"). It consumes only that order's reservations and moves to Siap Diserahkan; the date batch button stays and skips already-packed orders. Unpaid external-delivery orders can be dispatched after a confirm that shows the remaining amount; the server rejects an unpaid dispatch unless `allowUnpaid` is set ("Pengiriman perlu lunas terlebih dahulu."). The unpaid remainder becomes a receivable. Completing an unpaid order (pickup or dispatched delivery) is allowed and leaves the remainder in Piutang. Bulk dispatch stays atomic. Audit markers: `ORDER_MARKED_READY`, `ORDER_DISPATCHED:UNPAID`, `ORDERS_DISPATCHED:UNPAID=<ids>`, `ORDER_COMPLETED:UNPAID`. Cancelling a packed order warns that consumed material is not restored. Customer tracking shows "Estimasi siap" only while Perlu Disiapkan, and a payment line for COMPLETED unpaid orders (none for cancelled). WhatsApp gains a payment-reminder message for completed unpaid orders, and the ready message adds the unpaid balance with a how-to-pay line. Mobile bulk-dispatch bar is `position: fixed` above the bottom nav at ≤900px. Keuangan Pesanan & piutang rows show Lunas/Piutang badges on mobile; hero hint "Sisa tagihan semua pesanan aktif". Open follow-ups from review are in [technical/decisions-and-deferred.md](./technical/decisions-and-deferred.md) §23. Founder command server actions now 22 (adds `markOrderReadyAction`). No migration. Pending: Playwright 390/1440 light and dark reviewer pass; build and `npm run e2e` re-run after the last storefront edit. See [product/founder-os.md](./product/founder-os.md) §9.2, [technical/workflows.md](./technical/workflows.md) §9.4, §9.5, §11.4 and [technical/acceptance-tests.md](./technical/acceptance-tests.md) §19.3, §19.5.

### 0.14.0 — 8 October 2026

- **Invoice edit, mark paid, delete (Founder OS, partial):** Unpaid invoices can be edited (number kept, totals recomputed, optional company refresh). Tandai Lunas records the linked order's remaining payment and flags the invoice; Batalkan Lunas reverses only that payment and is blocked once the order is dispatched. Delete is unpaid-only and never touches the order. Invoice numbers now come from `invoice_counters`, so deleted numbers are never reused. Migration `app/drizzle/0006_invoice_payment.sql` (hand-written, journal idx 6, RLS on the new table; seeded from existing invoices). Founder command server actions now 21. Pending: browser check at 390/1440 light and dark, reviewer pass 2, `npm run e2e`. Migration 0006 is applied to production (verified 9 October 2026 via Supabase `list_migrations`). See [technical/notifications-and-reporting.md](./technical/notifications-and-reporting.md) §17.2, [product/payments-and-receivables.md](./product/payments-and-receivables.md) §11.4, [technical/data-model.md](./technical/data-model.md) §6.20–6.21.

### 0.13.1 — 8 October 2026

- **Invoice PDF line-break fix:** Multiline fields (company address, buyer address, Keterangan, invoice notes) printed a stray "Ð" at each line break. Browser textareas submit CRLF, and pdfkit's Helvetica draws a lone `\r` as "Ð". New `normalizeNewlines()` in `app/src/lib/domain/invoice.ts` converts CRLF/CR to LF; applied in `invoice-pdf.ts` text and height helpers (also repairs already-saved settings and existing invoices) and in `invoice-actions.ts` `str()` so new saves store LF only. Unit test added in `invoice.test.ts`.

### 0.13.0 — 8 October 2026

- **Founder OS invoice PDF (partial):** Numbered invoices (`INV/YYYY/NNNN`) created from a Pesanan card ("Buat Invoice") or the Invoice nav item, downloaded as PDF via a founder-gated route. Per-line discount and VAT %, delivery fee and amount paid are entered in a four-step wizard; totals are recomputed on the server; each invoice is a stored snapshot. Company details and logo are set on the new Pengaturan page. Migration `app/drizzle/0005_invoices.sql`. Browser checks are still pending. Migration 0005 is applied to production (verified 9 October 2026 via Supabase `list_migrations`). See [technical/notifications-and-reporting.md](./technical/notifications-and-reporting.md) §17.2 and [technical/data-model.md](./technical/data-model.md) §6.19–6.20.

### 0.12.0 — 1 October 2026

- **Founder OS Keuangan: COMPLETED-order-only revenue model:** Omzet (revenue) is now counted only from COMPLETED orders. Payments are categorized as: Sudah diterima (received, non-reversed payments on COMPLETED orders); Dibayar, belum selesai (held, payments on in-progress orders, not counted as revenue, hidden when zero); Perlu refund (unreversed payments on CANCELLED orders, with link to cancelled-orders tab and payment-reversal UI); Belum dibayar (receivables on non-cancelled orders, unchanged). Payment method share (Transfer, QRIS, Tunai) computed from Sudah diterima only. Dashboard month filters by completedAt in Jakarta timezone. Implementation: `app/src/lib/domain/operations.ts` financeSummary (lines 50–70), `app/src/components/founder-boards.tsx` FinanceBoard (lines 147–186). See [product/payments-and-receivables.md](./product/payments-and-receivables.md), [technical/ui-requirements.md](./technical/ui-requirements.md) §12.5, [technical/notifications-and-reporting.md](./technical/notifications-and-reporting.md) §17.

### 0.11.0 — 1 October 2026

- **Inventory item split:** Square sticker item split into two SKU-specific inventory items: `sticker_square_milieu` ("Stiker kotak Milieu (125 g)") and `sticker_square_grande` ("Stiker kotak Grande (225 g)"), each with threshold 10 pieces. Previously a single "Square sticker" item with threshold 20. Operationally tracked items now total 7 (was 6). Recipes updated: Milieu uses `sticker_square_milieu`, Grande uses `sticker_square_grande`. Data migration `app/drizzle/0004_split_sticker_square.sql` rewrites `order_items.recipe` per product, splits existing per-unit reservations by SKU, and renames any existing inventory movements to the Milieu variant (production had zero sticker movements at time of deploy). Founder counts each sticker variant separately with "Hasil opname"/"Terima stok" after deploy. Implementation: `app/src/lib/domain/catalog.ts` (ItemId type, inventoryItems list, product recipes), drizzle migration applied via `app/src/lib/db/schema.ts`.
- **Movement history title fallback:** Inventory movement history title now falls back to the raw `inventory_item_id` for items not found in the current catalog, preserving readability of historical data when items are deleted or renamed.

### 0.10.0 — 1 October 2026

- **Offline order submit:** a failed network call during "Buat Pesanan" now shows an inline "Koneksi bermasalah" message instead of Next.js's error page, and the order keeps the same idempotency key across retries, so a lost reply can never create a duplicate order (§19.7 items 45–46). Covered by the e2e offline test.
- **Playwright e2e suite:** `app/e2e/` with `customer`, `founder` and `safety` specs on mobile (390) and desktop (1440) projects, system Chrome (`channel: "chrome"`), 1 worker. Runs `next dev -p 3100` against a local Postgres database `le_nouette_e2e` with throwaway `ADMIN_*` env; `global-setup.ts` aborts unless `DATABASE_URL` is localhost + `le_nouette_e2e`, then truncates and reseeds. `npm run e2e:setup` creates the DB, `pgcrypto`, applies `drizzle/*.sql`; `npm run e2e` runs the tests. New devDependency `@playwright/test`. Not part of `npm test`. Prod/Supabase is never touched.

### 0.9.1 — 1 October 2026

- **Auth/permission acceptance tests (§19.6/19.7):** DB-free tests for `checkCredentials`, `proxy()` redirects and matcher, export route gates (401 before any DB call, 400 for an unknown CSV dataset), no secret-like export columns, order price/recipe snapshot after catalog edits, and idempotent order retry. No behaviour change; the export routes' pre-DB checks moved into `app/src/lib/export-guard.ts` and `proxy.ts` imports are relative (`./lib/founder-auth.ts`, `next/server.js`) so they run under `node --test`. Items 43–44 recorded as not implemented.

### 0.9.0 — 1 October 2026

- **Referral capture on order success:** One-time native HTML `<dialog>` on the order success screen (Screen 3), asking "Siapa yang memperkenalkan Le Nouette ke kamu?" with chips for Teman, keluarga, Instagram, WhatsApp, Lainnya, plus optional name/account field (max 60 chars, control chars stripped). Dialog dismissible by selection, Lewati (skip), or Escape; shown once per phone number via localStorage key `le-nouette:referral-asked`. Public server action `saveReferralAction({id, token, source, name})` verifies the order's public_token (same lookup as customer order tracking), validates the source enum, and records the referral as set-once (no overwrite); returns `{error}` on validation failure. New nullable columns: `orders.referral_source` (enum) and `orders.referral_name` (text). Founder order card displays referral when present. CSV/XLSX exports include referral columns. Migration: `app/drizzle/0003_referral.sql`. Implementation: `app/src/lib/referral.ts`, `app/src/components/storefront.tsx` (Screen 3 dialog), `app/src/components/order-board.tsx` (card display), `app/src/lib/db/schema.ts`.
- **Export formula-injection prevention:** User-supplied text cells in CSV and XLSX exports are prefixed with a single-quote apostrophe (`'`) if they start with `=`, `+`, `@`, tab, or CR. Prevents formula injection when the file is opened in Excel or Google Sheets. Applied via `safeText()` utility in `app/src/lib/export.ts`. Phone columns, which were previously apostrophe-prefixed, now use the same utility for consistency.

### 0.8.0 — 1 October 2026

- **Export menu mobile fit:** the export menu is height-capped and scrolls so it never hides behind the fixed mobile nav; the reversed-range alert uses the danger colour.
- **CSV/XLSX export date-range filtering:** Founder export menu now includes compact Dari (from) and Sampai (to) date inputs with a Kosongkan (clear) button and a helper line explaining which date each dataset uses (Orders/Customers by order date, Payments by payment date, Stock by movement date, Calendar by date; Balances unaffected). Query params `from` and `to` (YYYY-MM-DD, WIB, inclusive) on `/founder/export/csv` and `/founder/export/xlsx` filter the exported data: Orders by `createdAt`, payments by `paid_at`, stock/ready movements by `at`, and calendar by date; inventory and ready balances remain unfiltered. Customers dataset shows rows for customers with an order in the range, but stats (order_count, total_ordered, first_order_at) are computed from full history. Invalid params are ignored (all history on that side); a reversed range (from > to) yields an empty result and disables export links (shows "Tanggal akhir sebelum tanggal awal" alert). Filenames: `le-nouette-{key}-{date}.csv` (all-history) or `le-nouette-{key}_{from ?? "awal"}_sd_{to ?? "akhir"}.csv` (range), e.g., `le-nouette-orders_2026-09-01_sd_2026-10-01.csv`, `le-nouette-orders_awal_sd_2026-09-30.csv`, `le-nouette-all-2026-10-01.xlsx`. (`app/src/lib/export.ts` with parseDateParam, filterStateByRange, datasetTable; `app/src/components/export-menu.tsx`).

### 0.7.0 — 1 October 2026

- **Founder-side WhatsApp deep-link generation (4 of 5 kinds):** Founder OS order board now includes a **Kirim WhatsApp** link for each order (unless COMPLETED or customer WhatsApp number is invalid); invalid numbers show muted "Nomor WA tidak valid" instead. Pure functions in `app/src/lib/domain/whatsapp.ts`: `toWaNumber()` normalizes phone numbers (0812…/+62…/62… to 62…), `waKindFor()` selects message kind (null for COMPLETED, "cancelled" for CANCELLED, "ready" for READY_FOR_HANDOVER, "rescheduled" if ready date changed, else "confirmation"), and `waMessage(kind, order)` + `waLink(kind, order)` generate prefilled Bahasa Indonesia messages and wa.me deep links. Message templates include order id, items as "qty × name" format, total, ready date, place (delivery with optional address or pickup location), payment status or methods, receivable (for ready), or refund info (for cancelled); greeting handles blank customer first name. Link rendered as full-width row with WhatsApp icon. No record of sent/delivered kept; opening WhatsApp is a convenience action only. Payment-reminder message and customer-language selection remain backlog. (`app/src/lib/domain/whatsapp.ts`, `app/src/components/order-board.tsx`, `app/src/lib/domain/whatsapp.test.ts`).

### 0.6.0 — 1 October 2026

- **Tracking stale-response guard:** The tracking view ignores a slower, older response (cleanup flag in the `Tracking` effect), so pressing Refresh repeatedly cannot show stale statuses. Production still sends one request per load; the duplicate request only occurs in dev (React StrictMode).
- **Founder action in-process authentication:** All 15 founder-only server actions now call `requireFounder()` (`app/src/lib/founder-session.ts`) as their first line, verifying an HMAC-signed `founder_session` cookie and redirecting unauthenticated requests to `/login`. This centralizes authentication logic in the action entry point rather than relying solely on proxy/login screen gating. Actions affected: cancelOrderAction, rescheduleOrderAction, completeBatchAction, dispatchOrderAction, dispatchOrdersAction, completeOrderAction, recordPaymentAction, reversePaymentAction, receiveStockAction, stockOpnameAction, recordExtraPackedAction, adjustReadyAction, setDateStatusAction, setStoreStatusAction, resetSeedAction. Public actions (createOrderAction, trackOrdersAction) remain unauthenticated.
- **`withDomainTransaction` server-only boundary:** `app/src/lib/db/with-domain-transaction.ts` changed from "use server" directive to `import "server-only"`, clarifying that the file must only run on the server and reducing the surface area of server actions. Caller actions retain their "use server" declarations.
- **Founder session cookie verification tests:** New `app/src/lib/founder-auth.test.ts` tests `verifySessionCookieValue()` function for correct HMAC validation and signature failure detection. Tests included in `npm test`.
- **Integration test server-side condition resolution:** `npm run test:integration` now runs with Node's `--conditions=react-server` flag, ensuring `server-only` imports resolve correctly when domain operations and transaction utilities are called directly in tests.
- **New dependency: `server-only`:** Installed to enforce server-side-only execution boundaries in the codebase. Used in `withDomainTransaction` and `founder-session.ts`.

### 0.5.0 — 1 October 2026

- **Checkout form validation and UX:** Form uses `noValidate` with custom inline field error messages for name (required), WhatsApp format (validated regex), and delivery address (shown only when Delivery selected). Errors appear only after submission attempt and clear as user types; submission focuses and scrolls to first invalid field. Reduces friction and makes error feedback precise.
- **Sticky header fix:** Body `overflow-x: hidden` replaced with `overflow-x: clip`; the former creates a scroll container that breaks `position: sticky`. Header now remains fixed at top of viewport.
- **Scroll-to-top on step change:** Every transition between shop/details/success/tracking steps scrolls viewport to top, ensuring primary content is visible.
- **Order summary with product details:** Checkout and success pages now show order items with product thumbnail (52px), product name, size detail (e.g., "125g · Jar"), and line total; previous text-only summary replaced.
- **Success page tracking hint:** Added inline note on success screen — "Atau kamu bisa cek status pesanan lewat tombol Lacak (ikon paket) di bagian atas layar." (EN: "Or check your order status anytime with the Track (parcel icon) button at the top of your screen.") — to make order tracking discoverability explicit.
- **Catalog heading copy:** "Pilih yang ingin kamu pesan" (EN: "Pick what you want to order") replaces previous generic catalog title.
- **Success notice spacing:** The WhatsApp/tracker notice on the success screen keeps a 20px gap under the QRIS button (the `margin-top: auto` collapsed to 0 on full screens) and its icon is top-aligned.

### 0.4.0 — 1 October 2026

- **Customer order tracking:** **Lacak** button in storefront header opens read-only tracking view. Orders saved locally on customer's phone (`le-nouette:orders` localStorage, max 20 newest first) as `{id, token}` pairs. Status fetched on-demand only (no polling) via read-only server action `trackOrdersAction` when tracking view opens or customer manually refreshes. Lookup requires both order `id` and 128-bit hex `public_token` (migration `drizzle/0002_public_token.sql` applied to production); bad tokens uniformly not-found. Response filtered through `toCustomerView` projection: id, status, fulfillment, promised/current ready dates, item name/qty, total, isPaid, timestamps — never WhatsApp, address, note, or payment details. `createOrderAction` generates `public_token` server-side; no more customer PII in client response. Storefront page.tsx no longer sends full State/orders (PII leak fix). Customer status label "Perlu Disiapkan" displayed as "Sedang disiapkan" in tracking view (Founder OS unchanged). Acceptance test §19.2 item 19a added.
- **WhatsApp contact button:** Inline **Hubungi Kami** button across storefront (shop, success, tracking steps) links to `wa.me/<NEXT_PUBLIC_WHATSAPP_NUMBER>` with prefilled i18n message (`waMessage`; `waMessageOrder` includes order id). Env var required for production deployment (set in Vercel); button hidden if unset. Build-time inlined, no runtime calls.

### 0.3.2 — 25 September 2026

- **UX audit fixes:** Empty-cart storefront state with placeholder messaging instead of forced purchase; sticky checkout CTA (responsive, fits 320px mobile, never covers primary content). Paused store disables increment buttons and hides hero subline, shows amber closed banner. Checkout CTA label 'Buat Pesanan' fits 320px. All disabled controls use solid `.btn:disabled` style; darker --muted color for better contrast. Tap targets >= 44px including ID/EN toggle buttons. Text size >= 12px throughout. Verified via Playwright audit kit.
- **Removed unused placeholder images:** Deleted `ordering-reference.png` and `packaging-concept.png` from `app/public/le-nouette/` (~4.2 MB total, never referenced in production code or CSS). Production storefront now uses `hero.png`, `milieu.png`, and `grande.png` exclusively.
- **Image quality optimization and asset sizing:** Added `next.config.ts` image quality levels [60, 75] for next/image optimization; product photographs (milieu.png, grande.png) and hero.png deployed with explicit `quality={60}` and `sizes` attributes for responsive sizing; QRIS image uses `sizes=280px` (reduced from up to 2048 px). Images already served as WebP; quality 60 setting saves ~15%. Mobile image weight ~142 KB (hero + two product thumbnails, DPR 3) vs ~170 KB unoptimized; remaining ~980 KB dev transfer is mostly JavaScript. Verified via local production build (next build + next start).
- **Founder OS mobile improvements:** Mobile header shows title + avatar; secondary actions (Unduh Data Bisnis, Keluar) moved into avatar dropdown menu, not always-visible top bar. Improves mobile header density and accessibility.
- **Collapsible Stok cards:** Inventory item cards on Stok page support expand/collapse (details element); all collapsed by default on mobile (<= 900px), low-stock items sorted first. Desktop (>= 901px) forces open for scanability.
- **Beranda grouped alerts:** 'Semua beres hari ini' (all clear) success state when no actionable items exist (no orders to prepare, no shortages, no receivables). Low-stock alerts grouped and linked to Pesan ulang action.
- **Order filter wrapping:** Pesanan Kanban filter controls and status tabs wrap gracefully on narrow mobile viewport; no horizontal scroll or overflow.
- **Playwright review kit:** `.claude/playwright/` (audit.js, flow.js, README.md) — mobile 390px + desktop 1440px in light and dark modes; measures load time, LCP, CLS, contrast, tap targets, text size; generates screenshots and metrics JSON. Embedded in reviewer workflow (AGENTS.md).
- **Development workflow:** Added [docs/technical/dev-workflow.md](./technical/dev-workflow.md) covering persona dispatch (engineer → reviewer → docs), Playwright kit setup, startup checklist, pre-commit documentation gate, local Founder OS login, and shared-database safety.
- **Startup checklist (expanded):** `.claude/startup-check.sh` (wired as SessionStart hook in `.claude/settings.json`) verifies 7 plugins enabled and loaded (caveman, ponytail, superpowers, frontend-design, playwright, vercel, supabase; 1b checks install dir + skills/hooks/MCP present), project agents + frontmatter, git hooks active, Playwright kit + Chrome, app/.env.local, Next.js bundled docs (1c), dev server on :3000 (1d info-only), database reachability via DATABASE_URL (1d), live store status from store_status table (1d; warn if PAUSED since DB is shared with production). Warns on missing setup without blocking.
- **Pre-commit documentation gate:** `.githooks/pre-commit` (enforced via `git config core.hooksPath .githooks`) requires `docs/` changes when staging `app/src/` or `.claude/` changes. Ensures every code change ships with doc sync; bypass with `SKIP_DOCS_CHECK=1` only if truly no-doc-impact.
- **Registered agent names:** `le-nouette-engineer`, `le-nouette-designer`, `le-nouette-reviewer`, `le-nouette-docs` in `.claude/agents/`; documented in AGENTS.md and used with Agent-tool dispatches.

### 0.3.1 — 24 September 2026

- **Recipe change:** Milieu cheese requirement reversed to **exactly 125 g per jar**, replacing the previous 95%-yield rule (131.58 g). Rationale: raw cheese is one pooled stock; 5 supplier packs (1,125 g) now yield exactly 9 Milieu jars. No remainder is modeled or tracked. All affected doc sections updated (products-and-economics, inventory-model, scope-and-decisions, workflows, architecture, acceptance-tests, data-model); COGS estimates recalculated.
- Removed 'Lihat di Founder OS' link from the buyer success screen; order confirmation remains actionable through Founder OS independently.
- **Stok raw cheese entered in supplier packs:** Terima stok and Hasil opname on the Stok page take supplier packs (225 g each, decimals allowed for a part-used pack) instead of grams; balances display as packs with the gram equivalent. Storage is unchanged (centigrams).

### 0.3.0 — 24 September 2026

- Implemented the Product Ready to Sell inventory tier (§10.1–10.2, §6.14): recordExtraPacked consumes recipe components atomically and adds finished units to the ready ledger; new orders allocate the oldest unexpired units first (FIFO) before reserving raw materials; fully covered orders are ready today and can be dispatched same day; cancellation reverses allocations via append-only ledger (§19.8 items 47–48, 48b–48c, 50); one-calendar-month expiry from Jakarta packing date. Founder OS has a new 'Produk Siap Dijual' (Ready to Sell) card showing available and expired unit counts with write-off controls per source.
- Added CSV and XLSX business-data export (§17.1) with authenticated 'Unduh Data Bisnis' (Download Business Data) menu in Founder OS. Supports 9 datasets: Orders, Order Items, Customers, Payments, Inventory Movements, Inventory Balances, Ready Product Movements, Ready Product Balances, Availability Calendar. All-history mode is built; optional date-range filtering is deferred. CSV cells with formula-trigger characters and phone columns are apostrophe-prefixed for Excel safety.
- Added share-invite button ('Ajak teman'/'Invite friends') on the storefront success screen; uses navigator.share with wa.me fallback and plain origin link, no referral parameters (referral capture remains backlog).
- Fixed Supabase project reference in documentation and deployment: DATABASE_URL points to project `xvbloiuwedrpcrjjusky` (ordering-system-sg, ap-southeast-1), not the previously documented `birojajosbxwkrxzepar`. Production database is very likely the same but not directly confirmed.

### 0.2.1 — 24 September 2026

- Deployed real product photography (Milieu and Grande) and real QRIS artwork image to the storefront.
- Improved hero text contrast with a full-height gradient fade scrim.
- Added real spinbutton semantics and keyboard navigation to the quantity stepper on the storefront (aria-valuenow, ArrowUp/ArrowDown handlers).
- Fixed mobile checkout form submission by explicitly associating the checkout button to the details form via the `form` attribute (Safari/Chrome mobile).
- Gated the Reset-data dev tool to a secret-key querystring parameter (`RESET_TOOL_SECRET` env var), allowing deployment without removing the tool from the live site.
- Added sort (by ready date or created date), fulfillment filtering, and multi-order bulk-dispatch actions to the Pesanan (orders) board.
- Consolidated Founder OS card styling into a shared system and improved mobile topbar overflow handling.
- Applied accessibility improvements across the storefront and Founder OS (semantic HTML, ARIA labels/roles/live regions, keyboard support).

### 0.2.0 — 21 September 2026

- Restructured both living specs from two 1,200–1,600 line monolith files into a hub-and-spoke system: two short hubs (`docs/product-spec.md`, `docs/technical-spec.md`) linking to 19 topic spokes under `docs/product/` and `docs/technical/`.
- Added `docs/implementation-status.md` as a new, separate axis tracking what's actually built versus backlog in the app, distinct from the existing LOCKED/ASSUMPTION/OPEN/DEFERRED and REQUIRED/PROPOSED/OPEN/DEFERRED decision-confidence labels.
- Retired `le-nouette-product-operating-specification.md` and `le-nouette-v1-technical-specification.md`; updated `CLAUDE.md`'s reference accordingly.
- No business or technical decisions changed as part of this restructure — content was reorganized and status-annotated, not rewritten.

### 0.1.39 — 17 September 2026

- Deferred supplier-lot-to-finished-product traceability and FIFO lot allocation.
- Retained supplier receipt date, quantity, and cost plus finished-product packing date and expiry for V1, without linking individual products to cheese lots.

### 0.1.38 — 17 September 2026

- Set jar recommendations to exact pieces with a practical minimum purchase of 30.
- Set pouch recommendations to 100-piece bundles and jar-seal recommendations to 50-sheet packages, treating one sheet as one seal.

### 0.1.37 — 17 September 2026

- Locked the physical packing date as the basis for the one-month customer expiry convention.
- Required Product Ready to Sell allocation to use the oldest unexpired matching units and exclude expired stock.

### 0.1.36 — 17 September 2026

- Confirmed that Product Ready to Sell uses only the existing Milieu and Grande SKUs.
- Locked automatic oldest-first use of accidental finished stock for matching upcoming orders, with residual component reservation/packing demand, fully-ready order handling, and cancellation reversal.

### 0.1.35 — 17 September 2026

- Added a minimal, append-only Product Ready to Sell inventory ledger for accidental extra Milieu and Grande units.
- Kept confirmed packing batches exact and required component consumption plus finished-unit creation to be recorded atomically and separately.

### 0.1.34 — 17 September 2026

- Locked stock-opname handling when physical stock falls below active reservations.
- Preserved actual balance, reservations, and promises while requiring a critical shortage warning and founder-led replenishment or resolution.

### 0.1.33 — 17 September 2026

- Locked upward (ceiling-based) rounding of purchase recommendations to each item's configured supplier increment — complete supplier packs, sheets, or bundles.
- Seeded increments for cheese and sticker sheets, with temporary one-piece increments for jars, pouches, and seals until bundle sizes were confirmed.

### 0.1.32 — 17 September 2026

- Set initial low-stock warnings at 10 cheese packs (2,250.00 g), 10 jars, 10 pouches, 20 square stickers, 10 round stickers, and 10 jar seals.
- Kept thresholds founder-editable and non-retroactive.

### 0.1.31 — 17 September 2026

- Locked reorder thresholds and purchase increments as founder-configurable advisory values only.
- Explicitly prohibited automatic supplier-order creation or transmission while retaining shortage-based purchase recommendations.

### 0.1.30 — 17 September 2026

- Locked automatic inference of Milieu quality-selection remainder from the fixed 95% V1 yield.
- Excluded per-batch remainder weighing and entry while preserving effective-dated recipe changes for future measured revisions.

### 0.1.29 — 17 September 2026

- Locked raw-cheese reservations, movements, consumption, and balances to 0.01 g precision using database decimal values.
- Defined single-boundary half-up rounding and kept Founder OS displays human-friendly without letting rounded values affect calculations.

### 0.1.28 — 17 September 2026

- Locked `current_ready_date` as the planned courier-dispatch date for external delivery.
- Required completed packing and verified full payment before dispatch, without promising a specific hour; courier booking and dispatch time remain manual.

### 0.1.27 — 17 September 2026

- Locked one shared operational availability calendar for Mandiri and BI office pickup.
- Preserved the two offices as distinct fulfillment choices while deferring office-specific calendar structures and overrides.

### 0.1.26 — 17 September 2026

- Locked planned holidays and blocked dates to keep future ordering open through the normal forward availability search.
- Reserved Pause Orders for an explicit, authenticated founder decision to stop all new-order acceptance.

### 0.1.25 — 17 September 2026

- Defined no-qualifying-earlier-date handling as a manual customer-resolution workflow rather than an automatic fallback.
- Required a recorded later date or cancellation, plus manual refund recording where applicable, before finalizing the calendar block.

### 0.1.24 — 17 September 2026

- Locked calendar-driven rescheduling for existing orders affected by a newly unavailable date.
- Selected the next operational date when within three calendar days; otherwise selected the nearest earlier available operational date.

### 0.1.23 — 17 September 2026

- Locked forward-only scheduling when a new order's calculated date is unavailable.
- Required the search to skip non-operational dates, including weekends, and never promise an earlier date.

### 0.1.22 — 17 September 2026

- Locked Bahasa Indonesia as the canonical interface copy and repository-managed TypeScript dictionaries as the translation source of truth.
- Excluded translation services, a CMS, database translation editing, and runtime machine translation from V1.

### 0.1.21 — 16 September 2026

- Locked Founder OS as online-only for V1.
- Required visible connection errors, authoritative reload after uncertain results, and idempotent retries, while deferring offline storage and synchronization.

### 0.1.20 — 16 September 2026

- Locked an unchecked, explicit opt-in for remembering repeat-customer details on the current device.
- Limited local storage to name, WhatsApp number, and language, and prohibited saving addresses, notes, order contents, and payment information; opting out clears saved identity data.

### 0.1.19 — 16 September 2026

- Locked the V1 payment-evidence record: mandatory verifier and timestamp, with optional transaction reference and note.
- Excluded receipt-image uploads and storage from V1.

### 0.1.18 — 16 September 2026

- Required full payment before any external-delivery order is dispatched, enforced server-side alongside the dispatch timestamp.
- Preserved pay-on-receipt for Mandiri and BI office pickup.

### 0.1.17 — 16 September 2026

- Locked bank transfer, QRIS, and cash as the complete V1 payment-method enum.
- Kept founder verification manual and removed any catch-all payment method.

### 0.1.16 — 16 September 2026

- Locked founder-initiated, prefilled WhatsApp deep links for order confirmation, payment reminder, readiness, and rescheduling.
- Defined language fallback and failure isolation, and deferred WhatsApp Business API automation, webhooks, chatbot behavior, and delivery tracking.

### 0.1.15 — 16 September 2026

- Locked customer-data retention and anonymization rules.
- Added idempotent 90-day purging of delivery addresses and customer notes, 90 days after order completion, while preserving business ledgers, relationships, and reports.

### 0.1.14 — 16 September 2026

- Selected Vercel Hobby for development and non-commercial testing.
- Required Vercel Pro as a mandatory production gate before the first live commercial customer order.

### 0.1.13 — 15 September 2026

- Selected authenticated on-demand XLSX exports as the free-plan V1 portable backup strategy.
- Defined workbook contents, security constraints, all-history/date-range modes, and mandatory pre-migration export; removed reliance on Supabase paid automatic backups.

### 0.1.12 — 15 September 2026

- Selected repository-managed static assets deployed through Vercel with the Next.js application.
- Deferred Supabase Storage and founder-facing upload management.

### 0.1.11 — 15 September 2026

- Replaced automatic Indonesian holiday imports with founder-managed manual holiday entry, removing the holiday-provider dependency.
- Allowed initial batch entry and later individual maintenance while preserving unavailable-by-default behavior and rescheduling safeguards.

### 0.1.10 — 15 September 2026

- Selected Supabase Auth with email/password for Founder OS.
- Required two manually provisioned founder accounts, disabled public signup, password recovery, and server-side founder-authorization mapping.

### 0.1.9 — 15 September 2026

- Selected Drizzle ORM with a server-side PostgreSQL driver for type-safe database access and transactions.
- Required reviewed, version-controlled SQL migrations and prohibited direct production schema pushes.

### 0.1.8 — 15 September 2026

- Selected Supabase PostgreSQL as the managed V1 relational database.
- Kept Supabase authentication and storage as separate follow-up decisions.

### 0.1.7 — 15 September 2026

- Selected Next.js with TypeScript as the single V1 application framework for the storefront, Founder OS, and server-side domain actions.
- Explicitly avoided a separate backend application for V1; left the exact framework version to be pinned at implementation time.

### 0.1.6 — 15 September 2026

- Selected Vercel as the managed hosting and deployment platform for the V1 web application.
- Kept database, authentication, and file storage as separate technology decisions.

### 0.1.5 — 15 September 2026

- Locked Founder OS access to two pre-approved individual accounts with equal permissions, no public signup, and no shared credentials.
- Deferred the exact authentication mechanism until the technology stack was selected.

### 0.1.4 — 15 September 2026 — Superseded by 0.1.11

- Locked automatic import of Indonesian national holidays, unavailable-by-default behavior, and founder overrides.
- Defined availability precedence and added holiday acceptance tests.

### 0.1.3 — 15 September 2026

- Added an optional customer order note to V1 with a hard limit of 180 Unicode characters.
- Clarified that notes are informational only and do not affect scheduling, reservations, inventory consumption, or packing totals.

### 0.1.2 — 15 September 2026

- Locked whole-batch packing completion for V1.
- Excluded partial batch completion and partial material allocation from V1.

### 0.1.1 — 15 September 2026

- Locked the daily order cutoff at 18:00 WIB.
- Clarified that checkout remains open after the cutoff; only the scheduling date advances to the following calendar day.

### 0.1.0 — 14 September 2026

- Created the first consolidated living specification from the Cheese Stick Micro Business conversation, separating locked decisions, current assumptions, open questions, V1 scope, and deferred features.
- Captured the business context, brand system, products, pricing, COGS baseline, storefront, scheduling and holiday rules, availability calendar, Pause Orders, Founder OS, mobile Kanban, payments, packing, inventory, supplier replenishment, and preliminary technical model.
- Created the companion V1 technical specification defining the minimum architecture, relational domain model, ledgers, reservations, packing transactions, scheduling engine, payment workflow, security baseline, reporting definitions, acceptance tests, and phased build order.
- Clarified that square and round stickers are both tracked in V1 inventory, that Milieu's 5% quality-selection remainder is edible and consumed personally, and that Grande uses direct 225 g transfer without the Milieu yield adjustment.
