# Founder OS and Storefront UI Requirements

[← Technical spec hub](../technical-spec.md)

**Implementation: ✅ BUILT** — every screen listed below exists (`app/founder/*` and `app/src/components/storefront.tsx`). See [implementation-status.md](../implementation-status.md) for the few gaps (auth gating, QRIS confirmation, referral field).

## 12. Founder OS screen requirements

### 12.1 Beranda

Show actionable counts first:

- Perlu Disiapkan;
- Siap Diserahkan;
- Belum Dibayar (total receivable, hint "Selesai … · berjalan …" splits it as in Keuangan, 0.16.0);
- next packing summary;
- material shortages/restock deadline;
- affected rescheduling tasks;
- store/availability state.

Every count opens the corresponding filtered screen.

### 12.2 Pesanan

- Mobile tabs: **Perlu Disiapkan**, **Siap Diserahkan**, **Selesai**.
- Vertical cards with order number, customer, item summary, fulfillment method/date, and payment badge.
- Search by order number, customer name, and WhatsApp number.
- Explicit primary buttons for status transitions.
- External-delivery cards show payment status and expose dispatch only after full payment.
- Swipe may remain a nonessential shortcut but cannot be the only way to change status.

**Implementation: ✅ BUILT** — the bulk-dispatch bar is `position: fixed` above the bottom nav at ≤900px (0.15.0); the list has bottom padding under it and the desktop bar is one compact row (0.22.0). Layout is in the [design system §7.16](./founder-os-design-system.md#716-bulk-bar-and-selection-checkbox-pesanan).

### 12.3 Packing

- Date and order count.
- Milieu and Grande totals.
- Material requirement table.
- On-hand, reserved, and projected shortage indicators.
- Order list.
- Explicit **Tandai Packing Selesai** confirmation.

### 12.4 Stok

For each tracked item show:

- physical/system on-hand;
- reserved;
- available-to-promise;
- demand through upcoming packing dates;
- status/warning;
- receipt, history, and stock-opname actions.

Show a separate **Produk Siap Dijual** section with Milieu and Grande unit balances, append-only movement history, and a **Catat Produk Ekstra** action. Do not merge ready-product units into component on-hand, active reservations, or confirmed packing-batch quantities.

**Implementation: ✅ BUILT** — the Produk Siap Dijual section is implemented in `app/src/components/founder-boards.tsx` (ReadyToSell component) with available/expired unit display per source, write-off actions, and append-only ledger history. See [implementation-status.md](../implementation-status.md) for full integration details.

**Implementation: ✅ BUILT** (0.28.0) — the **Stok batch** card sits above the inventory cards. It has one row per product with the sold count, the remaining count and a visible "Total batch" field. "Simpan total" is the primary action. "Mulai batch baru" is quiet, and its first press arms a danger-toned "Yakin? Reset terjual". Errors use `role="alert"` and success uses `role="status"`. Components and tokens are in [design system §7.20](./founder-os-design-system.md#720-stok-batch-card-batchstock-in-founder-boardstsx). See [inventory-model §10.9](../product/inventory-model.md#109-batch-sales-cap-0280).

### 12.5 Keuangan

- Omzet (revenue from COMPLETED orders only);
- Sudah diterima (payments on COMPLETED orders);
- Piutang, "pesanan selesai" (unpaid balance on COMPLETED non-cancelled orders);
- Menunggu pembayaran, "pesanan berjalan" (unpaid balance on NEEDS_PREPARATION and READY_FOR_HANDOVER orders);
- Dibayar, belum selesai (payments on in-progress orders, held, not counted as revenue);
- Perlu refund (unreversed payments on CANCELLED orders);
- payment method share as three cards (Transfer, QRIS, Tunai), computed from received payments on COMPLETED orders; shows "—" when nothing is received; shares use largest-remainder rounding so they total 100;
- unpaid orders and receivables detail, grouped as Piutang · pesanan selesai, Menunggu pembayaran · pesanan berjalan, then Lunas;
- payment capture;
- filters by date, method, fulfillment state, and payment state.

The receivable total (Piutang + Menunggu pembayaran) is the figure on the Beranda "Belum dibayar" card, which carries a hint "Selesai … · berjalan …" so it reconciles with Keuangan.

**Implementation: ✅ BUILT** (0.16.0) — hero cards "Sudah diterima", "Piutang" and "Menunggu bayar" are top-aligned with hints; method cards come from `percentShares`; list groups carry a badge per group and show "sisa" only for partly paid orders. Still open on the screen (designer review, see [decisions-and-deferred §23](./decisions-and-deferred.md#23-open-follow-ups-from-order-flow-review-0150)): hero layout at 1440, value overflow at 320px, bottom-nav label truncation at 320px.

### 12.6 Availability

- month calendar with available/unavailable/holiday states;
- order and unit counts by date;
- date/range blocking;
- manual holiday creation individually or in an initial batch;
- affected-order resolution workflow;
- Pause Orders control.

---

## 13. Public storefront requirements

### 13.1 Catalog and cart

- Return only active and ordering-enabled products.
- Quantity changes update total immediately.
- At least one product is required to continue.
- Each product's quantity cannot exceed its remaining batch count; the stepper stops there (0.28.0).

**Implementation: ✅ BUILT** (0.28.0) — each product card shows "Sisa N" (or "Habis" at 0) and "Maks. N" when the cart equals what is left. The `+` control is disabled at the cap, and `updateQty` clamps to `remaining`. `remaining` is computed on the server in `app/src/app/page.tsx`, and no order data reaches the client. The counts refresh every 30 seconds on the shop step and after a rejected order. Strings are in `app/src/lib/i18n.ts` (`stockLeft`, `stockOut`, `stockMax`, `errStockLeft`, `errSoldOut`).

### 13.2 Fulfillment form

- Show all currently supported methods.
- Delivery requires an address.
- Accept an optional customer order note with a maximum of 180 characters.
- Treat the note as informational only; it must not influence scheduling, reservations, inventory consumption, or packing quantities.
- Show calculated date before submission.
- Revalidate the date and store status server-side during submission.

**Implementation: ✅ BUILT** — Form uses `noValidate` with custom inline field error messages (name required, WhatsApp format validated, address required when Delivery selected). Errors appear only after submission attempt and clear as user types. On submission with errors, form focuses and scrolls to the first invalid field. Order item summary displays product thumbnail (52px), name, size detail (e.g., "125g · Jar"), and line total.

### 13.3 Localization

- Bahasa Indonesia default.
- `ID | EN` switch.
- Persist preference locally on the device.
- Keep Bahasa Indonesia as the canonical copy and English as the paired translation in version-controlled TypeScript dictionary files inside the application repository.
- Use stable translation keys shared by both dictionaries and fail the type check or build when a key is missing from either language.
- Do not add a translation service, CMS, database translation table/editor, or runtime machine translation in V1.
- Never store translated enum labels as business data; persist stable domain values and translate only for display.

### 13.4 Customer convenience and privacy

- Show **Ingat data saya di perangkat ini** unchecked by default.
- On successful order submission, save name, normalized WhatsApp number, and selected language in browser-local storage only when the customer opted in.
- Never persist delivery address, customer note, cart contents, order number, order history, or payment information in this convenience record.
- When the customer turns the option off, clear any previously saved name and WhatsApp data. The non-identifying language preference may remain so the interface opens in the last selected language.
- Treat local values as untrusted convenience input: prefill the form, but validate and normalize them again on submission.
- Do not synchronize this preference between devices and do not represent it as a customer account or server-side consent record.
- Do not expose founder-only order data through predictable order numbers.
- Customer order tracking: A **Lacak** (Track) button in the storefront header opens a tracking view. Customer phones store order records locally (localStorage, max 20 newest first) as `{id, token}` pairs. Status is fetched on-demand only when the tracking view opens or when the customer manually refreshes (no polling). Lookups use both order id and unguessable 128-bit `public_token`; bad tokens return not-found (uniform with missing orders). The tracking response is read-only and customer-safe only: `{id, status, fulfillment, readyDates, items, total, isPaid, timestamps}` — never WhatsApp, address, note, or payment details. Tracking messages by state (0.15.0): "Estimasi siap" only while Perlu Disiapkan; a COMPLETED unpaid order shows `payAfterComplete`; cancelled orders show no payment line.

Delivery tracking timeline (0.16.0): delivery orders show an ordered four-step list (Pesanan diterima → Dikemas → Sedang diantar → Selesai) instead of the pickup chips. Each list is labelled with the order id, done steps show their date and time in Asia/Jakarta, and the current step carries `aria-current="step"`. Ready delivery orders not yet dispatched show "Siap dikirim". Cancelled delivery orders show one "Dibatalkan {date}" line instead of the timeline. The timeline uses `createdAt` (new in the customer view, ISO) alongside the existing ready/dispatch/completed timestamps. Pickup tracking is unchanged. The timeline still shows no name, address, or payment detail.

### 13.5 Viewport and navigation

**Sticky header:** Storefront header uses `position: sticky` to remain fixed at the top of the viewport during scroll. Root body element uses `overflow-x: clip` (not `overflow-x: hidden`) to avoid creating a scroll container that would collapse sticky positioning.

**Scroll-to-top on step change:** Every transition between storefront steps (shop → details, details → success, tracking toggle) calls `window.scrollTo(0, 0)` to ensure primary content is visible at the top of the viewport, improving navigation clarity and reducing friction.

**Implementation: ✅ BUILT** — Both behaviors implemented in `app/src/components/storefront.tsx`. The sticky header fix resolves an earlier issue where `overflow-x: hidden` on the body created an unintended scroll container; `overflow-x: clip` maintains the same overflow behavior without affecting sticky positioning (https://github.com/w3c/csswg-drafts/issues/5903).

### 13.6 Static assets

**REQUIRED:** Keep V1 logos, product photographs, packaging imagery, QRIS artwork, and interface assets in the Next.js repository and deploy them with the application through Vercel. Do not add Supabase Storage or Founder OS upload management in V1. Secrets and private customer documents must never be placed in the public static directory.

### 13.7 Paused store: sold-out popup (0.27.0)

**Implementation: ✅ BUILT** (0.27.0). When `storeStatus` is PAUSED, `app/src/components/storefront.tsx` renders a sold-out popup on the shop step. It replaces the former small paused banner.

- The popup is not closable. It has no close control, and Esc does nothing.
- It sits in a fixed layer below the sticky header (`.soldOutLayer`, z-index 15; the header is z-index 20), so the Lacak button and the ID/EN switch stay usable.
- The card (`.soldOut`) is dark wine (`var(--wine-deep)`) with cream text. It is at least 50dvh tall and at most 520px wide.
- The hero photo (`/le-nouette/hero.png`) sits in `.soldOutImg`, which stops 6px short of the bottom of the photo area. A wine-deep gradient shade (`.soldOutShade`) covers the photo, solid from 90% down. The photo container (`.soldOutPhoto`) has a wine-deep background. The eyebrow and the title sit over the photo, as on the page hero. The body text sits below the photo and overlaps it by 1px (`margin-top: -1px`).
- On Android Chrome, a thin light line appeared between the photo and the wine text at fractional pixel sizes. The zoom-animated, scaled photo bleeds a 1px row past the fractional clip edge. The 6px inset, the solid shade from 90%, the 1px body overlap and the wine-deep photo background remove that row. Pixel scan at five phone sizes, 2.625 device scale, animation on and off: no seam row. A re-check on a real Android device is still open for the owner.
- The copy lives in `i18n.ts` in both locales as `soldOutTitle`, `soldOutBody`, `soldOutNotify` and `waNotifyMessage`. The popup reads it through `t()`. `pausedTitle` and `pausedSub` were removed from both dictionaries.
  - ID: "Yah, stoknya sudah habis!" / "Terima kasih atas antusiasmenya. Nantikan batch berikutnya, ya. Jangan sampai ketinggalan!"
  - EN: "Oops, we're sold out!" / "Thank you for the amazing support. Stay tuned for our next batch. Don't miss out!"
- A white "SOLD OUT" seal (`/le-nouette/stamp.png`, the owner's artwork, a 1254x1254 transparent PNG) sits on the photo's top-right corner. `next/image` renders it at 120px wide, or 72px under 360px viewport width (`.soldOutStamp`), tilted -8deg with a drop shadow. The seal is English-only and shows in both languages. It is `aria-hidden`.
- Files: `app/src/components/storefront.tsx` (overlay markup and stamp), `app/src/components/storefront.module.css` (`.soldOut*` classes and the reduced-motion block), `app/src/lib/i18n.ts` (copy keys), `app/public/le-nouette/stamp.png` (seal artwork).
- The locale comes from the header ID/EN switch. Switching language while the popup is open swaps the text live, and the switch stays usable.
- Below the body, a WhatsApp button (`.soldOutCta`) opens `wa.me` with a prefilled message, so the customer can ask to be told about the next batch. The label comes from `soldOutNotify` and the prefilled text from `waNotifyMessage`. The number comes from `NEXT_PUBLIC_WHATSAPP_NUMBER`. The button is hidden when that variable is unset. Nothing goes to the backend and nothing is stored. The module-level `waLink` helper in `storefront.tsx` is shared with order tracking.
- Motion runs only under `prefers-reduced-motion: no-preference`: the card fades up on entry, the photo zooms slowly over 14 seconds, and the stamp pops in. Reduced-motion users get the static layout.
- The shop content is `inert` while paused. The server still rejects new orders (see [acceptance-tests](./acceptance-tests.md) item 8).
- Only the shop step shows the popup. Tracking, details and success are unaffected.
- The "open for orders" promise line is hidden while paused.
- While paused, the page calls `router.refresh()` every 30 seconds (`REOPEN_POLL_MS`). Each refresh re-renders the server page, so it also reads the database. When the founder reopens the store, the popup disappears on the next refresh, measured at about 30 seconds. This store-status refresh is separate from the order tracking rule in §13.4, which has no polling.

Layout check (0.27.0): the popup is 50% of viewport height at 390px and 1440px. At 320x568 it is 61%, because the CTA label wraps. No clipping or overflow at 320px, 390px or 1440px, in light and dark, in ID and EN.

### 13.8 Storefront layout (0.31.0)

Visual redesign only. No behavior, DB, domain or i18n change. Colors and tokens in `app/src/app/globals.css` are unchanged, and the storefront keeps its wine palette.

- **Header.** A left-aligned wordmark, and a right-side tools group: the Lacak button as a ghost pill, and the ID/EN switch as an underlined text toggle. Tap targets are 44px.
- **Hero.** On mobile (under 900px) a full-bleed photo directly under the header, `clamp(340px, 40dvh, 460px)` tall (at least a third of the screen), with a vertical dark scrim. The copy sits above the fade: 88px bottom padding, `z-index: 1`, soft text shadow, headline 30 to 38px. The promise card and the first product card show on the first screen at 390x844.
- **Hero fade.** A `::after` layer with `var(--cream)` covers the bottom 34% of the hero, from transparent to solid, so the photo dissolves into the catalog in light and dark. It is off on desktop, where the pinned rounded hero keeps its own scrim.
- **Product cards.** A 3:4 photo, copy on top, price and stepper on one row, and a quiet stock line ("Sisa N", or "Habis" at 0). A selected card has a wine ring, a tint and a count badge on the photo. A sold-out card is dashed and desaturated, with a "Habis" pill.
- **Sticky bar.** The total is 20px bold. Under 360px it is 16px and the arrow icon is hidden. The bar slides in once.
- **Desktop (900px and up).** The shell is 1120px wide. On the shop step the hero is pinned left and the catalog sits right. On the details step the form sits left and a sticky summary sits right. The sticky bar floats as a 560px card.
- **Details step.** Fulfillment choices are cards with icon tiles. Fields are grouped in one card with 48px inputs. A pay-note banner sits in the summary.
- **Success.** A filled check badge, a dashed order-number pill and a green WhatsApp notice.
- **Tracking.** Only the order id (display font) and the card gap changed.
- **Motion.** One entrance animation per screen. It is disabled under `prefers-reduced-motion`.

Layout check (0.31.0): viewed at 390px, 320px and 1440px, light and dark, on the shop, selected, details, validation error, success and tracking steps. No horizontal overflow and no console errors. Not verified: the reviewer persona pass, the e2e suite, and a real Android device.

## Founder OS theme (0.17.0)

> **Mandatory reference:** the full token table, components, layout rules and the new-page checklist are in [Founder OS Design System](./founder-os-design-system.md). Follow it for every new Founder page or feature.

Founder screens use the "Cool Slate" palette, scoped to the `.app` wrapper in `app/src/components/founder.module.css` by overriding the global tokens in light and dark. The storefront keeps the wine palette. New tokens: `--on-primary`, `--primary-hover`, `--control`, `--chip`, `--danger-fg` (the `--alert-*` family was replaced by `--danger-*` in 0.22.0), `--side-*`, `--hero-*`. Do not hard-code colors in founder components; use the tokens. Design source: Design artifact "Founder OS Redesign". All four phases are done (shell, Beranda, Pesanan, Stok, Keuangan, Kalender, Invoice, Pengaturan, Login). The login page scopes the same tokens on its own `.page` wrapper. New tokens also: `--bar-neutral`, `--chart-1..3`. See [changelog 0.17.0](../changelog.md).
