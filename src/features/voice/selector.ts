import type { RealtimeHint } from "@/features/realtime/types";
import type {
  VoiceAudience,
  VoiceEvent,
  VoiceMessageKind,
  VoicePriority,
} from "./types";

export interface AuthorizedOrderSnapshot {
  id: string;
  channel: "dine_in" | "takeaway";
  status: string;
  version: number;
  ticketNo?: string | number;
  tableLabel?: string;
  paymentStatus?: string;
  paymentIntentStatus?: string;
  reconciliationRequired?: boolean;
  paymentReviewRequired?: boolean;
  ownerStoreId?: string;
}
export interface AuthorizedReceiptSnapshot {
  id: string;
  version: number;
  kind: "paid_receipt";
  settledAt: string;
  paymentStatus?: 'paid';
}
export interface AuthorizedTableSessionSnapshot {
  id: string;
  status: "open" | "closed";
  version: number;
  receipt?: AuthorizedReceiptSnapshot;
}
export interface AuthorizedVoiceSnapshot {
  principalId: string;
  audience: VoiceAudience;
  storeId?: string;
  order?: AuthorizedOrderSnapshot;
  tableSession?: AuthorizedTableSessionSnapshot;
  payment?: { orderId?: string; status?: string; reviewRequired?: boolean };
}

const SAFE_WORD = /^[\p{L}\p{N} ._\-]{1,32}$/u;
function safe(value: unknown, fallback: string): string {
  const text = String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
  return SAFE_WORD.test(text) &&
    !/[0-9]{4,}|\b(pin|token|pickup|http|stk)\b/i.test(text)
    ? text
    : fallback;
}
function ticket(value: unknown): string {
  const text = String(value ?? "").trim();
  return /^[1-9][0-9]{0,4}$/.test(text) ? text : "mới";
}
function eventBase(
  hint: RealtimeHint,
  snapshot: AuthorizedVoiceSnapshot,
  priority: VoicePriority,
  kind: VoiceMessageKind,
  text: string,
  transition: string,
  aggregateType: VoiceEvent["aggregateType"],
  aggregateId: string,
): VoiceEvent {
  return {
    eventId: hint.eventId,
    semanticKey: `${snapshot.principalId}:${snapshot.audience}:${aggregateType}:${aggregateId}:${transition}:${hint.version}`,
    audience: snapshot.audience,
    principalId: snapshot.principalId,
    storeId: snapshot.storeId,
    aggregateType,
    aggregateId,
    transition,
    version: hint.version,
    priority,
    kind,
    text,
    occurredAt: hint.occurredAt,
    createdAt: Date.now(),
    status: "queued",
  };
}

/** Converts an authorized hint + current server snapshot into one safe, eligible notification. */
export function selectVoiceEvent(
  hint: RealtimeHint,
  snapshot: AuthorizedVoiceSnapshot,
): VoiceEvent | null {
  if (!snapshot.principalId || hint.version < 0) return null;
  const order = snapshot.order;
  if (
    hint.type === "payment.exception" ||
    hint.type === "payment.review_required"
  ) {
    if (
      snapshot.audience !== "owner" ||
      !snapshot.storeId ||
      !order ||
      order.id !== hint.aggregateId ||
      hint.aggregateType !== "order" ||
      order.version < hint.version ||
      order.ownerStoreId !== snapshot.storeId
    )
      return null;
    if (
      order.paymentReviewRequired !== true &&
      snapshot.payment?.reviewRequired !== true
    )
      return null;
    return eventBase(
      hint,
      snapshot,
      "critical",
      "payment_exception",
      "Có giao dịch cần đối soát thanh toán.",
      "payment_review_required",
      "order",
      order.id,
    );
  }
  if (hint.type === "order.accepted") {
    if (
      !order ||
      order.id !== hint.aggregateId ||
      hint.aggregateType !== "order" ||
      order.status !== "accepted" ||
      order.version < hint.version ||
      !Number.isSafeInteger(Number(order.ticketNo)) || Number(order.ticketNo) <= 0
    )
      return null;
    const paid =
      order.channel === "takeaway" &&
      order.paymentIntentStatus === "succeeded" &&
      order.paymentStatus === "paid" &&
      order.reconciliationRequired === false &&
      order.paymentReviewRequired === false;
    if (order.channel === "takeaway" && !paid) return null;
    if (
      snapshot.audience === "owner" &&
      snapshot.storeId &&
      order.ownerStoreId === snapshot.storeId
    ) {
      const text =
        order.channel === "takeaway"
          ? `Có đơn mang đi mới, số phiếu ${ticket(order.ticketNo)}.`
          : `Có đơn mới tại bàn ${safe(order.tableLabel, "không xác định")}, số phiếu ${ticket(order.ticketNo)}.`;
      return eventBase(
        hint,
        snapshot,
        "normal",
        "order_accepted",
        text,
        "order_accepted",
        "order",
        order.id,
      );
    }
    if (
      snapshot.audience === "guest_takeaway" &&
      order.channel === "takeaway" &&
      paid
    ) {
      return eventBase(
        hint,
        snapshot,
        "high",
        "takeaway_paid",
        `Đơn số ${ticket(order.ticketNo)} đã thanh toán thành công.`,
        "takeaway_payment_accepted",
        "order",
        order.id,
      );
    }
    return null;
  }
  if (hint.type === "order.ready") {
    if (
      snapshot.audience !== "guest_takeaway" ||
      !order ||
      order.id !== hint.aggregateId ||
      hint.aggregateType !== "order" ||
      order.version < hint.version ||
      order.channel !== "takeaway" ||
      order.status !== "ready" ||
      order.paymentIntentStatus !== "succeeded" ||
      order.paymentStatus !== "paid" ||
      order.paymentReviewRequired !== false ||
      order.reconciliationRequired !== false
    )
      return null;
    return eventBase(
      hint,
      snapshot,
      "high",
      "order_ready",
      `Đơn số ${ticket(order.ticketNo)} đã sẵn sàng. Vui lòng đến quầy nhận món.`,
      "order_ready",
      "order",
      order.id,
    );
  }
  if (hint.type === "table_session.receipt_ready") {
    const receipt = snapshot.tableSession?.receipt;
    if (
      snapshot.audience !== "guest_dinein" ||
      !snapshot.tableSession ||
      snapshot.tableSession.id !== hint.aggregateId ||
      hint.aggregateType !== "table_session" ||
      snapshot.tableSession.status !== "closed" ||
      !receipt ||
      receipt.kind !== "paid_receipt" ||
      !receipt.id ||
      !Number.isFinite(Date.parse(receipt.settledAt)) ||
      !Number.isSafeInteger(receipt.version) || receipt.version < 1 ||
      snapshot.tableSession.version < hint.version
    )
      return null;
    const event = eventBase(
      hint,
      snapshot,
      "high",
      "receipt_ready",
      "Bàn của bạn đã thanh toán. Cảm ơn quý khách!",
      "receipt_ready",
      "table_session",
      snapshot.tableSession.id,
    );
    event.semanticKey = `${snapshot.principalId}:${snapshot.audience}:receipt:${receipt.id}:${receipt.version}`;
    return event;
  }
  return null;
}
