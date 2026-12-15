import * as schema from "./schema";
import type { Db, Tx } from "./client";
import * as op from "@/lib/domain/operations";

// `reservations` has no id in the domain type; we attach the DB row id at runtime as `dbId` so
// diffAndWrite (Task 5) can update the right row without positional matching. operations.ts only
// ever spreads reservation objects (`{ ...r, state: ... }`), so this extra field survives every
// mutation untouched even though it isn't part of the declared `Reservation` type.
export type LoadedReservation = op.Reservation & { dbId: number };

// Sequential on purpose: a transaction has one connection, and node-postgres warns (pg@9 will throw) when one client
// gets a query while another is still running. The tables are small, so ten round trips cost little.
export async function loadState(executor: Db | Tx): Promise<op.State> {
  const orderRows = await executor.select().from(schema.orders).orderBy(schema.orders.createdAt);
  const itemRows = await executor.select().from(schema.orderItems).orderBy(schema.orderItems.id);
  const paymentRows = await executor.select().from(schema.payments).orderBy(schema.payments.at);
  const movementRows = await executor.select().from(schema.movements).orderBy(schema.movements.at);
  const reservationRows = await executor.select().from(schema.reservations).orderBy(schema.reservations.id);
  const calendarRows = await executor.select().from(schema.calendarDates);
  const storeRow = await executor.select().from(schema.storeStatus);
  const auditRows = await executor.select().from(schema.auditEvents).orderBy(schema.auditEvents.at);
  const readyRows = await executor.select().from(schema.readyProductMovements);
  const batchRows = await executor.select().from(schema.batchStock);

  const itemsByOrder = new Map<string, op.OrderItem[]>();
  for (const row of itemRows) {
    const list = itemsByOrder.get(row.orderId) ?? [];
    list.push({ productId: row.productId as op.OrderItem["productId"], name: row.name, unitPrice: row.unitPrice, quantity: row.quantity, recipe: row.recipe as op.OrderItem["recipe"], readyQuantity: row.readyQuantity });
    itemsByOrder.set(row.orderId, list);
  }

  const paymentsByOrder = new Map<string, op.Payment[]>();
  for (const row of paymentRows) {
    const list = paymentsByOrder.get(row.orderId) ?? [];
    list.push({ id: row.id, amount: row.amount, method: row.method as op.Payment["method"], at: row.at, reversedAt: row.reversedAt ?? undefined });
    paymentsByOrder.set(row.orderId, list);
  }

  const orders: op.Order[] = orderRows.map((row) => ({
    id: row.id,
    idempotencyKey: row.idempotencyKey, publicToken: row.publicToken,
    createdAt: row.createdAt,
    referral: row.referralSource ? { source: row.referralSource as op.ReferralSource, name: row.referralName ?? undefined } : undefined,
    customer: { name: row.customerName, whatsapp: row.customerWhatsapp },
    fulfillment: row.fulfillment as op.Order["fulfillment"],
    address: row.address ?? undefined,
    note: row.note ?? undefined,
    items: itemsByOrder.get(row.id) ?? [],
    total: row.total,
    promisedReadyDate: row.promisedReadyDate,
    currentReadyDate: row.currentReadyDate,
    status: row.status as op.Order["status"],
    readyAt: row.readyAt ?? undefined,
    dispatchedAt: row.dispatchedAt ?? undefined,
    completedAt: row.completedAt ?? undefined,
    cancelledAt: row.cancelledAt ?? undefined,
    payments: paymentsByOrder.get(row.id) ?? [],
  }));

  const calendar: op.State["calendar"] = {};
  for (const row of calendarRows) calendar[row.date] = row.status as op.State["calendar"][string];

  const reservations: LoadedReservation[] = reservationRows.map((row) => ({
    orderId: row.orderId,
    itemId: row.itemId as op.Reservation["itemId"],
    quantity: row.quantity,
    state: row.state as op.Reservation["state"],
    dbId: row.id,
  }));

  // A missing row reads as quota 0 since the epoch, so truncating the table is safe.
  const batchStock = op.emptyBatchStock();
  for (const row of batchRows) if (row.productId in batchStock) batchStock[row.productId as keyof op.BatchStock] = { quota: row.quota, startedAt: row.startedAt };

  return {
    version: 1,
    seq: orders.length,
    orders,
    movements: movementRows.map((row) => ({ id: row.id, itemId: row.itemId as op.Movement["itemId"], delta: row.delta, reason: row.reason as op.Movement["reason"], at: row.at, ref: row.ref ?? undefined })),
    reservations,
    // ids are RM-<n> (append order); createdAt can tie within one transaction, so sort by the numeric suffix.
    readyMovements: readyRows
      .map((row): op.ReadyMovement => ({
        id: row.id, productId: row.productId as op.ReadyMovement["productId"], delta: row.quantityDelta, type: row.movementType as op.ReadyMovement["type"],
        at: row.createdAt, packedAt: row.packedAt ?? undefined, expiresOn: row.expiresOn ?? undefined, orderId: row.orderId ?? undefined,
        sourceId: row.sourceMovementId ?? undefined, note: row.note ?? undefined,
      }))
      .sort((a, b) => Number(a.id.slice(3)) - Number(b.id.slice(3))),
    calendar,
    storeStatus: (storeRow[0]?.status as op.State["storeStatus"]) ?? "OPEN",
    audit: auditRows.map((row) => ({ at: row.at, action: row.action, ref: row.ref ?? undefined })),
    batchStock,
  };
}
