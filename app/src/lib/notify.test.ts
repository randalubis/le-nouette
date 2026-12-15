import assert from "node:assert/strict";
import { test } from "node:test";
import { formatNewOrderMessage, notifyNewOrder } from "./notify.ts";
import * as op from "./domain/operations.ts";

test("new order message has first name only and leaks no phone/address/note", () => {
  const now = new Date("2026-09-14T10:00:00+07:00");
  const s = op.createOrder(op.withQuota(op.emptyState(), 1000), { idempotencyKey: "n", publicToken: "tok-n", name: "Sari Wulandari", whatsapp: "081234567890", fulfillment: "DELIVERY", address: "Jl. Rahasia 12", note: "pagar biru", quantities: { milieu: 2 } }, now);
  const msg = formatNewOrderMessage(s.orders[0]);
  assert.match(msg, /^🧀 Pesanan baru /);
  assert.match(msg, /Sari · 2 item · Rp/);
  assert.match(msg, /Antar · siap /);
  for (const secret of ["Wulandari", "081234567890", "Rahasia", "pagar"]) assert.ok(!msg.includes(secret), secret);
});

test("notifyNewOrder retries once on timeout or 5xx, never on 4xx", async (t) => {
  process.env.TELEGRAM_BOT_TOKEN = "tok"; process.env.TELEGRAM_CHAT_ID = "1";
  t.mock.method(console, "error", () => {});
  const order = { id: "LN-1", customer: { name: "Sari", whatsapp: "" }, items: [], total: 0, fulfillment: "PICKUP", promisedReadyDate: "2026-09-14" } as Parameters<typeof notifyNewOrder>[0];
  const run = async (replies: (number | "timeout")[]) => {
    let calls = 0;
    t.mock.method(globalThis, "fetch", async () => {
      const r = replies[calls++];
      if (r === "timeout") throw new DOMException("timed out", "TimeoutError");
      return new Response("{}", { status: r });
    });
    await notifyNewOrder(order);
    return calls;
  };
  assert.equal(await run([200]), 1);
  assert.equal(await run(["timeout", 200]), 2);
  assert.equal(await run([502, 502]), 2);
  assert.equal(await run([400]), 1);
});
