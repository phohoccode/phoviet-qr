import { z } from "zod";
import { orderId } from "./orders";

const version = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
export const claimNextInput = z.strictObject({ requestId: orderId });
export const readyOrderInput = claimNextInput.extend({ expectedVersion: version });
export const serveOrderItemsInput = readyOrderInput.extend({
  itemIds: z.array(orderId).min(1).max(100).refine(ids => new Set(ids).size === ids.length).optional(),
  station: z.enum(["food", "drink"]).optional(),
}).superRefine((val, ctx) => {
  if ((!val.itemIds || val.itemIds.length === 0) && !val.station) {
    ctx.addIssue({ code: "custom", message: "Must provide itemIds or station" });
  }
});
export const completeOrderInput = z.discriminatedUnion("type", [
  readyOrderInput.extend({ type: z.literal("dine_in") }),
  readyOrderInput.extend({ type: z.literal("owner_cash") }),
  readyOrderInput.extend({ type: z.literal("takeaway"), pickupCode: z.string().regex(/^[0-9]{6}$/) }),
]);
const filters = {
  view: z.enum(["queue", "exceptions", "history"]).default("queue"),
  type: z.enum(["dine_in", "takeaway"]).optional(),
  status: z.enum(["pending_payment", "accepted", "preparing", "ready", "completed", "cancelled", "payment_exception"]).optional(),
};
function validStatus(query: { view: 'queue'|'exceptions'|'history'; status?: string }, ctx: z.RefinementCtx) {
  const allowed = { queue: ["accepted", "preparing", "ready"], exceptions: ["pending_payment", "payment_exception", "accepted", "preparing", "ready", "completed"], history: ["completed", "cancelled"] };
  if (query.status && !allowed[query.view].includes(query.status)) ctx.addIssue({ code: "custom", message: "Status does not belong to view" });
}
export const ownerOrdersQuery = z.strictObject({ ...filters,
  orderId: orderId.optional(), cursor: z.string().min(1).max(2048).optional(),
  limit: z.string().regex(/^[1-9]\d{0,2}$/).transform(Number).pipe(z.number().max(50)).optional().default(50),
}).superRefine(validStatus);
export const ownerOrdersSyncInput = z.strictObject({ ...filters,
  endCursor: z.string().min(1).max(2048),
  known: z.array(z.tuple([orderId, z.string().regex(/^[a-f0-9]{32}$/)])).max(10000),
  continuation: z.string().min(1).max(2048).optional(), orderId: orderId.optional(),
}).superRefine((query, ctx) => {
  validStatus(query, ctx);
  if (new Set(query.known.map(([id]) => id)).size !== query.known.length) ctx.addIssue({ code: 'custom', message: 'Duplicate identities' });
});

export const ownerOrdersCursor = z.strictObject({
  v: z.literal(2), storeId: orderId, view: z.enum(["queue", "exceptions", "history"]),
  type: z.enum(["dine_in", "takeaway"]).nullable(), status: z.string().nullable(),
  sort: z.enum(['fifo', 'created_desc']), issuedAt: z.number().int(),
  purpose: z.enum(['page', 'boundary', 'delta']),
  revision: z.string().regex(/^[a-f0-9]{32}$/).optional(),
  after: z.union([
    z.strictObject({ day: z.iso.date(), ticket: version, id: orderId }),
    z.strictObject({ createdAt: z.iso.datetime({ offset: true }), id: orderId }),
  ]),
});
