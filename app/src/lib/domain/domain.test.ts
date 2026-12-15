// Acceptance checks from tech spec §19. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import * as op from "./operations.ts";
import { percentShares } from "./percent.ts";
import { formatDateTime, promisedReadyDate, recommendReschedule } from "./schedule.ts";
import { formatAvailable, formatShortage } from "./catalog.ts";

// Monday 14 Sep 2026. `wib(day, time)` builds an instant in Asia/Jakarta.
const wib = (date: string, time = "10:00") => new Date(`${date}T${time}:00+07:00`);

test("§19.1 weekday mapping and 18:00 WIB cutoff", () => {
  assert.equal(promisedReadyDate(wib("2026-09-14"), {}), "2026-09-16"); // Mon → Wed
  assert.equal(promisedReadyDate(wib("2026-09-15"), {}), "2026-09-17"); // Tue → Thu
  assert.equal(promisedReadyDate(wib("2026-09-16"), {}), "2026-09-18"); // Wed → Fri
  for (const day of ["2026-09-17", "2026-09-18", "2026-09-19", "2026-09-20"]) assert.equal(promisedReadyDate(wib(day), {}), "2026-09-21"); // Thu–Sun → Mon
  assert.equal(promisedReadyDate(wib("2026-09-14", "17:59"), {}), "2026-09-16");
  assert.equal(promisedReadyDate(wib("2026-09-14", "18:00"), {}), "2026-09-17");
  assert.equal(promisedReadyDate(wib("2026-09-20", "17:59"), {}), "2026-09-21");
  assert.equal(promisedReadyDate(wib("2026-09-20", "18:00"), {}), "2026-09-23");
});

test("§19.1 holidays: in-between ignored, blocked target moves forward", () => {
  assert.equal(promisedReadyDate(wib("2026-09-15"), { "2026-09-16": "HOLIDAY" }), "2026-09-17");
  assert.equal(promisedReadyDate(wib("2026-09-16"), { "2026-09-18": "UNAVAILABLE" }), "2026-09-21");
});

test("§8.5 reschedule recommendation: forward ≤3 days, else nearest earlier, else none", () => {
  assert.equal(recommendReschedule("2026-09-18", { "2026-09-18": "HOLIDAY" }, "2026-09-14"), "2026-09-21");
  const longBreak = { "2026-09-16": "HOLIDAY", "2026-09-17": "HOLIDAY", "2026-09-18": "HOLIDAY", "2026-09-21": "HOLIDAY" } as const;
  assert.equal(recommendReschedule("2026-09-16", longBreak, "2026-09-14"), "2026-09-15");
  assert.equal(recommendReschedule("2026-09-16", longBreak, "2026-09-16"), null);
});

const order = (overrides: Partial<op.CreateOrderInput> = {}): op.CreateOrderInput => ({
  idempotencyKey: "k1", publicToken: "tok-"+"k1", name: "Dina", whatsapp: "0812 3456 7890", fulfillment: "PICKUP", quantities: { milieu: 2, grande: 1 }, ...overrides,
});

test("§19.2 order reserves exact recipe quantities without touching on-hand", () => {
  const state = op.createOrder(op.withQuota(op.emptyState(), 1000), order(), wib("2026-09-14"));
  const reserved = Object.fromEntries(op.balances(state).map((b) => [b.id, b.reserved]));
  assert.deepEqual(reserved, { raw_cheese: 47500, jar: 2, pouch: 1, sticker_square_milieu: 2, sticker_square_grande: 1, sticker_round: 2, jar_seal: 2 });
  assert.ok(op.balances(state).every((b) => b.onHand === 0));
  assert.equal(state.orders[0].total, 170000);
});

test("§19.2 duplicate submit, cancel releases, validation, pause", () => {
  let state = op.createOrder(op.withQuota(op.emptyState(), 1000), order(), wib("2026-09-14"));
  assert.equal(op.createOrder(state, order(), wib("2026-09-14")), state);
  state = op.cancelOrder(state, "LN-0001", wib("2026-09-14"));
  assert.ok(op.balances(state).every((b) => b.reserved === 0));
  assert.doesNotThrow(() => op.createOrder(op.withQuota(op.emptyState(), 1000), order({ note: "é".repeat(180) }), wib("2026-09-14")));
  assert.throws(() => op.createOrder(op.withQuota(op.emptyState(), 1000), order({ note: "é".repeat(181) }), wib("2026-09-14")), op.DomainError);
  assert.throws(() => op.createOrder(op.withQuota(op.emptyState(), 1000), order({ fulfillment: "DELIVERY" }), wib("2026-09-14")), /Alamat/);
  const paused = op.setStoreStatus(op.withQuota(op.emptyState(), 1000), "PAUSED", wib("2026-09-14"));
  assert.throws(() => op.createOrder(paused, order(), wib("2026-09-14")), /ditutup/);
});

test("§19.3 whole-batch packing consumes reservations once", () => {
  let state = op.receiveStock(op.withQuota(op.emptyState(), 1000), "raw_cheese", 100000, wib("2026-09-14"));
  state = op.createOrder(state, order(), wib("2026-09-14"));
  state = op.completeBatch(state, "2026-09-16", wib("2026-09-16"));
  const cheese = op.balances(state)[0];
  assert.deepEqual([cheese.onHand, cheese.reserved], [100000 - 47500, 0]);
  assert.equal(state.orders[0].status, "READY_FOR_HANDOVER");
  assert.throws(() => op.completeBatch(state, "2026-09-16", wib("2026-09-16")), op.DomainError);
});

test("§19.5 delivery needs payment and ready date before dispatch; pickup may complete unpaid", () => {
  let state = op.createOrder(op.withQuota(op.emptyState(), 1000), order({ fulfillment: "DELIVERY", address: "Jl. Sudirman 1" }), wib("2026-09-14"));
  state = op.completeBatch(state, "2026-09-16", wib("2026-09-15"));
  assert.throws(() => op.dispatchOrder(state, "LN-0001", wib("2026-09-16")), /lunas/);
  assert.throws(() => op.dispatchOrder(state, "LN-0001", wib("2026-09-16"), { allowUnpaid: false }), /lunas/);
  state = op.recordPayment(state, "LN-0001", "QRIS", wib("2026-09-15"));
  assert.throws(() => op.dispatchOrder(state, "LN-0001", wib("2026-09-15")), /dijadwalkan/);
  const earlyPaid = op.dispatchOrder(state, "LN-0001", wib("2026-09-15"), { allowEarly: true });
  assert.ok(earlyPaid.orders[0].dispatchedAt);
  assert.equal(earlyPaid.audit.at(-1)!.action, "ORDER_DISPATCHED:EARLY");
  assert.equal(earlyPaid.orders[0].currentReadyDate, state.orders[0].currentReadyDate);
  state = op.completeOrder(op.dispatchOrder(state, "LN-0001", wib("2026-09-16")), "LN-0001", wib("2026-09-16"));
  assert.equal(state.orders[0].status, "COMPLETED");

  let pickup = op.completeBatch(op.createOrder(op.withQuota(op.emptyState(), 1000), order(), wib("2026-09-14")), "2026-09-16", wib("2026-09-16"));
  pickup = op.completeOrder(pickup, "LN-0001", wib("2026-09-16"));
  assert.equal(op.receivable(pickup.orders[0]), 170000);
});

test("bulk dispatch: succeeds atomically for valid selection, rejects and changes nothing on a mixed one", () => {
  let state = op.createOrder(op.withQuota(op.emptyState(), 1000), order({ idempotencyKey: "k1", publicToken: "tok-"+"k1", fulfillment: "DELIVERY", address: "Jl. Sudirman 1" }), wib("2026-09-14"));
  state = op.createOrder(state, order({ idempotencyKey: "k2", publicToken: "tok-"+"k2", fulfillment: "DELIVERY", address: "Jl. Sudirman 2" }), wib("2026-09-14"));
  state = op.createOrder(state, order({ idempotencyKey: "k3", publicToken: "tok-"+"k3" }), wib("2026-09-14")); // pickup, not a valid bulk-dispatch target
  state = op.completeBatch(state, "2026-09-16", wib("2026-09-16"));
  state = op.recordPayment(state, "LN-0001", "QRIS", wib("2026-09-16"));
  state = op.recordPayment(state, "LN-0002", "QRIS", wib("2026-09-16"));

  const before = state;
  assert.throws(() => op.dispatchOrders(before, new Set(["LN-0001", "LN-0002", "LN-0003"]), wib("2026-09-16")), /LN-0003/);
  assert.ok(before.orders.every((o) => !o.dispatchedAt)); // rejected selection left the original state untouched

  state = op.dispatchOrders(before, new Set(["LN-0001", "LN-0002"]), wib("2026-09-16"));
  assert.ok(state.orders.filter((o) => o.id === "LN-0001" || o.id === "LN-0002").every((o) => o.dispatchedAt));
  assert.equal(state.orders.find((o) => o.id === "LN-0003")!.dispatchedAt, undefined);
});

const deliveryOrder = (n: number) => order({ idempotencyKey: `k${n}`, publicToken: `tok-k${n}`, fulfillment: "DELIVERY", address: `Jl. Sudirman ${n}` });
const cheeseOnHand = (s: op.State) => op.balances(s)[0].onHand;

test("markOrderReady consumes only that order once; batch afterwards never double-consumes", () => {
  let state = op.receiveStock(op.withQuota(op.emptyState(), 1000), "raw_cheese", 200000, wib("2026-09-14"));
  state = op.createOrder(state, order({ idempotencyKey: "k1", publicToken: "tok-k1" }), wib("2026-09-14"));
  state = op.createOrder(state, order({ idempotencyKey: "k2", publicToken: "tok-k2" }), wib("2026-09-14"));
  state = op.markOrderReady(state, "LN-0001", wib("2026-09-15"));
  const o1 = state.orders[0];
  assert.deepEqual([o1.status, o1.readyAt], ["READY_FOR_HANDOVER", wib("2026-09-15").toISOString()]);
  assert.equal(state.orders[1].status, "NEEDS_PREPARATION");
  assert.equal(cheeseOnHand(state), 200000 - 47500);
  assert.ok(state.reservations.filter((r) => r.orderId === "LN-0001").every((r) => r.state === "CONSUMED"));
  assert.ok(state.reservations.filter((r) => r.orderId === "LN-0002").every((r) => r.state === "ACTIVE"));
  assert.equal(state.audit.at(-1)!.action, "ORDER_MARKED_READY");
  assert.throws(() => op.markOrderReady(state, "LN-0001", wib("2026-09-15")), /Perlu Disiapkan/);

  state = op.completeBatch(state, "2026-09-16", wib("2026-09-16"));
  assert.equal(cheeseOnHand(state), 200000 - 2 * 47500); // LN-0002 only; LN-0001 not consumed twice
  assert.ok(state.orders.every((o) => o.status === "READY_FOR_HANDOVER"));
  assert.throws(() => op.completeBatch(state, "2026-09-16", wib("2026-09-16")), op.DomainError);
});

test("completeBatch throws when every order was already packed individually", () => {
  let state = op.createOrder(op.withQuota(op.emptyState(), 1000), order(), wib("2026-09-14"));
  state = op.markOrderReady(state, "LN-0001", wib("2026-09-16"));
  assert.throws(() => op.completeBatch(state, "2026-09-16", wib("2026-09-16")), /sudah selesai/);
});

test("markOrderReady rejects READY, COMPLETED, CANCELLED and unknown orders", () => {
  const base = op.createOrder(op.withQuota(op.emptyState(), 1000), order(), wib("2026-09-14"));
  const ready = op.markOrderReady(base, "LN-0001", wib("2026-09-16"));
  assert.throws(() => op.markOrderReady(ready, "LN-0001", wib("2026-09-16")), op.DomainError);
  assert.throws(() => op.markOrderReady(op.completeOrder(ready, "LN-0001", wib("2026-09-16")), "LN-0001", wib("2026-09-16")), op.DomainError);
  assert.throws(() => op.markOrderReady(op.cancelOrder(base, "LN-0001", wib("2026-09-14")), "LN-0001", wib("2026-09-16")), op.DomainError);
  assert.throws(() => op.markOrderReady(base, "LN-9999", wib("2026-09-16")), /tidak ditemukan/);
});

test("unpaid delivery: dispatch needs allowUnpaid, audit marks UNPAID, complete keeps receivable; finance splits revenue/received/receivable", () => {
  let state = op.createOrder(op.withQuota(op.emptyState(), 1000), deliveryOrder(1), wib("2026-09-14"));
  state = op.markOrderReady(state, "LN-0001", wib("2026-09-16"));
  assert.throws(() => op.dispatchOrder(state, "LN-0001", wib("2026-09-16")), /lunas/);
  assert.throws(() => op.dispatchOrder(state, "LN-0001", wib("2026-09-15"), { allowUnpaid: true }), /dijadwalkan/); // allowUnpaid alone never bypasses the date
  const earlyUnpaid = op.dispatchOrder(state, "LN-0001", wib("2026-09-15"), { allowUnpaid: true, allowEarly: true });
  assert.equal(earlyUnpaid.audit.at(-1)!.action, "ORDER_DISPATCHED:UNPAID:EARLY");
  state = op.dispatchOrder(state, "LN-0001", wib("2026-09-16"), { allowUnpaid: true });
  assert.equal(state.audit.at(-1)!.action, "ORDER_DISPATCHED:UNPAID");
  assert.throws(() => op.dispatchOrder(state, "LN-0001", wib("2026-09-16"), { allowUnpaid: true }), /sudah dikirim/);
  state = op.completeOrder(state, "LN-0001", wib("2026-09-16"));
  assert.equal(state.orders[0].status, "COMPLETED");
  assert.equal(state.audit.at(-1)!.action, "ORDER_COMPLETED:UNPAID");
  let f = op.financeSummary(state, wib("2026-09-16"));
  assert.deepEqual([f.revenue, f.received, f.receivable, f.heldPayments], [170000, 0, 170000, 0]);
  state = op.recordPayment(state, "LN-0001", "CASH", wib("2026-09-17")); // settle after completion
  f = op.financeSummary(state, wib("2026-09-17"));
  assert.deepEqual([f.revenue, f.received, f.receivable], [170000, 170000, 0]);
  // paid complete keeps the plain audit action
  let paid = op.markOrderReady(op.createOrder(op.withQuota(op.emptyState(), 1000), order(), wib("2026-09-14")), "LN-0001", wib("2026-09-16"));
  paid = op.completeOrder(op.recordPayment(paid, "LN-0001", "QRIS", wib("2026-09-16")), "LN-0001", wib("2026-09-16"));
  assert.equal(paid.audit.at(-1)!.action, "ORDER_COMPLETED");
});

test("bulk dispatch with mixed paid/unpaid is atomic and gated by allowUnpaid", () => {
  let state = op.createOrder(op.withQuota(op.emptyState(), 1000), deliveryOrder(1), wib("2026-09-14"));
  state = op.createOrder(state, deliveryOrder(2), wib("2026-09-14"));
  state = op.completeBatch(state, "2026-09-16", wib("2026-09-16"));
  state = op.recordPayment(state, "LN-0001", "QRIS", wib("2026-09-16"));
  const ids = new Set(["LN-0001", "LN-0002"]);
  assert.throws(() => op.dispatchOrders(state, ids, wib("2026-09-16")), /LN-0002/);
  assert.ok(state.orders.every((o) => !o.dispatchedAt));
  // allowUnpaid but one invalid order (pickup) still rejects everything
  const withPickup = op.createOrder(state, order({ idempotencyKey: "k3", publicToken: "tok-k3" }), wib("2026-09-16"));
  assert.throws(() => op.dispatchOrders(withPickup, new Set([...ids, "LN-0003"]), wib("2026-09-16"), { allowUnpaid: true }), /LN-0003/);
  const done = op.dispatchOrders(state, ids, wib("2026-09-16"), { allowUnpaid: true });
  assert.ok(done.orders.every((o) => o.dispatchedAt));
  assert.equal(done.audit.at(-1)!.action, "ORDERS_DISPATCHED:UNPAID=LN-0002");
  // all-paid selection keeps the plain audit action
  const allPaid = op.dispatchOrders(op.recordPayment(state, "LN-0002", "QRIS", wib("2026-09-16")), ids, wib("2026-09-16"));
  assert.equal(allPaid.audit.at(-1)!.action, "ORDERS_DISPATCHED");
});

test("§10.6 stock opname posts an adjustment; blocking a date with orders is rejected", () => {
  let state = op.receiveStock(op.withQuota(op.emptyState(), 1000), "jar", 34, wib("2026-09-14"));
  state = op.stockOpname(state, "jar", 31, wib("2026-09-14"));
  assert.deepEqual(state.movements.map((m) => m.delta), [34, -3]);
  state = op.createOrder(state, order(), wib("2026-09-14"));
  assert.throws(() => op.setDateStatus(state, "2026-09-16", "HOLIDAY", wib("2026-09-14")), /Pindahkan/);
  state = op.rescheduleOrder(state, "LN-0001", "2026-09-17", wib("2026-09-14"));
  state = op.setDateStatus(state, "2026-09-16", "HOLIDAY", wib("2026-09-14"));
  assert.deepEqual([state.orders[0].promisedReadyDate, state.orders[0].currentReadyDate], ["2026-09-16", "2026-09-17"]);
});

test("square stickers are tracked per SKU: reserve, consume, low-stock", () => {
  const sq = (s: op.State) => Object.fromEntries(op.balances(s).filter((b) => b.id.startsWith("sticker_square")).map((b) => [b.id, b]));
  let state = op.receiveStock(op.withQuota(op.emptyState(), 1000), "raw_cheese", 100000, wib("2026-09-14"));
  state = op.receiveStock(state, "sticker_square_milieu", 11, wib("2026-09-14"));
  state = op.receiveStock(state, "sticker_square_grande", 11, wib("2026-09-14"));
  state = op.createOrder(state, order({ quantities: { grande: 2 } }), wib("2026-09-14"));
  assert.deepEqual([sq(state).sticker_square_milieu.reserved, sq(state).sticker_square_grande.reserved], [0, 2]);
  const low = (s: op.State) => op.balances(s).filter((b) => b.available < b.threshold).map((b) => b.id);
  assert.ok(low(state).includes("sticker_square_grande") && !low(state).includes("sticker_square_milieu"));
  state = op.completeBatch(state, "2026-09-16", wib("2026-09-16"));
  assert.deepEqual([sq(state).sticker_square_milieu.onHand, sq(state).sticker_square_grande.onHand], [11, 9]);
  state = op.createOrder(state, order({ idempotencyKey: "k2", publicToken: "tok-k2", quantities: { milieu: 1 } }), wib("2026-09-16"));
  assert.deepEqual([sq(state).sticker_square_milieu.reserved, sq(state).sticker_square_grande.reserved], [1, 0]);
});

// ---------- §19.8 Product Ready to Sell ----------

const stocked = () => {
  let state = op.withQuota(op.emptyState(), 1000);
  for (const [id, qty] of [["raw_cheese", 1_000_000], ["jar", 100], ["pouch", 100], ["sticker_square_milieu", 100], ["sticker_square_grande", 100], ["sticker_round", 100], ["jar_seal", 100]] as const) state = op.receiveStock(state, id, qty, wib("2026-09-14"));
  return state;
};
const onHand = (state: op.State) => Object.fromEntries(op.balances(state).map((b) => [b.id, b.onHand]));
const reservedOf = (state: op.State) => Object.fromEntries(op.balances(state).map((b) => [b.id, b.reserved]));

test("§19.8 (47) extra recorded under one SKU consumes recipe atomically; negative on-hand rejected untouched", () => {
  const base = stocked();
  const state = op.recordExtraPacked(base, "milieu", 2, wib("2026-09-14"), "salah isi");
  assert.equal(onHand(state).jar, 98);
  assert.equal(onHand(state).raw_cheese, 1_000_000 - 2 * 12500);
  assert.equal(onHand(state).pouch, 100);
  assert.equal(state.readyMovements.length, 1);
  assert.deepEqual([state.readyMovements[0].productId, state.readyMovements[0].delta, state.readyMovements[0].type], ["milieu", 2, "EXTRA_PACKED"]);
  const poor = op.receiveStock(op.withQuota(op.emptyState(), 1000), "jar", 5, wib("2026-09-14"));
  assert.throws(() => op.recordExtraPacked(poor, "milieu", 1, wib("2026-09-14")), op.DomainError);
  assert.deepEqual(poor.readyMovements, []);
  assert.equal(poor.movements.length, 1);
});

test("§19.8 (48) new order allocates oldest first; reserves only uncovered remainder; fully covered is ready", () => {
  let state = op.recordExtraPacked(stocked(), "milieu", 1, wib("2026-09-14"));
  state = op.recordExtraPacked(state, "milieu", 2, wib("2026-09-15"));
  state = op.createOrder(state, order({ quantities: { milieu: 2, grande: 1 } }), wib("2026-09-16"));
  const [a, b] = state.readyMovements.filter((m) => m.type === "EXTRA_PACKED");
  const allocs = state.readyMovements.filter((m) => m.type === "ALLOCATED_TO_ORDER");
  assert.deepEqual(allocs.map((m) => [m.sourceId, m.delta, m.orderId]), [[a.id, -1, "LN-0001"], [b.id, -1, "LN-0001"]]);
  assert.equal(state.orders[0].items.find((i) => i.productId === "milieu")!.readyQuantity, 2);
  assert.equal(state.orders[0].status, "NEEDS_PREPARATION"); // grande uncovered
  assert.deepEqual(reservedOf(state), { raw_cheese: 22500, jar: 0, pouch: 1, sticker_square_milieu: 0, sticker_square_grande: 1, sticker_round: 0, jar_seal: 0 });

  const full = op.createOrder(state, order({ idempotencyKey: "k2", publicToken: "tok-"+"k2", quantities: { milieu: 1 } }), wib("2026-09-16"));
  assert.equal(full.orders[1].status, "READY_FOR_HANDOVER");
  assert.ok(full.orders[1].readyAt);
  assert.deepEqual(reservedOf(full), reservedOf(state));
});

test("§19.8 (48b) fully covered order is ready today and can be dispatched same day", () => {
  let state = op.recordExtraPacked(stocked(), "milieu", 1, wib("2026-09-14"));
  state = op.createOrder(state, order({ fulfillment: "DELIVERY", address: "Jl. A", quantities: { milieu: 1 } }), wib("2026-09-16"));
  assert.deepEqual([state.orders[0].promisedReadyDate, state.orders[0].currentReadyDate], ["2026-09-16", "2026-09-16"]);
  state = op.recordPayment(state, "LN-0001", "CASH", wib("2026-09-16"));
  assert.ok(op.dispatchOrder(state, "LN-0001", wib("2026-09-16")).orders[0].dispatchedAt);
  assert.throws(() => op.setDateStatus(state, "2026-09-16", "UNAVAILABLE", wib("2026-09-16")), op.DomainError);
});

test("§19.8 (48c) FIFO sorts by instant, not by offset string", () => {
  let state = op.withQuota(op.emptyState(), 1000);
  const src = (id: string, packedAt: string): op.ReadyMovement => ({ id, productId: "milieu", delta: 1, type: "EXTRA_PACKED", at: packedAt, packedAt, expiresOn: "2026-12-01" });
  // 01:00Z is earlier than 09:00+07 (=02:00Z) though it sorts later as a string.
  state = { ...state, readyMovements: [src("RM-1", "2026-09-14T09:00:00+07:00"), src("RM-2", "2026-09-14T01:00:00Z")] };
  assert.deepEqual(op.readySources(state, "milieu", wib("2026-09-14")).map((s) => s.sourceId), ["RM-2", "RM-1"]);
});

test("§19.8 (49) cancelling restores allocation through append-only reversal", () => {
  let state = op.recordExtraPacked(stocked(), "milieu", 2, wib("2026-09-14"));
  state = op.createOrder(state, order({ quantities: { milieu: 2 } }), wib("2026-09-15"));
  const before = state.readyMovements;
  state = op.cancelOrder(state, "LN-0001", wib("2026-09-15"));
  assert.deepEqual(state.readyMovements.slice(0, before.length), before);
  const reversal = state.readyMovements.slice(before.length);
  assert.deepEqual(reversal.map((m) => [m.type, m.delta, m.sourceId]), [["REVERSAL", 2, before[0].id]]);
  assert.equal(op.readyBalances(state, wib("2026-09-15")).find((r) => r.productId === "milieu")!.available, 2);
});

test("§19.8 (50) expiry is +1 calendar month from Jakarta packing date; expired source never allocated", () => {
  // 31 Jan 20:00 UTC is already 1 Feb in Jakarta; 1 Feb + 1 month = 1 Mar
  let state = op.recordExtraPacked(stocked(), "milieu", 1, new Date("2026-01-31T20:00:00Z"));
  assert.equal(state.readyMovements[0].expiresOn, "2026-03-01");
  state = op.recordExtraPacked(state, "grande", 1, wib("2026-01-31", "10:00"));
  assert.equal(state.readyMovements[1].expiresOn, "2026-02-28"); // clamped
  // Milieu source expires 1 Mar: usable that day, not after.
  const ok = op.createOrder(state, order({ quantities: { milieu: 1 } }), wib("2026-03-01"));
  assert.equal(ok.orders[0].items[0].readyQuantity, 1);
  const late = op.createOrder(state, order({ quantities: { milieu: 1 } }), wib("2026-03-02"));
  assert.equal(late.orders[0].items[0].readyQuantity ?? 0, 0);
  assert.equal(late.orders[0].status, "NEEDS_PREPARATION");
  const expired = op.readyBalances(late, wib("2026-03-02")).find((r) => r.productId === "milieu")!;
  assert.deepEqual([expired.available, expired.expired], [0, 1]);
  const written = op.adjustReady(late, state.readyMovements[0].id, 1, "kedaluwarsa", wib("2026-03-02"));
  assert.equal(op.readyBalances(written, wib("2026-03-02")).find((r) => r.productId === "milieu")!.expired, 0);
  assert.throws(() => op.adjustReady(written, state.readyMovements[0].id, 1, "", wib("2026-03-02")), op.DomainError);
});

test("raw cheese is one pooled stock: 5 supplier packs (1,125 g) cover exactly 9 Milieu jars", () => {
  const state = op.createOrder(op.receiveStock(op.withQuota(op.emptyState(), 1000), "raw_cheese", 5 * 22500, wib("2026-09-14")), order({ quantities: { milieu: 9 } }), wib("2026-09-14"));
  const cheese = op.balances(state).find((b) => b.id === "raw_cheese")!;
  assert.equal(cheese.reserved, 9 * 12500);
  assert.equal(cheese.available, 0);
});

test("toCustomerView never leaks whatsapp, address, note, or payments", () => {
  let state = op.createOrder(op.withQuota(op.emptyState(), 1000), order({ fulfillment: "DELIVERY", address: "Jl. Rahasia 9", note: "pagar hitam" }), wib("2026-09-14"));
  state = op.recordPayment(state, state.orders[0].id, "CASH", wib("2026-09-14"));
  const view = op.toCustomerView(state.orders[0]);
  const json = JSON.stringify(view);
  for (const secret of ["081234567890", "Rahasia", "pagar", "payments", "idempotency", "tok-k1", "Dina"]) assert.ok(!json.includes(secret), secret);
  assert.equal(view.isPaid, true);
  assert.equal(view.createdAt, state.orders[0].createdAt);
  assert.deepEqual(view.items.map((i) => i.quantity), [2, 1]);
});

test("setReferral: valid, trimmed, limited, guarded", () => {
  const s = op.createOrder(op.withQuota(op.emptyState(), 1000), { idempotencyKey: "r1", publicToken: "tok-r1", name: "A", whatsapp: "081234567890", fulfillment: "PICKUP", quantities: { milieu: 1 } }, wib("2026-09-14"));
  const id = s.orders[0].id;
  const ok = op.setReferral(s, id, "tok-r1", "TEMAN_KELUARGA", "  Budi  ");
  assert.deepEqual(ok.orders[0].referral, { source: "TEMAN_KELUARGA", name: "Budi" });
  assert.equal(s.orders[0].referral, undefined); // input untouched
  assert.deepEqual(op.setReferral(s, id, "tok-r1", "LAINNYA", "   ").orders[0].referral, { source: "LAINNYA" });
  assert.equal(op.setReferral(s, id, "tok-r1", "INSTAGRAM", "x".repeat(100)).orders[0].referral?.name?.length, 60);
  assert.equal(op.setReferral(s, id, "tok-r1", "INSTAGRAM", "Bu\u0000di\t\n\u0007x").orders[0].referral?.name, "Budix");
  assert.throws(() => op.setReferral(s, id, "wrong", "INSTAGRAM", ""), op.DomainError);
  assert.throws(() => op.setReferral(s, "LN-NOPE", "tok-r1", "INSTAGRAM", ""), op.DomainError);
  assert.throws(() => op.setReferral(s, id, "tok-r1", "TIKTOK", ""), op.DomainError);
  assert.throws(() => op.setReferral(ok, id, "tok-r1", "INSTAGRAM", "z"), op.DomainError);
});

test("§19.7 (46) same idempotency key returns the same order, one order created", () => {
  const once = op.createOrder(op.withQuota(op.emptyState(), 1000), order({ idempotencyKey: "retry" }), wib("2026-09-14"));
  const twice = op.createOrder(once, order({ idempotencyKey: "retry" }), wib("2026-09-14"));
  assert.equal(twice, once);
  assert.equal(twice.orders.length, 1);
  assert.equal(twice.reservations.length, once.reservations.length);
});

test("§19.6 (40) catalog price/recipe edits do not change an existing order's snapshot", async () => {
  const { products } = await import("./catalog.ts");
  const milieu = products[0] as { price: number; recipe: unknown };
  const [price, recipe] = [milieu.price, milieu.recipe];
  try {
    const s = op.createOrder(op.withQuota(op.emptyState(), 1000), order({ quantities: { milieu: 1 } }), wib("2026-09-14"));
    const before = structuredClone(s.orders[0]);
    milieu.price = 99999; milieu.recipe = { raw_cheese: 1 };
    assert.deepEqual(s.orders[0], before);
    assert.equal(s.orders[0].items[0].unitPrice, 50000);
    assert.equal(s.orders[0].total, 50000);
  } finally { milieu.price = price; milieu.recipe = recipe; }
});

test("financeSummary: income counts COMPLETED orders only; held, refund-due and receivable are separate", () => {
  const ready = () => op.completeBatch(op.createOrder(stocked(), order(), wib("2026-09-14")), "2026-09-16", wib("2026-09-16"));
  const now = wib("2026-09-16");

  // paid then cancelled: not revenue/received, refund due
  let s = op.recordPayment(op.createOrder(stocked(), order(), wib("2026-09-14")), "LN-0001", "TRANSFER", wib("2026-09-14"));
  s = op.cancelOrder(s, "LN-0001", wib("2026-09-15"));
  let f = op.financeSummary(s, now);
  assert.deepEqual([f.revenue, f.received, f.heldPayments, f.refundDue, f.receivable], [0, 0, 0, 170000, 0]);
  assert.deepEqual(f.refundOrders.map((o) => o.id), ["LN-0001"]);

  // paid active: held only; completing moves it to revenue/received
  s = op.recordPayment(ready(), "LN-0001", "QRIS", wib("2026-09-16"));
  f = op.financeSummary(s, now);
  assert.deepEqual([f.revenue, f.received, f.heldPayments, f.refundDue], [0, 0, 170000, 0]);
  s = op.completeOrder(s, "LN-0001", wib("2026-09-16"));
  f = op.financeSummary(s, now);
  assert.deepEqual([f.revenue, f.revenueOrders, f.revenueUnits, f.received, f.heldPayments, f.monthRevenue], [170000, 1, 3, 170000, 0, 170000]);
  assert.equal(f.methodShare("QRIS"), 1);

  // reversed payment excluded
  s = op.recordPayment(ready(), "LN-0001", "CASH", wib("2026-09-16"));
  s = op.reversePayment(s, "LN-0001", "LN-0001-P1", wib("2026-09-16"));
  assert.equal(op.financeSummary(s, now).heldPayments, 0);

  // completed unpaid: revenue + receivable, not received
  f = op.financeSummary(op.completeOrder(ready(), "LN-0001", wib("2026-09-16")), now);
  assert.deepEqual([f.revenue, f.received, f.receivable], [170000, 0, 170000]);

  // month basis is completion date, not creation date
  const done = op.completeOrder(ready(), "LN-0001", wib("2026-09-30", "20:00"));
  assert.equal(op.financeSummary(done, wib("2026-09-30", "21:00")).monthRevenue, 170000);
  assert.equal(op.financeSummary(done, wib("2026-10-01", "09:00")).monthRevenue, 0);
});

test("financeSummary: Piutang (completed) vs awaitingPayment (in progress), receivable = sum", () => {
  const now = wib("2026-09-16");
  const placed = op.createOrder(stocked(), order(), wib("2026-09-14"));
  const check = (s: op.State, completed: number, awaiting: number) => {
    const f = op.financeSummary(s, now);
    assert.deepEqual([f.receivableCompleted, f.awaitingPayment, f.receivable], [completed, awaiting, completed + awaiting]);
  };
  check(placed, 0, 170000);
  const packed = op.completeBatch(placed, "2026-09-16", wib("2026-09-16"));
  check(packed, 0, 170000);
  check(op.completeOrder(packed, "LN-0001", now), 170000, 0);
  // partial payment: remainder only
  const part = op.recordPayment(packed, "LN-0001", "CASH", now);
  check(part, 0, 0);
  // refund / cancel: excluded
  check(op.cancelOrder(placed, "LN-0001", now), 0, 0);
});

test("methodShare: 0 when nothing received; mixed methods split by amount", () => {
  const now = wib("2026-09-16");
  const empty = op.financeSummary(op.withQuota(op.emptyState(), 1000), now);
  assert.equal(empty.methodShare("QRIS"), 0);
  let s = op.completeBatch(op.createOrder(stocked(), order(), wib("2026-09-14")), "2026-09-16", now);
  s = op.completeOrder(op.recordPayment(s, "LN-0001", "TRANSFER", now), "LN-0001", now);
  const f = op.financeSummary(s, now);
  assert.equal(f.methodShare("TRANSFER"), 1);
  assert.equal(f.methodShare("CASH"), 0);
});

test("percentShares sums to 100 (largest remainder)", () => {
  assert.deepEqual(percentShares([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(percentShares([0, 0, 0]), [0, 0, 0]);
  assert.deepEqual(percentShares([50, 50, 0]), [50, 50, 0]);
  for (const parts of [[1, 2, 3], [7, 13, 29], [1, 1000, 1]]) assert.equal(percentShares(parts).reduce((a, b) => a + b, 0), 100);
});

test("formatAvailable never prints a negative quantity and formatShortage labels the gap", () => {
  assert.equal(formatAvailable("raw_cheese", -2500), "0 pak (0 g)");
  assert.equal(formatShortage("raw_cheese", -2500), "Kurang 0,1 pak (25 g)");
  assert.equal(formatAvailable("jar", -3), "0 pcs");
  assert.equal(formatShortage("jar", -3), "Kurang 3 pcs");
  assert.equal(formatAvailable("jar", 5), "5 pcs");
  assert.equal(formatShortage("jar", 5), null);
});

test("formatDateTime renders Jakarta 24h time and omits the current year", () => {
  const now = new Date("2026-10-09T05:00:00Z");
  assert.equal(formatDateTime("2026-10-09T04:20:00Z", now), "9 Okt, 11.20");
  assert.equal(formatDateTime(new Date("2026-10-09T17:30:00Z"), now), "10 Okt, 00.30");
  assert.equal(formatDateTime("2025-12-31T16:59:00Z", now), "31 Des 2025, 23.59");
});

test("legacy pickup values normalize to PICKUP", () => {
  assert.equal(op.normalizeFulfillment("PICKUP_MANDIRI"), "PICKUP");
  assert.equal(op.normalizeFulfillment("PICKUP_BI"), "PICKUP");
  assert.equal(op.normalizeFulfillment("DELIVERY"), "DELIVERY");
});

test("bulk dispatch before ready date needs allowEarly; audit composes UNPAID and EARLY", () => {
  let state = op.createOrder(op.withQuota(op.emptyState(), 1000), deliveryOrder(1), wib("2026-09-14"));
  state = op.createOrder(state, deliveryOrder(2), wib("2026-09-14"));
  state = op.completeBatch(state, "2026-09-16", wib("2026-09-15"));
  state = op.recordPayment(state, "LN-0001", "QRIS", wib("2026-09-15"));
  const ids = new Set(["LN-0001", "LN-0002"]);
  assert.throws(() => op.dispatchOrders(state, ids, wib("2026-09-15"), { allowUnpaid: true }), /dijadwalkan/);
  assert.ok(state.orders.every((o) => !o.dispatchedAt));
  const done = op.dispatchOrders(state, ids, wib("2026-09-15"), { allowUnpaid: true, allowEarly: true });
  assert.ok(done.orders.every((o) => o.dispatchedAt));
  assert.equal(done.audit.at(-1)!.action, "ORDERS_DISPATCHED:UNPAID=LN-0002:EARLY=LN-0001,LN-0002");
});

// ---------- batch stock ----------

const withStock = (quota: number) => op.withQuota(op.emptyState(), quota);

test("batch stock: remaining is quota minus non-cancelled units since startedAt", () => {
  let state = op.createOrder(withStock(5), order({ quantities: { milieu: 2 } }), wib("2026-09-14"));
  assert.equal(op.batchRemaining(state, "milieu"), 3);
  state = op.cancelOrder(state, "LN-0001", wib("2026-09-14"));
  assert.equal(op.batchRemaining(state, "milieu"), 5);
});

test("batch stock: exact remaining accepted, one over rejected", () => {
  const state = op.createOrder(withStock(3), order({ quantities: { milieu: 3 } }), wib("2026-09-14"));
  assert.equal(op.batchRemaining(state, "milieu"), 0);
  assert.throws(() => op.createOrder(state, order({ idempotencyKey: "k2", quantities: { milieu: 1 } }), wib("2026-09-14")), /habis/);
  assert.throws(() => op.createOrder(withStock(3), order({ quantities: { milieu: 4 } }), wib("2026-09-14")), /tinggal 3/);
});

test("batch stock: auto-pauses only when every product is at 0", () => {
  let state = op.createOrder(withStock(2), order({ quantities: { milieu: 2 } }), wib("2026-09-14"));
  assert.equal(state.storeStatus, "OPEN");
  state = op.createOrder(state, order({ idempotencyKey: "k2", quantities: { grande: 2 } }), wib("2026-09-14"));
  assert.equal(state.storeStatus, "PAUSED");
  assert.ok(state.audit.some((a) => a.action === "AUTO_PAUSED_SOLD_OUT"));
});

test("batch stock: duplicate submit after sell-out returns the same state", () => {
  const state = op.createOrder(withStock(1), order({ idempotencyKey: "k1", quantities: { milieu: 1 } }), wib("2026-09-14"));
  assert.equal(op.batchRemaining(state, "milieu"), 0);
  const again = op.createOrder(state, order({ idempotencyKey: "k1", quantities: { milieu: 1 } }), wib("2026-09-14"));
  assert.equal(again.orders.length, 1);
});

test("batch stock: startNewBatch ignores earlier orders", () => {
  let state = op.createOrder(withStock(10), order({ quantities: { milieu: 2 } }), wib("2026-09-14"));
  state = op.startNewBatch(state, "milieu", 5, wib("2026-09-15"));
  assert.equal(op.batchRemaining(state, "milieu"), 5);
  assert.equal(op.soldInBatch(state, "milieu"), 0);
  state = op.cancelOrder(state, "LN-0001", wib("2026-09-15"));
  assert.equal(op.batchRemaining(state, "milieu"), 5);
});

test("batch stock: DB-format createdAt compares as a date", () => {
  let state = op.createOrder(withStock(5), order({ quantities: { milieu: 2 } }), wib("2026-09-14"));
  state = { ...state, orders: state.orders.map((o) => ({ ...o, createdAt: "2026-09-14 03:00:00+00" })) };
  const at = (startedAt: string) => ({ ...state, batchStock: { ...state.batchStock, milieu: { quota: 5, startedAt } } });
  assert.equal(op.soldInBatch(at("2026-09-14T02:00:00.000Z"), "milieu"), 2);
  assert.equal(op.soldInBatch(at("2026-09-14T04:00:00.000Z"), "milieu"), 0);
});

test("batch stock: quota edits are validated", () => {
  const state = op.createOrder(withStock(5), order({ quantities: { milieu: 3 } }), wib("2026-09-14"));
  for (const bad of [1.5, -1]) assert.throws(() => op.setBatchQuota(state, "milieu", bad, wib("2026-09-14")), op.DomainError);
  assert.throws(() => op.setBatchQuota(state, "x" as never, 5, wib("2026-09-14")), op.DomainError);
  assert.throws(() => op.setBatchQuota(state, "milieu", 2, wib("2026-09-14")), /terjual/);
  const ok = op.setBatchQuota(state, "milieu", 8, wib("2026-09-14"));
  assert.equal(op.batchRemaining(ok, "milieu"), 5);
  assert.equal(ok.batchStock.milieu.startedAt, state.batchStock.milieu.startedAt);
});

test("batch stock: founder edits that leave every product at 0 pause the store", () => {
  const now = wib("2026-09-14");
  let state = op.createOrder(op.withQuota(op.emptyState(), 2), order({ quantities: { milieu: 2 } }), now);
  state = op.setBatchQuota(state, "grande", 0, now);
  assert.equal(state.storeStatus, "PAUSED");
  assert.ok(state.audit.some((a) => a.action === "AUTO_PAUSED_SOLD_OUT"));
  const open = op.startNewBatch(op.withQuota(op.emptyState(), 2), "milieu", 0, now);
  assert.equal(open.storeStatus, "OPEN"); // grande still has 2
});

test("allSoldOut: true only when no product has batch stock left", () => {
  assert.equal(op.allSoldOut(op.emptyState()), true); // every quota 0
  assert.equal(op.allSoldOut(op.withQuota(op.emptyState(), 5)), false);
  const one = op.withQuota(op.emptyState(), 0);
  assert.equal(op.allSoldOut({ ...one, batchStock: { ...one.batchStock, milieu: { ...one.batchStock.milieu, quota: 1 } } }), false);
});
