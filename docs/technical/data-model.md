# Core Data Model

[← Technical spec hub](../technical-spec.md)

**Implementation: 🚧 PARTIAL** — Postgres persistence is live (`app/src/lib/db/`, migrations via Drizzle at `app/drizzle/`). The lean schema reflects `operations.ts` state shape, not the full 18-table spec (see `docs/superpowers/specs/2026-09-21-supabase-persistence-design.md`). In-memory fallback to browser sessionStorage remains for offline handling during development. See [implementation-status.md](../implementation-status.md).

## 6. Core data model

The field lists below define required business data, not exact migration syntax.

### 6.1 `founder_users`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `name` | text | required |
| `login_identifier` | text | unique |
| `auth_user_id` | identifier | unique reference to Supabase Auth user |
| `active` | boolean | default true |
| timestamps | timestamp | required |

Both founders have the same authorization policy in V1.

**REQUIRED:** Use Supabase Auth with email/password. Exactly two pre-approved individual founder accounts are provisioned manually for launch. Public self-registration and shared credentials are prohibited. Each authenticated Supabase user must map to one active `founder_users` record before Founder OS access is granted.

### 6.2 `customers`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `name` | text | required for active customer; nullable after anonymization |
| `whatsapp_normalized` | text | required and unique for active customer; nullable after anonymization |
| `whatsapp_display` | text | optional original formatting |
| `anonymized_at` | timestamp | nullable |
| timestamps | timestamp | required |

**PROPOSED:** match repeat customers using normalized WhatsApp number. Do not require an account, email, birthday, saved address, or password.

### 6.3 `products`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `code` | enum/text | `MILIEU`, `GRANDE`; unique |
| `name` | text | customer-facing name |
| `sellable_weight_g` | decimal | 125 or 225 |
| `package_label` | text | Jar or Pouch |
| `current_price_rp` | integer | non-negative |
| `active` | boolean | controls catalog visibility |
| `ordering_enabled` | boolean | independent SKU availability switch |
| display fields | text/assets | localized copy and imagery |
| timestamps | timestamp | required |

### 6.4 `inventory_items`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `code` | enum/text | unique |
| `name` | text | required |
| `unit` | enum | `GRAM` or `PIECE` |
| `active` | boolean | default true |
| `reorder_threshold` | decimal | nullable until configured |
| `purchase_increment` | decimal | nullable |
| `minimum_recommended_purchase` | decimal | nullable; applied after upward rounding |
| timestamps | timestamp | required |

Required V1 item codes (7 items as of 0.11.0):

```text
RAW_CHEESE_G
JAR_125
POUCH_225
STICKER_SQUARE_MILIEU
STICKER_SQUARE_GRANDE
STICKER_ROUND
JAR_SEAL
```

Expiration labels remain a COGS assumption rather than operational inventory in V1.

### 6.5 `product_recipe_items`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `product_id` | identifier | foreign key |
| `inventory_item_id` | identifier | foreign key |
| `quantity_per_unit` | decimal | positive |
| `effective_from` | date | required |
| `effective_to` | date | nullable |

Initial active recipes:

| Product | Item | Quantity |
|---|---|---:|
| Milieu | Raw cheese | 125 g |
| Milieu | Jar | 1 |
| Milieu | Square sticker (Milieu) | 1 |
| Milieu | Round sticker | 1 |
| Milieu | Jar seal | 1 |
| Grande | Raw cheese | 225 g |
| Grande | Pouch | 1 |
| Grande | Square sticker (Grande) | 1 |

Recipe versions must be effective-dated so a later yield correction does not alter old reservations or consumption records.

### 6.6 `orders`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `order_number` | text | immutable, unique |
| `customer_id` | identifier | foreign key |
| `fulfillment_status` | enum | required |
| `payment_status` | enum | derived or synchronized |
| `currency` | text | fixed `IDR` |
| `subtotal_rp` | integer | captured at order creation/edit |
| `delivery_fee_rp` | integer | normally zero/pass-through in V1 |
| `total_rp` | integer | required |
| `customer_locale` | enum | `id` or `en` |
| `ordered_at` | timestamp | immutable |
| `actual_ready_at` | timestamp | nullable |
| `completed_at` | timestamp | nullable |
| `cancelled_at` | timestamp | nullable |
| `cancellation_reason` | text | nullable |
| `public_token` | text | 128-bit hex, unique, not null; unguessable read-only lookup token for customer status tracking |
| `referral_source` | enum | nullable; source of referral (Teman, keluarga, Instagram, WhatsApp, Lainnya) |
| `referral_name` | text | nullable; customer-supplied referrer name or account (max 60 characters) |
| timestamps | timestamp | required |

Fulfillment states:

```text
NEEDS_PREPARATION
READY_FOR_HANDOVER
COMPLETED
CANCELLED
```

Payment states:

```text
UNPAID
PARTIALLY_PAID
PAID
REFUNDED
```

`PARTIALLY_PAID` is included because the data model supports multiple payment records even if the UI rarely uses it.

### 6.7 `order_items`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `order_id` | identifier | foreign key |
| `product_id` | identifier | foreign key |
| `product_name_snapshot` | text | historical display value |
| `unit_price_rp` | integer | captured current price |
| `quantity` | integer | positive |
| `line_total_rp` | integer | unit price × quantity |
| `ready_quantity` | integer | quantity allocated from Product Ready to Sell; default zero |
| `recipe_snapshot` | JSON or child rows | exact material quantities used for reservation |

**PROPOSED:** use normalized `order_item_recipe_snapshots` child rows instead of JSON if the selected stack makes relational reporting straightforward. Use one method, not both.

### 6.8 `fulfillments`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `order_id` | identifier | unique foreign key |
| `method` | enum | required |
| `promised_ready_date` | date | immutable original promise |
| `current_ready_date` | date | active operational date |
| `delivery_address` | text | required only for delivery |
| `customer_note` | text | nullable; maximum 180 Unicode characters |
| `dispatched_at` | timestamp | nullable; external delivery only |
| `personal_data_purged_at` | timestamp | nullable; set after address/note removal |
| timestamps | timestamp | required |

Methods:

```text
PICKUP
DELIVERY
```

Legacy values `PICKUP_MANDIRI` and `PICKUP_BI` were rewritten to `PICKUP` by migration `app/drizzle/0007_pickup_single.sql`. The column has no DB CHECK; `normalizeFulfillment()` in `app/src/lib/domain/operations.ts` maps any legacy value to `PICKUP` as a fallback until 0007 is applied everywhere (production: pending, see [implementation-status](../implementation-status.md)).

### 6.9 `payments`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `order_id` | identifier | foreign key |
| `amount_rp` | integer | positive for receipt; negative for refund |
| `method` | enum | required |
| `status` | enum | `CONFIRMED`, `REVERSED` |
| `paid_at` | timestamp | required for confirmed receipt; defaults to current time |
| `verified_by` | founder ID | required; derived from authenticated founder session |
| `external_reference` | text | optional bank/QRIS reference |
| `mdr_rp` | integer | default zero |
| `note` | text | nullable founder note |
| timestamps | timestamp | required |

Methods:

```text
QRIS
BANK_TRANSFER
CASH
```

**REQUIRED:** These are the only payment methods selectable in V1. Every confirmed payment is manually verified by one of the two founders; displaying QRIS or receiving a customer claim does not confirm payment.

**REQUIRED:** Do not accept or store receipt-image uploads in V1. The payment row, audit event, optional reference, and optional note are the complete V1 evidence trail.

Order payment status is derived from confirmed net payments relative to `total_rp`. If stored for filtering performance, it must update in the same transaction as the payment record.

### 6.10 `inventory_movements`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `inventory_item_id` | identifier | foreign key |
| `movement_type` | enum | required |
| `quantity_delta` | decimal | signed; never zero |
| `unit_cost_rp` | decimal/integer | nullable except receipts where known |
| `total_cost_rp` | integer | nullable except receipts where known |
| `occurred_at` | timestamp | required |
| `packing_batch_id` | identifier | nullable foreign key |
| `order_id` | identifier | nullable foreign key |
| `created_by` | founder ID | nullable for system-generated entries |
| `reason_code` | enum/text | nullable |
| `note` | text | nullable |
| timestamps | timestamp | required |

Movement types:

```text
RECEIPT
PACKING_CONSUMPTION
ADJUSTMENT
REVERSAL
```

Reason codes include:

```text
PHYSICAL_COUNT
WEIGHING_DIFFERENCE
DAMAGED_OR_UNSUITABLE
INTERNAL_CONSUMPTION
QUALITY_SELECTION
OTHER
```

**REQUIRED:** movements are append-only. Corrections use reversal/adjustment entries.

### 6.11 `inventory_reservations`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `order_id` | identifier | foreign key |
| `inventory_item_id` | identifier | foreign key |
| `quantity` | decimal | positive |
| `status` | enum | required |
| `created_at` | timestamp | required |
| `released_at` | timestamp | nullable |
| `release_reason` | enum/text | nullable |

Statuses:

```text
ACTIVE
CONSUMED
RELEASED
```

Only `ACTIVE` reservations contribute to reserved stock.

### 6.12 `packing_batches`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `ready_date` | date | unique for active batch in V1 |
| `status` | enum | `OPEN`, `COMPLETED`, `REOPENED` |
| `completed_at` | timestamp | nullable |
| `completed_by` | founder ID | nullable |
| timestamps | timestamp | required |

### 6.13 `packing_batch_orders`

| Field | Type | Rule |
|---|---|---|
| `packing_batch_id` | identifier | foreign key |
| `order_id` | identifier | foreign key, unique while active |
| `assigned_at` | timestamp | required |

Orders join the batch matching `current_ready_date`. Cancelling or rescheduling an uncompleted order removes or reassigns that membership transactionally.

### 6.14 `ready_product_movements`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `product_id` | identifier | Milieu or Grande foreign key |
| `quantity_delta` | integer | signed; never zero |
| `movement_type` | enum | `EXTRA_PACKED`, `ALLOCATED_TO_ORDER`, `ADJUSTMENT`, `REVERSAL` |
| `packed_at` | timestamp | required for `EXTRA_PACKED` |
| `expires_on` | date | required for `EXTRA_PACKED`; one calendar month after local packing date |
| `packing_batch_id` | identifier | nullable source batch reference |
| `order_id` | identifier | nullable when allocated |
| `source_movement_id` | identifier | source `EXTRA_PACKED` movement for FIFO allocation/reversal |
| `created_by` | founder ID | required for manual entries |
| `note` | text | nullable |
| timestamps | timestamp | required |

`READY_TO_SELL = SUM(ready_product_movements.quantity_delta)` by product. The only product values are the existing Milieu and Grande SKUs; movements never create product variants. Movements are append-only.

Recording `EXTRA_PACKED` is a separate founder command after the confirmed batch remains exact. In one transaction, post component `PACKING_CONSUMPTION` movements from the active product recipe and add the positive ready-product movement. Reject the action if it would produce a negative component balance without explicit stock reconciliation.

For a new or edited order, allocate ready units automatically from the oldest positive, unexpired `EXTRA_PACKED` sources first. Post negative `ALLOCATED_TO_ORDER` movements linked to the order and source. Exclude sources whose `expires_on` is before the local allocation date. `to_pack_quantity = order_item.quantity - order_item.ready_quantity`; only `to_pack_quantity` creates component reservations and packing demand. If every order item is fully covered, set the order to `READY_FOR_HANDOVER`; otherwise keep it `NEEDS_PREPARATION` until the uncovered quantities are packed. Cancellation or quantity reduction posts reversals that restore the linked ready units when still valid; expired restored units remain unavailable for allocation.

**Implementation: ✅ BUILT** — the ready-product tier is fully implemented. Schema: `ready_product_movements` table applied via migration `app/drizzle/0001_smart_spiral.sql`, with `order_items.ready_quantity` column for allocation tracking. Domain logic in `app/src/lib/domain/operations.ts` (recordExtraPacked, adjustReady, readyBalances, readySources, FIFO allocation in createOrder, reversal on cancelOrder). Quantity-reduction reversal on editOrder is deferred. See [Founder OS](../product/founder-os.md) and [Inventory Model](../product/inventory-model.md).

### 6.15 `availability_dates`

| Field | Type | Rule |
|---|---|---|
| `date` | date | primary/unique business date |
| `status` | enum | `AVAILABLE`, `UNAVAILABLE`, `HOLIDAY` |
| `reason` | text | nullable |
| `source` | enum | `FOUNDER_CLOSURE`, `FOUNDER_HOLIDAY`, `SYSTEM` |
| `created_by` | founder ID | nullable |
| timestamps | timestamp | required |

Indonesian national holidays are entered and maintained manually by the founders. Initial setup may create multiple holiday dates in one batch; later dates may be added or edited individually. A holiday defaults to `HOLIDAY` and unavailable. Calendar changes affecting confirmed orders must use the explicit rescheduling workflow. V1 does not call an external holiday provider.

### 6.16 `store_status`

Singleton configuration:

| Field | Type | Rule |
|---|---|---|
| `status` | enum | `OPEN`, `PAUSED` |
| `pause_reason` | text | nullable |
| `resume_date` | date | nullable |
| `updated_by` | founder ID | required for change |
| `updated_at` | timestamp | required |

### 6.17 `order_reschedules`

| Field | Type | Rule |
|---|---|---|
| `id` | identifier | primary key |
| `order_id` | identifier | foreign key |
| `from_ready_date` | date | required |
| `to_ready_date` | date | required |
| `reason_code` | enum/text | required |
| `reason_note` | text | nullable |
| `changed_by` | founder ID | required |
| `changed_at` | timestamp | required |
| `customer_notified_at` | timestamp | nullable |

### 6.18 `audit_events`

Record consequential actions not already self-evident from append-only ledgers:

```text
ORDER_CREATED
ORDER_EDITED
ORDER_CANCELLED
ORDER_STATUS_CHANGED
PACKING_COMPLETED
PAYMENT_RECORDED
PAYMENT_REVERSED
INVOICE_CREATED
INVOICE_EDITED
INVOICE_DELETED
INVOICE_PAID:<method>
INVOICE_UNPAID
STOCK_RECEIVED
STOCK_ADJUSTED
DATE_BLOCKED
ORDER_RESCHEDULED
STORE_PAUSED
STORE_RESUMED
```

Store actor, timestamp, entity type/ID, and compact before/after metadata. Do not duplicate whole database rows.

### 6.19 `company_settings`

**Implementation: 🚧 PARTIAL** (invoice feature, migration `0005_invoices.sql`; see [implementation-status.md](../implementation-status.md)). Single row (`id` = 1). Read and written by `app/src/lib/db/settings.ts` (`getSettings`, `saveSettings`); outside the `loadState`/`diffAndWrite` model.

| Field | Type | Notes |
|---|---|---|
| `name`, `phone`, `email`, `address`, `instagram` | text | default empty; "Info Perusahaan" block on invoice |
| `payment_info` | text | multiline payment lines; "Keterangan" block |
| `footer_note` | text | default note text for new invoices |
| `signature_name` | text | printed under the signature line |
| `logo_base64`, `logo_mime` | text | nullable; PNG or JPG checked by magic bytes, max 500 KB; base64 text, not a file or bytea (Vercel filesystem is read-only) |

### 6.20 `invoices`

**Implementation: 🚧 PARTIAL** (as 6.19; migrations `0005_invoices.sql` and `0006_invoice_payment.sql`). Snapshot per invoice, editable only while unpaid. Read and written by `app/src/lib/db/invoices.ts` (`createInvoice`, `updateInvoice`, `deleteInvoice`, `setInvoicePaid`, `getInvoice`, `listInvoices`); outside the `loadState`/`diffAndWrite` model.

| Field | Type | Notes |
|---|---|---|
| `id` | serial | primary key |
| `number` | text | unique, `INV/YYYY/NNNN`; allocated by upserting `invoice_counters` under advisory lock key 2 (domain commands use key 1). Never edited; deleted numbers are not reused |
| `order_id` | text | nullable; plain text, no foreign key, so invoices survive order reset and e2e truncation |
| `issued_at`, `due_date` | date | |
| `buyer_name`, `buyer_phone`, `buyer_address` | text | buyer snapshot |
| `lines` | jsonb | `InvoiceLine[]`: name, description, quantity, unitPrice, discount (Rp per line), taxPercent |
| `delivery_fee`, `paid` | integer | Rp. `paid` is set to `total` on mark paid and reset to 0 on undo |
| `notes` | text | |
| `company` | jsonb | `InvoiceCompany` snapshot at issue time; refreshed on edit only when the founder opts in |
| `subtotal`, `tax`, `total` | integer | recomputed server-side by `computeTotals`; client values are not trusted |
| `created_at` | timestamptz | |
| `paid_at` | timestamptz | nullable; null = unpaid. This is the paid flag |
| `paid_method` | text | nullable; `TRANSFER`, `QRIS` or `CASH`, set with `paid_at` |
| `order_payment_id` | text | nullable; the order payment this invoice created on mark paid. Null when the order was already paid or the invoice is manual. Used by undo to reverse exactly that payment |

Amount due ("Jumlah Tertagih") is derived as `total − paid`, not stored. Edit and delete are allowed only while `paid_at` is null; the SQL guards (`paid_at is null` / `is not null`) make double clicks and stale tabs safe.

### 6.21 `invoice_counters`

**Implementation: 🚧 PARTIAL** (migration `0006_invoice_payment.sql`; RLS enabled). One row per year. `last_seq` is the highest sequence ever issued for that year, so deleting the newest invoice does not free its number. Seeded from existing invoices (max sequence per year). Gaps are intentional.

| Field | Type | Notes |
|---|---|---|
| `year` | integer | primary key |
| `last_seq` | integer | not null; incremented under advisory lock key 2 in `createInvoice` |

### 6.22 `buyers`

**Implementation: 🚧 PARTIAL** (0.26.0; migration `0008_buyers.sql`, RLS enabled, no policies). Directory of earlier invoice buyers, used to autofill the wizard's buyer step. Read and written by `app/src/lib/db/buyers.ts` (`upsertBuyer`, `searchBuyers`); outside the `loadState`/`diffAndWrite` model. Applied to local `le_nouette_dev` and `le_nouette_e2e`, and to production on 19 November 2026 (9 buyers backfilled). See [implementation-status.md](../implementation-status.md).

| Field | Type | Notes |
|---|---|---|
| `id` | serial | primary key |
| `name` | text | not null. A known phone keeps its stored name |
| `phone` | text | not null, unique. Normalised `62…` key from `toWaNumber()` (`+62 812…`, `0812…` and `62812…` are one row) |
| `address` | text | not null, default empty. Takes the newest non-empty value |
| `updated_at` | timestamptz | bumped on every save. Search orders by it, newest first |

Index `buyers_name_prefix_idx` on `lower(name)` (`text_pattern_ops`) serves the prefix search: at least 2 characters, at most 8 results. `%`, `_` and `\` in the query match literally.

Save and backfill rules:

- After an invoice is created or edited, its buyer is upserted. A buyer with an empty name or an empty or invalid phone is skipped, and the invoice still saves.
- Keep-name rule: a known phone keeps its stored name, so one mistyped digit cannot rename another customer. The address is overwritten by the newest save, but an empty address never erases a stored one.
- Backfill (migration 0008, run once): distinct buyers from non-cancelled `orders` (customer name and WhatsApp, address when present) and from `invoices`. The phone rule runs in SQL and matches `toWaNumber()` for ordinary numbers. Rows that do not match are skipped. The most recent row per phone wins. Postgres `\s` does not match every Unicode space that JavaScript `\s` matches, so such a number is skipped by the backfill and saved later by the app.
- `invoices` stay immutable snapshots with no foreign key to `buyers`. Editing a buyer changes no issued invoice.
- `resetSeedAction` and the dev seed clear the table. No delete or anonymize path exists yet (see [security §15.4](./security.md#154-retention-and-anonymization)).

### 6.23 `batch_stock`

**Implementation: ✅ BUILT** (0.28.0; migration `0009_batch_stock.sql`, RLS enabled, no policies). One row per product holding the current batch's sales cap. Loaded by `load-state.ts` into `State.batchStock` and written by `diff-and-write.ts`. Applied to local `le_nouette_dev` and `le_nouette_e2e`, and to production on 10 December 2026. See [implementation-status.md](../implementation-status.md).

| Field | Type | Notes |
|---|---|---|
| `product_id` | text | primary key (`milieu`, `grande`) |
| `quota` | integer | not null, default 0. The founder's total for the batch |
| `started_at` | timestamptz | not null, default now(). Orders created before this moment do not count |

Remaining is derived, not stored: `quota` minus the units of this product in non-cancelled orders with `created_at >= started_at` (`soldInBatch` and `batchRemaining` in `app/src/lib/domain/operations.ts`). A cancelled order therefore frees its units without any special handling.

Rules:

- The migration inserts both products at quota 0 with `started_at` set to the migration time. The storefront shows sold out from that point until the founder sets totals.
- A missing row (for example after `resetSeedAction`, which deletes the table's rows) reads as quota 0 with `started_at` 1970-01-01.
- `setBatchQuota` keeps `started_at`. `startNewBatch` sets `started_at` to now. Both reject a non-integer or negative quota, and `setBatchQuota` rejects a quota below the units already sold.

---

## 7. Derived values and invariants

### 7.1 Inventory balances

For each inventory item:

```text
ON_HAND = SUM(inventory_movements.quantity_delta)
RESERVED = SUM(active inventory_reservations.quantity)
AVAILABLE_TO_PROMISE = ON_HAND - RESERVED
```

`AVAILABLE_TO_PROMISE` may be negative when accepted future demand relies on replenishment. Negative ATP is a planning warning, not database corruption.

### 7.2 Order totals

```text
line_total = unit_price × quantity
subtotal = SUM(line_total)
total = subtotal + delivery_fee
amount_paid = SUM(confirmed payments) - SUM(confirmed refunds)
receivable = MAX(total - amount_paid, 0)
```

### 7.3 Required invariants

1. Order item quantity is a positive integer.
2. Every non-cancelled order has at least one item.
3. Delivery fulfillment requires a non-empty address.
4. Pickup must not require an address.
5. Original `promised_ready_date` never changes.
6. `current_ready_date` changes only through a recorded reschedule.
7. A completed packing batch cannot be completed twice.
8. Packing consumption and reservation consumption occur in the same transaction.
9. A cancelled order has no active reservations.
10. A completed order may be unpaid.
11. Payment status does not change fulfillment status.
12. Inventory movements cannot be edited or deleted after posting.
13. Historical order price does not follow current product price.
14. Historical material usage follows the recipe snapshot, not the current recipe.
15. Only founders may access Founder OS or mutate operational data.

**Implementation: ✅ BUILT** — this invariant set is enforced by the pure domain state machine (`app/src/lib/domain/operations.ts`, `DomainError`) and covered by `app/src/lib/domain/domain.test.ts`. Invariant 15 (auth) is not yet enforced anywhere since Founder OS has no access control.
