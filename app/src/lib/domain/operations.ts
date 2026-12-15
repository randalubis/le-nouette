// Pure domain commands: (state, input, now) => new state. Each command is all-or-nothing:
// it either returns a complete new state or throws DomainError and leaves the old state untouched.
// The same functions move behind server actions + Postgres transactions when Supabase lands.

import { inventoryItems, productById, products, type ItemId, type ProductId, type Recipe } from "./catalog.ts";
import { addMonth, formatDate, isOperational, jakartaNow, promisedReadyDate, type Calendar, type DateStatus } from "./schedule.ts";

export type Fulfillment = "PICKUP" | "DELIVERY";
/** Any non-DELIVERY value is pickup: covers legacy PICKUP_MANDIRI/PICKUP_BI rows before migration 0007 reaches production. */
export const normalizeFulfillment = (f: string): Fulfillment => (f === "DELIVERY" ? "DELIVERY" : "PICKUP");
export type OrderStatus = "NEEDS_PREPARATION" | "READY_FOR_HANDOVER" | "COMPLETED" | "CANCELLED";
export type PaymentMethod = "TRANSFER" | "QRIS" | "CASH";
export const referralSources = ["TEMAN_KELUARGA", "INSTAGRAM", "WHATSAPP", "LAINNYA"] as const;
export type ReferralSource = (typeof referralSources)[number];

export type OrderItem = { productId: ProductId; name: string; unitPrice: number; quantity: number; recipe: Recipe; readyQuantity?: number };
export type Payment = { id: string; amount: number; method: PaymentMethod; at: string; reversedAt?: string };
export type Order = {
  id: string; idempotencyKey: string; publicToken: string; createdAt: string;
  customer: { name: string; whatsapp: string }; fulfillment: Fulfillment; address?: string; note?: string;
  items: OrderItem[]; total: number;
  promisedReadyDate: string; currentReadyDate: string; status: OrderStatus;
  readyAt?: string; dispatchedAt?: string; completedAt?: string; cancelledAt?: string;
  payments: Payment[];
  referral?: { source: ReferralSource; name?: string };
};
export type Movement = { id: string; itemId: ItemId; delta: number; reason: "RECEIPT" | "STOCK_OPNAME" | "PACKING_CONSUMPTION"; at: string; ref?: string };
export type ReadyMovement = {
  id: string; productId: ProductId; delta: number; type: "EXTRA_PACKED" | "ALLOCATED_TO_ORDER" | "ADJUSTMENT" | "REVERSAL";
  at: string; packedAt?: string; expiresOn?: string; orderId?: string; sourceId?: string; note?: string;
};
export type Reservation = { orderId: string; itemId: ItemId; quantity: number; state: "ACTIVE" | "CONSUMED" | "RELEASED" };
export type AuditEvent = { at: string; action: string; ref?: string };

/** Per-product sales cap for the current batch. Remaining is derived (quota minus units sold since startedAt), never stored. */
export type BatchStock = Record<ProductId, { quota: number; startedAt: string }>;

export type State = {
  version: 1; seq: number;
  orders: Order[]; movements: Movement[]; reservations: Reservation[]; readyMovements: ReadyMovement[];
  calendar: Calendar; storeStatus: "OPEN" | "PAUSED"; audit: AuditEvent[]; batchStock: BatchStock;
};

export class DomainError extends Error {}
const fail = (message: string): never => { throw new DomainError(message); };

export const emptyBatchStock = (): BatchStock => Object.fromEntries(products.map((p) => [p.id, { quota: 0, startedAt: "1970-01-01T00:00:00.000Z" }])) as BatchStock;
export const emptyState = (): State => ({ version: 1, seq: 0, orders: [], movements: [], reservations: [], readyMovements: [], calendar: {}, storeStatus: "OPEN", audit: [], batchStock: emptyBatchStock() });

/** Same quota for every product, startedAt kept. For tests and seeds. */
export const withQuota = (state: State, quota: number): State => ({
  ...state,
  batchStock: Object.fromEntries(products.map((p) => [p.id, { ...state.batchStock[p.id], quota }])) as BatchStock,
});

// ---------- derived values (tech spec §7) ----------

export const amountPaid = (order: Order) => order.payments.filter((payment) => !payment.reversedAt).reduce((sum, payment) => sum + payment.amount, 0);
export const receivable = (order: Order) => Math.max(order.total - amountPaid(order), 0);
export const isPaid = (order: Order) => receivable(order) === 0;

// Income = COMPLETED orders only. Money on active orders is "held"; money on cancelled orders is "refund due".
export function financeSummary(state: State, now: Date = new Date()) {
  const live = (o: Order) => o.payments.filter((p) => !p.reversedAt);
  const sumPaid = (orders: Order[]) => orders.reduce((sum, o) => sum + amountPaid(o), 0);
  const completed = state.orders.filter((o) => o.status === "COMPLETED");
  const refundOrders = state.orders.filter((o) => o.status === "CANCELLED" && amountPaid(o) > 0);
  const month = jakartaNow(now).date.slice(0, 7);
  const receivedPayments = completed.flatMap(live);
  const received = receivedPayments.reduce((sum, p) => sum + p.amount, 0);
  const methodShare = (method: PaymentMethod) => (received ? receivedPayments.filter((p) => p.method === method).reduce((s, p) => s + p.amount, 0) / received : 0);
  const sumDue = (orders: Order[]) => orders.reduce((sum, o) => sum + receivable(o), 0);
  const receivableCompleted = sumDue(completed);
  const awaitingPayment = sumDue(state.orders.filter((o) => o.status === "NEEDS_PREPARATION" || o.status === "READY_FOR_HANDOVER"));
  return {
    revenue: completed.reduce((sum, o) => sum + o.total, 0),
    revenueOrders: completed.length,
    revenueUnits: completed.flatMap((o) => o.items).reduce((sum, i) => sum + i.quantity, 0),
    received,
    heldPayments: sumPaid(state.orders.filter((o) => o.status === "NEEDS_PREPARATION" || o.status === "READY_FOR_HANDOVER")),
    refundOrders,
    refundDue: sumPaid(refundOrders),
    receivable: receivableCompleted + awaitingPayment,
    receivableCompleted, // Piutang: unpaid remainder on COMPLETED orders
    awaitingPayment, // unpaid remainder on in-progress orders (NEEDS_PREPARATION / READY_FOR_HANDOVER)
    methodShare,
    monthRevenue: completed.filter((o) => o.completedAt && jakartaNow(new Date(o.completedAt)).date.startsWith(month)).reduce((sum, o) => sum + o.total, 0),
  };
}

export function balances(state: State) {
  return inventoryItems.map((item) => {
    const onHand = state.movements.filter((movement) => movement.itemId === item.id).reduce((sum, movement) => sum + movement.delta, 0);
    const reserved = state.reservations.filter((reservation) => reservation.itemId === item.id && reservation.state === "ACTIVE").reduce((sum, reservation) => sum + reservation.quantity, 0);
    return { ...item, onHand, reserved, available: onHand - reserved };
  });
}

// Product Ready to Sell (§10.2, data model §6.14). Remaining units per source = sum of deltas sharing its sourceId.
export function readySources(state: State, productId: ProductId, now: Date) {
  const today = jakartaNow(now).date;
  return state.readyMovements
    .filter((m) => m.type === "EXTRA_PACKED" && m.productId === productId)
    .map((m) => ({
      sourceId: m.id, packedAt: m.packedAt!, expiresOn: m.expiresOn!,
      remaining: state.readyMovements.filter((r) => r.sourceId === m.id).reduce((sum, r) => sum + r.delta, 0),
      expired: m.expiresOn! < today,
    }))
    .sort((a, b) => Date.parse(a.packedAt) - Date.parse(b.packedAt) || a.sourceId.localeCompare(b.sourceId, undefined, { numeric: true }));
}

export function readyBalances(state: State, now: Date) {
  return products.map((product) => {
    const sources = readySources(state, product.id, now).filter((s) => s.remaining > 0);
    const sum = (expired: boolean) => sources.filter((s) => s.expired === expired).reduce((total, s) => total + s.remaining, 0);
    return { productId: product.id, name: product.name, available: sum(false), expired: sum(true), sources };
  });
}

// ---------- batch stock ----------

// Compare as dates: DB rows give "2026-09-14 03:00:00+00", domain code writes ISO "...T...Z".
export const soldInBatch = (state: State, productId: ProductId) => {
  const start = Date.parse(state.batchStock[productId].startedAt);
  return state.orders
    .filter((o) => o.status !== "CANCELLED" && Date.parse(o.createdAt) >= start)
    .flatMap((o) => o.items)
    .filter((i) => i.productId === productId)
    .reduce((sum, i) => sum + i.quantity, 0);
};
export const batchRemaining = (state: State, productId: ProductId) => state.batchStock[productId].quota - soldInBatch(state, productId);
// True when no product can be ordered (quota 0 or sold out). The storefront then shows the sold-out popup whatever the stored status says.
export const allSoldOut = (state: State) => products.every((p) => batchRemaining(state, p.id) <= 0);

export const findOrder = (state: State, id: string) => state.orders.find((order) => order.id === id) ?? fail(`Pesanan ${id} tidak ditemukan.`);

// ---------- helpers ----------

const withOrder = (state: State, id: string, patch: (order: Order) => Partial<Order>, action: string, now: Date): State => ({
  ...state,
  orders: state.orders.map((order) => (order.id === id ? { ...order, ...patch(order) } : order)),
  audit: [...state.audit, { at: now.toISOString(), action, ref: id }],
});

// ---------- ordering ----------

export type CreateOrderInput = {
  idempotencyKey: string; publicToken: string; name: string; whatsapp: string; fulfillment: Fulfillment;
  address?: string; note?: string; quantities: Partial<Record<ProductId, number>>;
};

export function createOrder(state: State, input: CreateOrderInput, now: Date): State {
  if (state.orders.some((order) => order.idempotencyKey === input.idempotencyKey)) return state; // §18.2 duplicate submit
  if (state.storeStatus === "PAUSED") fail("Pemesanan sedang ditutup sementara.");

  const name = input.name.trim();
  const whatsapp = input.whatsapp.replace(/[\s-]/g, "");
  const address = input.address?.trim();
  const note = input.note?.trim();
  if (!name) fail("Nama wajib diisi.");
  if (!/^(\+62|62|0)8\d{7,13}$/.test(whatsapp)) fail("Nomor WhatsApp tidak valid.");
  if (input.fulfillment === "DELIVERY" && !address) fail("Alamat pengiriman wajib diisi.");
  if (note && [...note].length > 180) fail("Catatan maksimal 180 karakter.");

  const items: OrderItem[] = Object.entries(input.quantities)
    .filter(([, quantity]) => quantity)
    .map(([id, quantity]) => {
      if (!Number.isInteger(quantity) || quantity! < 1) fail("Jumlah produk harus bilangan bulat positif.");
      const product = productById(id as ProductId);
      return { productId: product.id, name: product.name, unitPrice: product.price, quantity: quantity!, recipe: product.recipe };
    });
  if (items.length === 0) fail("Pilih minimal satu produk.");
  for (const item of items) {
    const left = batchRemaining(state, item.productId);
    if (left <= 0) fail(`${item.name} habis.`);
    if (item.quantity > left) fail(`Stok ${item.name} tinggal ${left}.`);
  }

  // §9.1 step 8: allocate oldest unexpired ready units first; only the remainder is reserved from raw materials.
  const seq = state.seq + 1;
  const id = `LN-${String(seq).padStart(4, "0")}`;
  
  let readyMovements = state.readyMovements;
  const covered = items.map((item) => {
    let need = item.quantity;
    for (const source of readySources({ ...state, readyMovements }, item.productId, now)) {
      if (need === 0) break;
      const take = source.expired ? 0 : Math.min(source.remaining, need);
      if (take === 0) continue;
      readyMovements = [...readyMovements, { id: `RM-${readyMovements.length + 1}`, productId: item.productId, delta: -take, type: "ALLOCATED_TO_ORDER", at: now.toISOString(), orderId: id, sourceId: source.sourceId }];
      need -= take;
    }
    return { ...item, readyQuantity: item.quantity - need };
  });
  const fullyCovered = covered.every((item) => item.readyQuantity === item.quantity);
  // Fully covered from ready stock: ready today, so the buyer sees it and dispatch's date guard doesn't block.
  const readyDate = fullyCovered ? jakartaNow(now).date : promisedReadyDate(now, state.calendar);
  const order: Order = {
    id, idempotencyKey: input.idempotencyKey, publicToken: input.publicToken, createdAt: now.toISOString(),
    customer: { name, whatsapp }, fulfillment: input.fulfillment,
    address: input.fulfillment === "DELIVERY" ? address : undefined, note: note || undefined,
    items: covered, total: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    promisedReadyDate: readyDate, currentReadyDate: readyDate, status: fullyCovered ? "READY_FOR_HANDOVER" : "NEEDS_PREPARATION", payments: [],
    ...(fullyCovered ? { readyAt: now.toISOString() } : {}),
  };
  const reservations = covered.filter((item) => item.readyQuantity < item.quantity).flatMap((item) =>
    Object.entries(item.recipe).map(([itemId, perUnit]) => ({ orderId: id, itemId: itemId as ItemId, quantity: perUnit! * (item.quantity - item.readyQuantity), state: "ACTIVE" as const })),
  );

  const next: State = { ...state, seq, orders: [...state.orders, order], reservations: [...state.reservations, ...reservations], readyMovements, audit: [...state.audit, { at: now.toISOString(), action: "ORDER_CREATED", ref: id }] };
  // Everything sold out: pause in the same transaction so the last unit can't be oversold.
  return pauseIfSoldOut(next, now);
}

// Public, one-shot: the secret token proves the caller placed the order; a second answer never overwrites the first.
export function setReferral(state: State, id: string, token: string, source: string, name: string): State {
  const order = state.orders.find((o) => o.id === id);
  if (!order || order.publicToken !== token) fail("Pesanan tidak ditemukan.");
  if (!(referralSources as readonly string[]).includes(source)) fail("Pilihan tidak valid.");
  if (order!.referral) fail("Sudah diisi.");
  const trimmed = String(name ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim().slice(0, 60);
  return { ...state, orders: state.orders.map((o) => (o.id === id ? { ...o, referral: { source: source as ReferralSource, ...(trimmed ? { name: trimmed } : {}) } } : o)) };
}

export function cancelOrder(state: State, id: string, now: Date): State {
  const order = findOrder(state, id);
  if (order.status === "COMPLETED" || order.status === "CANCELLED") fail("Pesanan ini tidak bisa dibatalkan.");
  const next = withOrder(state, id, () => ({ status: "CANCELLED", cancelledAt: now.toISOString() }), "ORDER_CANCELLED", now);
  // Append-only reversal per allocation; a source that has since expired stays unavailable via readySources.
  const reversals: ReadyMovement[] = state.readyMovements
    .filter((m) => m.type === "ALLOCATED_TO_ORDER" && m.orderId === id)
    .map((m, index) => ({ id: `RM-${state.readyMovements.length + index + 1}`, productId: m.productId, delta: -m.delta, type: "REVERSAL", at: now.toISOString(), orderId: id, sourceId: m.sourceId }));
  return { ...next, readyMovements: [...state.readyMovements, ...reversals], reservations: state.reservations.map((r) => (r.orderId === id && r.state === "ACTIVE" ? { ...r, state: "RELEASED" } : r)) };
}

export function rescheduleOrder(state: State, id: string, date: string, now: Date): State {
  const order = findOrder(state, id);
  if (order.status !== "NEEDS_PREPARATION" && order.status !== "READY_FOR_HANDOVER") fail("Hanya pesanan aktif yang bisa dijadwalkan ulang.");
  if (!isOperational(date, state.calendar)) fail(`${formatDate(date)} bukan hari operasional.`);
  return withOrder(state, id, () => ({ currentReadyDate: date }), `ORDER_RESCHEDULED:${order.currentReadyDate}->${date}`, now);
}

// ---------- packing & handover ----------

export const pendingBatchDates = (state: State) =>
  [...new Set(state.orders.filter((order) => order.status === "NEEDS_PREPARATION").map((order) => order.currentReadyDate))].sort();

export function completeBatch(state: State, readyDate: string, now: Date): State {
  const orderIds = new Set(state.orders.filter((order) => order.status === "NEEDS_PREPARATION" && order.currentReadyDate === readyDate).map((order) => order.id));
  if (orderIds.size === 0) fail("Batch ini sudah selesai atau tidak memiliki pesanan.");
  const at = now.toISOString();
  const consumed = state.reservations.filter((r) => orderIds.has(r.orderId) && r.state === "ACTIVE");
  const totals = new Map<ItemId, number>();
  for (const r of consumed) totals.set(r.itemId, (totals.get(r.itemId) ?? 0) + r.quantity);
  const movements: Movement[] = [...totals].map(([itemId, quantity], index) => ({ id: `M-${state.movements.length + index + 1}`, itemId, delta: -quantity, reason: "PACKING_CONSUMPTION", at, ref: readyDate }));

  return {
    ...state,
    orders: state.orders.map((order) => (orderIds.has(order.id) ? { ...order, status: "READY_FOR_HANDOVER", readyAt: at } : order)),
    reservations: state.reservations.map((r) => (orderIds.has(r.orderId) && r.state === "ACTIVE" ? { ...r, state: "CONSUMED" } : r)),
    movements: [...state.movements, ...movements],
    audit: [...state.audit, { at, action: "BATCH_COMPLETED", ref: readyDate }],
  };
}

// Per-order slice of completeBatch: consumes only this order's ACTIVE reservations.
export function markOrderReady(state: State, id: string, now: Date): State {
  const order = findOrder(state, id);
  if (order.status !== "NEEDS_PREPARATION") fail("Pesanan tidak dalam status Perlu Disiapkan.");
  const at = now.toISOString();
  const totals = new Map<ItemId, number>();
  for (const r of state.reservations) if (r.orderId === id && r.state === "ACTIVE") totals.set(r.itemId, (totals.get(r.itemId) ?? 0) + r.quantity);
  const movements: Movement[] = [...totals].map(([itemId, quantity], index) => ({ id: `M-${state.movements.length + index + 1}`, itemId, delta: -quantity, reason: "PACKING_CONSUMPTION", at, ref: id }));
  return {
    ...state,
    orders: state.orders.map((o) => (o.id === id ? { ...o, status: "READY_FOR_HANDOVER", readyAt: at } : o)),
    reservations: state.reservations.map((r) => (r.orderId === id && r.state === "ACTIVE" ? { ...r, state: "CONSUMED" } : r)),
    movements: [...state.movements, ...movements],
    audit: [...state.audit, { at, action: "ORDER_MARKED_READY", ref: id }],
  };
}

// Unpaid delivery dispatch is allowed only with explicit allowUnpaid (the UI confirm); the server enforces it.
// Dispatch before currentReadyDate is allowed only with explicit allowEarly (the UI confirm); allowUnpaid never bypasses the date.
export type DispatchOptions = { allowUnpaid?: boolean; allowEarly?: boolean };

export function dispatchOrder(state: State, id: string, now: Date, opts: DispatchOptions = {}): State {
  const order = findOrder(state, id);
  if (order.fulfillment !== "DELIVERY") fail("Hanya pesanan kirim yang perlu ditandai dikirim.");
  if (order.status !== "READY_FOR_HANDOVER") fail("Pesanan belum selesai dipacking.");
  if (order.dispatchedAt) fail("Pesanan sudah dikirim.");
  const unpaid = !isPaid(order);
  if (unpaid && !opts.allowUnpaid) fail("Pengiriman perlu lunas terlebih dahulu.");
  const early = jakartaNow(now).date < order.currentReadyDate;
  if (early && !opts.allowEarly) fail(`Pengiriman dijadwalkan ${formatDate(order.currentReadyDate)}.`);
  return withOrder(state, id, () => ({ dispatchedAt: now.toISOString() }), `ORDER_DISPATCHED${unpaid ? ":UNPAID" : ""}${early ? ":EARLY" : ""}`, now);
}

export function dispatchOrders(state: State, ids: Set<string>, now: Date, opts: DispatchOptions = {}): State {
  const orders = state.orders.filter((order) => ids.has(order.id));
  if (orders.length === 0) fail("Tidak ada pesanan dipilih.");
  for (const order of orders) {
    if (order.fulfillment !== "DELIVERY") fail(`${order.id}: hanya pesanan kirim yang perlu ditandai dikirim.`);
    if (order.status !== "READY_FOR_HANDOVER") fail(`${order.id}: belum selesai dipacking.`);
    if (order.dispatchedAt) fail(`${order.id}: sudah dikirim.`);
    if (!isPaid(order) && !opts.allowUnpaid) fail(`${order.id}: pengiriman perlu lunas terlebih dahulu.`);
    if (jakartaNow(now).date < order.currentReadyDate && !opts.allowEarly) fail(`${order.id}: pengiriman dijadwalkan ${formatDate(order.currentReadyDate)}.`);
  }
  const at = now.toISOString();
  const unpaid = orders.filter((order) => !isPaid(order)).map((order) => order.id);
  const early = orders.filter((order) => jakartaNow(now).date < order.currentReadyDate).map((order) => order.id);
  return {
    ...state,
    orders: state.orders.map((order) => (ids.has(order.id) ? { ...order, dispatchedAt: at } : order)),
    audit: [...state.audit, { at, action: `ORDERS_DISPATCHED${unpaid.length ? `:UNPAID=${unpaid.join(",")}` : ""}${early.length ? `:EARLY=${early.join(",")}` : ""}`, ref: [...ids].join(",") }],
  };
}

export function completeOrder(state: State, id: string, now: Date): State {
  const order = findOrder(state, id);
  if (order.status !== "READY_FOR_HANDOVER") fail("Pesanan belum siap diserahkan.");
  if (order.fulfillment === "DELIVERY" && !order.dispatchedAt) fail("Tandai pesanan dikirim terlebih dahulu.");
  // Unpaid completion is allowed; the remainder stays as receivable (Piutang).
  return withOrder(state, id, () => ({ status: "COMPLETED", completedAt: now.toISOString() }), isPaid(order) ? "ORDER_COMPLETED" : "ORDER_COMPLETED:UNPAID", now);
}

// ---------- payments ----------

export function recordPayment(state: State, id: string, method: PaymentMethod, now: Date): State {
  const order = findOrder(state, id);
  const amount = receivable(order);
  if (order.status === "CANCELLED") fail("Pesanan dibatalkan.");
  if (amount === 0) fail("Pesanan sudah lunas.");
  const payment: Payment = { id: `${id}-P${order.payments.length + 1}`, amount, method, at: now.toISOString() };
  return withOrder(state, id, (o) => ({ payments: [...o.payments, payment] }), `PAYMENT_RECORDED:${method}`, now);
}

export function reversePayment(state: State, id: string, paymentId: string, now: Date): State {
  const order = findOrder(state, id);
  if (!order.payments.some((p) => p.id === paymentId && !p.reversedAt)) fail("Pembayaran tidak ditemukan.");
  if (order.dispatchedAt) fail("Pesanan sudah dikirim; koreksi pembayaran perlu dicatat manual.");
  return withOrder(state, id, (o) => ({ payments: o.payments.map((p) => (p.id === paymentId ? { ...p, reversedAt: now.toISOString() } : p)) }), "PAYMENT_REVERSED", now);
}

// ---------- inventory ----------

const addMovement = (state: State, itemId: ItemId, delta: number, reason: Movement["reason"], now: Date): State => ({
  ...state,
  movements: [...state.movements, { id: `M-${state.movements.length + 1}`, itemId, delta, reason, at: now.toISOString() }],
  audit: [...state.audit, { at: now.toISOString(), action: reason, ref: itemId }],
});

export function receiveStock(state: State, itemId: ItemId, quantity: number, now: Date): State {
  if (!Number.isInteger(quantity) || quantity <= 0) fail("Jumlah penerimaan harus lebih dari 0.");
  return addMovement(state, itemId, quantity, "RECEIPT", now);
}

// §10.6: record the physical count as an adjustment; never overwrite the balance.
export function stockOpname(state: State, itemId: ItemId, counted: number, now: Date): State {
  if (!Number.isInteger(counted) || counted < 0) fail("Hasil hitung tidak valid.");
  const onHand = balances(state).find((item) => item.id === itemId)!.onHand;
  if (counted === onHand) return state;
  return addMovement(state, itemId, counted - onHand, "STOCK_OPNAME", now);
}

// §6.14: an accidental extra consumes its recipe components and adds one finished unit, atomically.
export function recordExtraPacked(state: State, productId: ProductId, quantity: number, now: Date, note?: string): State {
  if (!Number.isInteger(quantity) || quantity < 1) fail("Jumlah produk ekstra harus bilangan bulat positif.");
  const product = productById(productId);
  const have = new Map(balances(state).map((b) => [b.id, b.onHand]));
  for (const [itemId, perUnit] of Object.entries(product.recipe as Recipe)) {
    if ((have.get(itemId as ItemId) ?? 0) < perUnit! * quantity) fail(`Stok ${inventoryItems.find((i) => i.id === itemId)!.name} tidak cukup. Lakukan penerimaan atau stok opname dulu.`);
  }
  const at = now.toISOString();
  const readyId = `RM-${state.readyMovements.length + 1}`;
  const consumption: Movement[] = Object.entries(product.recipe as Recipe).map(([itemId, perUnit], index) => ({ id: `M-${state.movements.length + index + 1}`, itemId: itemId as ItemId, delta: -perUnit! * quantity, reason: "PACKING_CONSUMPTION", at, ref: readyId }));
  const ready: ReadyMovement = { id: readyId, productId, delta: quantity, type: "EXTRA_PACKED", at, packedAt: at, expiresOn: addMonth(jakartaNow(now).date), sourceId: readyId, note: note?.trim() || undefined };
  return { ...state, movements: [...state.movements, ...consumption], readyMovements: [...state.readyMovements, ready], audit: [...state.audit, { at, action: "EXTRA_PACKED", ref: readyId }] };
}

// Write off units of one source (expired or consumed); never more than it still holds.
export function adjustReady(state: State, sourceId: string, quantity: number, note: string | undefined, now: Date): State {
  const source = state.readyMovements.find((m) => m.id === sourceId && m.type === "EXTRA_PACKED") ?? fail("Sumber produk siap jual tidak ditemukan.");
  const remaining = readySources(state, source.productId, now).find((s) => s.sourceId === sourceId)!.remaining;
  if (!Number.isInteger(quantity) || quantity < 1) fail("Jumlah penyesuaian harus bilangan bulat positif.");
  if (quantity > remaining) fail(`Sisa unit hanya ${remaining}.`);
  const at = now.toISOString();
  const row: ReadyMovement = { id: `RM-${state.readyMovements.length + 1}`, productId: source.productId, delta: -quantity, type: "ADJUSTMENT", at, sourceId, note: note?.trim() || undefined };
  return { ...state, readyMovements: [...state.readyMovements, row], audit: [...state.audit, { at, action: "READY_ADJUSTED", ref: sourceId }] };
}

// ---------- availability & store status ----------

export const ordersOnDate = (state: State, date: string) =>
  state.orders.filter((order) => (order.status === "NEEDS_PREPARATION" || order.status === "READY_FOR_HANDOVER") && order.currentReadyDate === date);

export function setDateStatus(state: State, date: string, status: DateStatus | null, now: Date): State {
  if (status && ordersOnDate(state, date).length > 0) fail(`Masih ada ${ordersOnDate(state, date).length} pesanan pada ${formatDate(date)}. Pindahkan dulu sebelum menutup tanggal.`);
  const calendar = { ...state.calendar };
  if (status) calendar[date] = status; else delete calendar[date];
  return { ...state, calendar, audit: [...state.audit, { at: now.toISOString(), action: `DATE_${status ?? "AVAILABLE"}`, ref: date }] };
}

export function setStoreStatus(state: State, status: State["storeStatus"], now: Date): State {
  return { ...state, storeStatus: status, audit: [...state.audit, { at: now.toISOString(), action: `STORE_${status}` }] };
}

// Shared by createOrder and the founder's batch edits, so the stored status never says OPEN while every product is at 0.
function pauseIfSoldOut(state: State, now: Date): State {
  if (state.storeStatus === "PAUSED" || !allSoldOut(state)) return state;
  return { ...state, storeStatus: "PAUSED", audit: [...state.audit, { at: now.toISOString(), action: "AUTO_PAUSED_SOLD_OUT" }] };
}

function writeBatch(state: State, productId: ProductId, quota: number, startedAt: string, action: string, now: Date): State {
  return pauseIfSoldOut({ ...state, batchStock: { ...state.batchStock, [productId]: { quota, startedAt } }, audit: [...state.audit, { at: now.toISOString(), action, ref: productId }] }, now);
}
const checkProduct = (productId: ProductId, quota: number) => {
  if (!products.some((p) => p.id === productId)) fail("Produk tidak ditemukan.");
  if (!Number.isInteger(quota) || quota < 0) fail("Total harus bilangan bulat 0 atau lebih.");
};

export function setBatchQuota(state: State, productId: ProductId, quota: number, now: Date): State {
  checkProduct(productId, quota);
  const sold = soldInBatch(state, productId);
  if (quota < sold) fail(`Total tidak boleh di bawah yang sudah terjual (${sold}).`);
  return writeBatch(state, productId, quota, state.batchStock[productId].startedAt, "BATCH_QUOTA_SET", now);
}

export function startNewBatch(state: State, productId: ProductId, quota: number, now: Date): State {
  checkProduct(productId, quota);
  return writeBatch(state, productId, quota, now.toISOString(), "BATCH_STARTED", now);
}

// Customer-safe projection for public tracking: never whatsapp, address, note, or payment details.
export type CustomerOrderView = {
  id: string; status: OrderStatus; fulfillment: Fulfillment; createdAt: string; promisedReadyDate: string; currentReadyDate: string;
  items: { name: string; quantity: number }[]; total: number; isPaid: boolean;
  readyAt?: string; dispatchedAt?: string; completedAt?: string; cancelledAt?: string;
};
export const toCustomerView = (order: Order): CustomerOrderView => ({
  id: order.id, status: order.status, fulfillment: order.fulfillment, createdAt: order.createdAt,
  promisedReadyDate: order.promisedReadyDate, currentReadyDate: order.currentReadyDate,
  items: order.items.map((item) => ({ name: item.name, quantity: item.quantity })),
  total: order.total, isPaid: isPaid(order),
  readyAt: order.readyAt, dispatchedAt: order.dispatchedAt, completedAt: order.completedAt, cancelledAt: order.cancelledAt,
});
