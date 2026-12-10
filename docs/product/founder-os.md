# Founder OS and Packing Workflow

[← Product spec hub](../product-spec.md)

**Implementation: 🚧 PARTIAL** — the full Founder OS UI (Beranda, Pesanan Kanban, Stok, Availability, Keuangan) is built at `app/founder/*`. §8.1 Access model is partially built: `/founder/*` is gated by a login screen and signed session cookie, but with a single shared env-var credential rather than per-founder Supabase Auth accounts. See [implementation-status.md](../implementation-status.md).

## 8. Founder OS

### 8.1 Access model

**LOCKED**

- Both founders have identical access and permissions in V1.
- No role-management system is needed in V1.
- The household helper has no account and no system access.
- Founder OS is restricted to two pre-approved individual founder accounts; public signup and shared credentials are not allowed.
- Founder login uses Supabase Auth with individual email/password accounts. The two launch accounts are manually provisioned, public signup is disabled, and access is verified server-side against the approved founder records.

**Implementation: 🚧 PARTIAL** — login screen and session gating exist (`app/src/proxy.ts`), but as a single shared credential, not individual per-founder Supabase Auth accounts as specced above.

### 8.2 Information architecture

Primary navigation:

1. **Beranda** — attention, today's operation, availability snapshot, and compact business health.
2. **Pesanan** — operational Kanban, order detail, history, and search.
3. **Stok** — raw materials, packaging, reservations, packing requirements, receipts, projected shortages, stock opname, and the per-batch sales quota per product ("Stok batch", see [inventory-model §10.9](./inventory-model.md)).
4. **Keuangan** — payment reconciliation, receivables, revenue, costs, and estimated gross profit.

**Mobile header:** On narrow screens, the header displays page title and founder avatar only. Secondary actions (export, logout) are accessed via the avatar menu dropdown, not always-visible in the top bar, to preserve screen space for primary content.

**Built beyond the four-tab nav (partial):** Invoice (`/founder/invoices`: list plus a four-step `/new` wizard, with PDF download, edit while unpaid, mark/undo paid linked to the order payment, and delete while unpaid. The buyer step suggests earlier buyers as the owner types a name (2 characters or more). Picking one fills phone and address; typing a new name works as before (0.26.0, [data-model §6.22](../technical/data-model.md#622-buyers)). See [payments-and-receivables §11.4](./payments-and-receivables.md#114-invoice-payment-founder-os)) and Pengaturan (`/founder/settings`: company details and logo). Pengaturan is not in the mobile bottom bar (no room at 390px); it is in the avatar menu. Status and open checks: [implementation-status.md](../implementation-status.md); PDF rules: [notifications-and-reporting.md §17.2](../technical/notifications-and-reporting.md#172-invoice-pdf-founder-os).

**ASSUMPTION:** Availability Calendar and Pause Orders may live within Beranda and/or Pengaturan, but must remain easy to reach.

### 8.3 Beranda

**LOCKED:** Beranda is an action dashboard, not primarily an analytics dashboard. Within five seconds, a founder should understand what requires attention.

Priority content:

- orders needing preparation;
- orders ready for handover;
- unpaid/overdue receivables;
- next packing batch;
- material shortages or restock deadlines;
- affected orders requiring rescheduling;
- store pause/availability state.

Secondary business summary:

- sales;
- estimated gross profit;
- order and unit count;
- receivables;
- inventory health.

Every attention card should deep-link to the relevant filtered work list.

### 8.4 Mobile order Kanban

**LOCKED:** The operational order states are:

```text
NEEDS_PREPARATION → READY_FOR_HANDOVER → COMPLETED
                                  ↘ CANCELLED when applicable
```

Canonical Bahasa labels:

- **Perlu Disiapkan**
- **Siap Diserahkan**
- **Selesai**

Rules:

- An accepted customer order immediately enters **Perlu Disiapkan**; there is no manual "approve new order" stage.
- "Baru" may exist as an unread badge, never as a fulfillment state.
- On mobile, states appear as horizontally selectable tabs with vertical order cards beneath, rather than squeezed side-by-side columns.
- Cards show order number, customer, concise item quantities, fulfillment location/date, fulfillment status, and separate payment status.
- Primary state changes use explicit buttons such as **Tandai Siap Diserahkan** and **Tandai Selesai**.
- Since 0.24.0, **Tandai Dikirim** on a delivery order before its planned date asks for one confirm ("Jadwal kirim ... Kirim sekarang lebih awal?") and then dispatches. The planned date stays on the card. The confirm is a UI prompt; the server only checks the `allowEarly` flag ([workflows §11.4](../technical/workflows.md#114-payment-gate-for-external-delivery)).
- Swipe-to-change-status is not a V1 primary action because accidental transitions have operational consequences.

### 8.5 Independent payment state

**LOCKED:** Payment status and fulfillment status are independent dimensions.

```text
payment_status = UNPAID | PAID | REFUNDED
```

Therefore, `COMPLETED + UNPAID` is valid and represents a receivable. Completed-but-unpaid orders leave the active fulfillment board but remain visible as required attention in Beranda and Keuangan.

---

## 9. Packing workflow

### 9.1 Real-world workflow

**LOCKED**

1. Customer orders are accepted into the system.
2. The system groups demand by promised ready date.
3. Founder OS aggregates required units by SKU and calculates the bill of materials.
4. A founder communicates the simple quantities to the helper verbally or through normal WhatsApp.
5. The helper repacks, weighs, seals, applies brand stickers and expiration labels, and arranges finished orders for transport.
6. A founder confirms **Packing Selesai** after the helper reports completion.
7. The relevant orders move from **Perlu Disiapkan** to **Siap Diserahkan**.
8. Founders hand over pickup orders during their normal commute or arrange customer-paid external delivery.
9. Handover marks the order **Selesai**; payment may remain unpaid independently.

**Implementation: ✅ BUILT** — all steps including step 8's "allocate from Product Ready to Sell first" behavior (§10.1) are now built. Orders allocate oldest-first from the ready ledger before reserving raw materials. See [implementation-status.md](../implementation-status.md) for test sections §19.8 (items 47–50).

### 9.2 Packing batch behavior

**LOCKED:** Packing batches arise automatically from orders sharing a promised ready date. Founders do not need to create batches manually.

A packing summary should show:

- promised ready date;
- number of orders;
- quantity of Milieu and Grande;
- calculated cheese requirement;
- packaging requirement for all tracked components;
- available inventory and any shortage;
- affected order detail when needed.

**LOCKED:** Packing completes either for the whole date-based batch (**Packing Selesai** on Beranda) or for one order at a time (**Selesai Packing** on that order's Pesanan card). **Packing Selesai** confirms the entire batch: if any required quantity remains unpacked, the batch stays open and none of its included orders move automatically to **Siap Diserahkan**. A batch completion skips orders already packed individually. A single-order **Selesai Packing** moves only that order to **Siap Diserahkan**. Partial batch completion and partial material allocation are excluded from V1.

### 9.3 Capacity context

**LOCKED:** The helper typically packs at night and historically spends about 5–6 hours on a batch around 40–50 supplier packs/products, including weighing, repacking, sealing, labeling, and boxing.

**ASSUMPTION:** Packing capacity is currently manageable but should be observed as volume grows. The calendar may later need daily order caps or a `LIMITED` state.
