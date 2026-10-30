import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from "node:crypto";
import { z } from "zod";
import {
  parseRealtimeHint,
  type RealtimeHint,
} from "@/features/realtime/types";
import type { AuthorizedVoiceSnapshot } from "@/features/voice/selector";
import { getServerEnv } from "@/lib/env/server";
import { publicQrCode, resourceId } from "@/lib/validations/table-sessions";
import { ApiFault, validate } from "@/server/security/api";
import type { GuestRequestContext } from "@/server/security/request-context";
import { getGuestOrder } from "@/server/orders/service";
import type { OrderDetail } from "@contracts";
import { getTakeawayOrder } from "@/server/payments/service";
import { paymentDatabase } from "@/server/payments/database";
import {
  getGuestSessionBill,
  getGuestSessionReceipt,
} from "@/server/table-sessions/billing";

export const guestVoiceScopeSchema = z.discriminatedUnion("audience", [
  z.strictObject({
    audience: z.literal("guest_takeaway"),
    orderId: resourceId,
  }),
  z.strictObject({
    audience: z.literal("guest_dinein"),
    sessionId: resourceId,
    qrCode: publicQrCode,
  }),
]);
export type GuestVoiceScope = z.infer<typeof guestVoiceScopeSchema>;
export interface GuestVoiceFeed {
  transport: "AUTHORIZED_EVENT_FEED";
  enabled: boolean;
  principalId: string;
  snapshot: AuthorizedVoiceSnapshot;
  cursor: string;
  events: RealtimeHint[];
}
const MAX_AGE_MS = 120000;
const MAX_ROWS = 100;
const CURSOR_AAD = Buffer.from("phoviet-guest-voice-cursor-v1");
const cursorSchema = z.strictObject({
  v: z.literal(1),
  principalId: z.string().regex(/^[a-f0-9]{64}$/),
  issuedAt: z.number().int(),
  seen: z.array(z.uuid()).max(MAX_ROWS),
});
type Cursor = z.infer<typeof cursorSchema>;
type OutboxRow = {
  id: string;
  topic: string;
  aggregate_id: string;
  version: number;
  created_at: string;
};

function key(): Buffer {
  return createHash("sha256")
    .update("phoviet-guest-voice-key-v1\0")
    .update(getServerEnv().SUPABASE_SERVICE_ROLE_KEY)
    .digest();
}
function principal(
  scope: GuestVoiceScope,
  context: GuestRequestContext,
): string {
  const scopeId =
    scope.audience === "guest_takeaway"
      ? scope.orderId
      : `${scope.sessionId}:${scope.qrCode}`;
  return createHmac("sha256", key())
    .update(`${context.browserHash}:${scope.audience}:${scopeId}`)
    .digest("hex");
}
function seal(cursor: Cursor): string {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(CURSOR_AAD);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(cursor), "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString(
    "base64url",
  );
}
function open(
  value: string | undefined,
  principalId: string,
  now: number,
): Cursor | null {
  if (!value) return null;
  if (value.length > 8192 || !/^[A-Za-z0-9_-]+$/.test(value))
    throw new ApiFault("VALIDATION_ERROR");
  try {
    const bytes = Buffer.from(value, "base64url");
    if (bytes.length < 29) throw new Error();
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key(),
      bytes.subarray(0, 12),
    );
    decipher.setAAD(CURSOR_AAD);
    decipher.setAuthTag(bytes.subarray(12, 28));
    const data = cursorSchema.parse(
      JSON.parse(
        Buffer.concat([
          decipher.update(bytes.subarray(28)),
          decipher.final(),
        ]).toString("utf8"),
      ),
    );
    if (data.principalId !== principalId) throw new ApiFault("FORBIDDEN");
    // A disconnected/expired cursor establishes a silent new baseline.
    return data.issuedAt <= now && now - data.issuedAt <= MAX_AGE_MS
      ? data
      : null;
  } catch (error) {
    if (error instanceof ApiFault) throw error;
    throw new ApiFault("VALIDATION_ERROR");
  }
}

async function authorize(
  scope: GuestVoiceScope,
  context: GuestRequestContext,
  principalId: string,
): Promise<AuthorizedVoiceSnapshot> {
  if (scope.audience === "guest_takeaway") {
    // Identical capability-protected lookup to the public order endpoint; never include pickup credentials.
    const order =
      ((await getTakeawayOrder(scope.orderId, context, false)) as OrderDetail | null) ??
      (await getGuestOrder(scope.orderId, context, false));
    if (order.type !== "takeaway" || order.id !== scope.orderId)
      throw new ApiFault("FORBIDDEN");
    return {
      principalId,
      audience: scope.audience,
      order: {
        id: order.id,
        channel: "takeaway",
        status: order.status,
        version: order.version,
        ticketNo: order.ticketNo ?? undefined,
        paymentStatus: order.paymentStatus,
        paymentIntentStatus: order.payment.kind === "takeaway" ? order.payment.intentStatus : undefined,
        reconciliationRequired: order.payment.reconciliationRequired,
        paymentReviewRequired:
          order.paymentReviewRequired === true ||
          order.payment.reconciliationRequired,
      },
    };
  }
  let bill;
  try {
    bill = await getGuestSessionBill(scope.qrCode, context, scope.sessionId);
  } catch (error) {
    // Closing revokes ordering grants. The existing independent receipt capability is still required.
    const code = error instanceof ApiFault
      ? error.code
      : error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : undefined;
    if (!["SESSION_EXPIRED", "SESSION_REQUIRED"].includes(code ?? ""))
      throw error;
    bill = await getGuestSessionReceipt(scope.sessionId, context);
  }
  if (bill.session.id !== scope.sessionId) throw new ApiFault("FORBIDDEN");
  const paid =
    bill.kind === "paid_receipt" &&
    bill.session.status === "closed" &&
    bill.session.paymentStatus === "paid" &&
    bill.receiptId &&
    bill.receiptVersion &&
    bill.settledAt;
  return {
    principalId,
    audience: scope.audience,
    tableSession: {
      id: bill.session.id,
      status: bill.session.status === "closed" ? "closed" : "open",
      version: bill.session.version,
      ...(paid
        ? {
            receipt: {
              id: bill.receiptId!,
              version: bill.receiptVersion!,
              kind: "paid_receipt" as const,
              settledAt: bill.settledAt!,
              paymentStatus: "paid" as const,
            },
          }
        : {}),
    },
  };
}

async function recentRows(
  scope: GuestVoiceScope,
  now: number,
): Promise<{ rows: OutboxRow[]; overflow: boolean }> {
  const aggregateId =
    scope.audience === "guest_takeaway" ? scope.orderId : scope.sessionId;
  const topics =
    scope.audience === "guest_takeaway"
      ? ["order.accepted", "order.ready"]
      : ["table_session.receipt_ready"];
  // Whole overlap, not timestamp pagination: a transaction created before another may commit after it.
  // A cursor only needs to know whether the bounded window overflowed. An
  // exact count forces PostgreSQL to scan/count every matching event even
  // though the feed can return at most MAX_ROWS. Fetch one sentinel row and
  // preserve the same overflow semantics without a second count workload.
  const { data, error } = await paymentDatabase()
    .from("outbox_events")
    .select("id,topic,aggregate_id,version,created_at")
    .eq("aggregate_id", aggregateId)
    .in("topic", topics)
    .gte("created_at", new Date(now - MAX_AGE_MS).toISOString())
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(MAX_ROWS + 1);
  if (error || !data) throw new ApiFault("INTERNAL_ERROR");
  const rows = data as OutboxRow[];
  return { rows: rows.slice(0, MAX_ROWS), overflow: rows.length > MAX_ROWS };
}

/** Reauthorizes every request. A cursor carries dedupe state, never authorization. */
export async function getGuestVoiceEvents(
  input: unknown,
  context: GuestRequestContext,
  rawCursor?: string,
): Promise<GuestVoiceFeed> {
  const scope = validate(guestVoiceScopeSchema, input);
  const now = Date.now(),
    principalId = principal(scope, context);
  const cursor = open(rawCursor, principalId, now);
  let snapshot = await authorize(scope, context, principalId);
  const base = {
    transport: "AUTHORIZED_EVENT_FEED" as const,
    principalId,
    snapshot,
  };
  if (process.env.SMART_VOICE_ENABLED !== "true")
    return { ...base, enabled: false, cursor: "", events: [] };
  const { rows, overflow } = await recentRows(scope, now);
  if (overflow) return { ...base, enabled: false, cursor: "", events: [] };
  const seen = new Set(cursor?.seen ?? []);
  const events: RealtimeHint[] = [];
  if (cursor)
    for (const row of rows) {
      if (seen.has(row.id)) continue;
      const hint = parseRealtimeHint({
        eventId: row.id,
        type: row.topic,
        aggregateId: row.aggregate_id,
        aggregateType:
          scope.audience === "guest_takeaway" ? "order" : "table_session",
        version: row.version,
        occurredAt: row.created_at,
      });
      if (hint) events.push(hint);
    }
  // Snapshot follows the outbox read; capability revoked during that read cannot deliver a late event.
  if (events.length) snapshot = await authorize(scope, context, principalId);
  return {
    ...base,
    snapshot,
    enabled: true,
    cursor: seal({
      v: 1,
      principalId,
      issuedAt: now,
      seen: rows.map((row) => row.id),
    }),
    events,
  };
}
