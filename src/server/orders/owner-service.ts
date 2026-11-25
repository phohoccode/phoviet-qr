import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { CompleteOrderInput, OrderDetail, OrderTransitionInput, OwnerOrdersQuery, OwnerOrdersView, OwnerOrdersSyncInput, OwnerOrdersSyncView, RequestCommand, ServeOrderItemsInput } from "@contracts";
import type { OwnerContext } from "@/server/auth/verify-owner";
import { ApiFault, validate } from "@/server/security/api";
import { claimNextInput, completeOrderInput, ownerOrdersCursor, ownerOrdersQuery, ownerOrdersSyncInput, readyOrderInput, serveOrderItemsInput } from "@/lib/validations/owner-orders";
import { getServerEnv } from "@/lib/env/server";
import { orderResponse, orderId } from "@/lib/validations/orders";
import { OrderFault } from "./database";
import { executeOwnerOrder, executeOwnerOrdersSync } from "./owner-database";
import { completeTakeawayPickup } from "@/server/pickup/service";
import { legacyOwnerCashRpc } from "./legacy-owner-cash";
import { ownerOrderDetailResponse, ownerOrderSummaryResponse } from '@/lib/validations/order-cancellation';

const context = (owner: OwnerContext) => ({ storeId: owner.storeId, ownerId: owner.authUserId });
function snapshot(value: unknown): OrderDetail {
  const parsed = orderResponse.safeParse(value);
  if (!parsed.success) throw new OrderFault("INTERNAL_ERROR");
  return parsed.data;
}
const listResponse = z.strictObject({
  storeId: orderId, orders: z.array(ownerOrderSummaryResponse).max(50), detail: ownerOrderDetailResponse.nullable(),
  counts: z.strictObject({ accepted: z.number().int().nonnegative(), preparing: z.number().int().nonnegative(), ready: z.number().int().nonnegative(), paymentException: z.number().int().nonnegative() }),
  total: z.number().int().nonnegative(), countAsOf: z.iso.datetime({ offset: true }),
  rowRevisions: z.record(z.string(), z.string().regex(/^[a-f0-9]{32}$/)),
  endAfter: ownerOrdersCursor.shape.after.nullable(), after: ownerOrdersCursor.shape.after.nullable(), updatedAt: z.iso.datetime({ offset: true }),
});

const CURSOR_MAX_AGE_MS = 60 * 60 * 1000;
function cursorKey() { return createHash('sha256').update('owner-orders-p02\0').update(getServerEnv().SUPABASE_SERVICE_ROLE_KEY).digest(); }
const cursorAad = Buffer.from('owner-orders-p02-v2');
function sealCursor(value: z.infer<typeof ownerOrdersCursor>): string {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', cursorKey(), iv);
  cipher.setAAD(cursorAad);
  const payload = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), payload]).toString('base64url');
}
function openCursor(raw: string): z.infer<typeof ownerOrdersCursor> {
  try {
    if (raw.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(raw)) throw new Error();
    const bytes = Buffer.from(raw, 'base64url');
    if (bytes.length < 29 || bytes.toString('base64url') !== raw) throw new Error();
    const decipher = createDecipheriv('aes-256-gcm', cursorKey(), bytes.subarray(0, 12));
    decipher.setAAD(cursorAad); decipher.setAuthTag(bytes.subarray(12, 28));
    const value = ownerOrdersCursor.parse(JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8')));
    if (Date.now() - value.issuedAt > CURSOR_MAX_AGE_MS || value.issuedAt > Date.now() + 60_000) throw new Error();
    return value;
  } catch { throw new ApiFault("VALIDATION_ERROR"); }
}
function scopedCursor(raw: string, owner: OwnerContext, query: OwnerOrdersQuery, purpose: 'page'|'boundary'|'delta') {
  const value = openCursor(raw), view = query.view ?? 'queue';
  if (value.storeId !== owner.storeId || value.view !== view || value.type !== (query.type ?? null) || value.status !== (query.status ?? null)
    || value.purpose !== purpose || value.sort !== (view === 'queue' ? 'fifo' : 'created_desc') || (view === 'queue') !== ('day' in value.after)) throw new ApiFault('VALIDATION_ERROR');
  return value;
}
export async function getOwnerOrders(owner: OwnerContext, input: OwnerOrdersQuery = {}): Promise<OwnerOrdersView> {
  const query = validate(ownerOrdersQuery, { ...input, ...(input.limit === undefined ? {} : { limit: String(input.limit) }) });
  let after: z.infer<typeof ownerOrdersCursor>["after"] | undefined;
  if (query.cursor) {
    try {
      const cursor = openCursor(query.cursor);
      if (cursor.storeId !== owner.storeId || cursor.view !== query.view || cursor.type !== (query.type ?? null) || cursor.status !== (query.status ?? null) ||
        cursor.purpose !== "page" || cursor.sort !== (query.view === "queue" ? "fifo" : "created_desc") ||
        (query.view === "queue") !== ("day" in cursor.after)) throw Error();
      after = cursor.after;
    } catch { throw new ApiFault("VALIDATION_ERROR"); }
  }
  const { cursor: _cursor, ...filters } = query;
  void _cursor;
  const parsed = listResponse.safeParse(await executeOwnerOrder("list", { ...context(owner), query: { ...filters, ...(after ? { after } : {}) } }));
  if (!parsed.success || parsed.data.storeId !== owner.storeId || parsed.data.orders.some(o => o.storeId !== owner.storeId) || (parsed.data.detail && parsed.data.detail.storeId !== owner.storeId)) throw new OrderFault("INTERNAL_ERROR");
  const { after: next, endAfter, ...view } = parsed.data;
  const issuedAt = Date.now();
  const base = { v: 2 as const, storeId: owner.storeId, view: query.view, type: query.type ?? null, status: query.status ?? null,
    sort: query.view === "queue" ? "fifo" as const : "created_desc" as const, issuedAt, purpose: "page" as const };
  return { ...view, endCursor: endAfter ? sealCursor({ ...base, purpose: "boundary", after: endAfter }) : null,
    nextCursor: next ? sealCursor({ ...base, after: next }) : null };
}
const syncResponse = listResponse.omit({ after: true, endAfter: true }).extend({
  removedIds: z.array(orderId).max(10000), snapshotRevision: z.string().regex(/^[a-f0-9]{32}$/),
  needsRevalidation: z.boolean(), hasMore: z.boolean(), deltaAfter: ownerOrdersCursor.shape.after.nullable(),
});
export async function syncOwnerOrders(owner: OwnerContext, input: OwnerOrdersSyncInput): Promise<OwnerOrdersSyncView> {
  const query = validate(ownerOrdersSyncInput, input);
  const boundary = scopedCursor(query.endCursor, owner, query, 'boundary');
  const continuation = query.continuation ? scopedCursor(query.continuation, owner, query, 'delta') : null;
  if (continuation && !continuation.revision) throw new ApiFault('VALIDATION_ERROR');
  const parsed = syncResponse.safeParse(await executeOwnerOrdersSync({ ...context(owner), query: { view: query.view, type: query.type, status: query.status },
    anchor: boundary.after, known: query.known, orderId: query.orderId,
    ...(continuation ? { deltaAfter: continuation.after, expectedRevision: continuation.revision } : {}) }));
  if (!parsed.success || parsed.data.storeId !== owner.storeId || parsed.data.orders.some(o => o.storeId !== owner.storeId)
    || (parsed.data.detail && parsed.data.detail.storeId !== owner.storeId)) throw new OrderFault('INTERNAL_ERROR');
  const { deltaAfter, hasMore, ...data } = parsed.data;
  const base = { ...boundary, issuedAt: Date.now() };
  return { ...data, endCursor: sealCursor(base), nextCursor: hasMore ? sealCursor({ ...base, purpose: 'page' }) : null,
    continuation: deltaAfter && !data.needsRevalidation ? sealCursor({ ...base, purpose: 'delta', after: deltaAfter, revision: data.snapshotRevision }) : null };
}
export async function claimNextOrder(owner: OwnerContext, input: RequestCommand): Promise<OrderDetail | null> {
  const value = await executeOwnerOrder("claim", { ...context(owner), ...validate(claimNextInput, input) });
  return value === null ? null : snapshot(value);
}
export async function markOwnerOrderReady(owner: OwnerContext, id: string, input: OrderTransitionInput): Promise<OrderDetail> {
  return snapshot(await executeOwnerOrder("ready", { ...context(owner), orderId: validate(orderId, id), ...validate(readyOrderInput, input) }));
}
export async function serveOwnerOrderItems(owner: OwnerContext, id: string, input: ServeOrderItemsInput): Promise<OrderDetail> {
  return snapshot(await executeOwnerOrder("serve_items", { ...context(owner), orderId: validate(orderId, id), ...validate(serveOrderItemsInput, input) }));
}
export async function completeOwnerOrder(owner: OwnerContext, id: string, input: CompleteOrderInput): Promise<OrderDetail> {
  const target = validate(orderId, id);
  const command = validate(completeOrderInput, input);
  if (command.type === "owner_cash") return snapshot(await legacyOwnerCashRpc(owner, "handoff", { orderId: target, requestId: command.requestId, expectedVersion: command.expectedVersion }));
  if (command.type === "takeaway") return completeTakeawayPickup(owner, target, command);
  return snapshot(await executeOwnerOrder("complete", { ...context(owner), orderId: target, ...command }));
}
