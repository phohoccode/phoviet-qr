import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { OrderDetail } from "@contracts";
import type { OwnerContext } from "@/server/auth/verify-owner";
import type { GuestRequestContext } from "@/server/security/request-context";
import { ApiFault, validate } from "@/server/security/api";
import { orderId, orderResponse } from "@/lib/validations/orders";
import { confirmTakeawayCashInput, requestTakeawayCashInput } from "@/lib/validations/takeaway-cash";
import { paymentRpc } from "./database";
import { PayosGateway, paymentConfig } from "./payos";
import { ensurePickupCredential } from "@/server/pickup/service";
import { traceEvent } from "@/server/security/trace";

export async function requestTakeawayCash(id: string, input: unknown, guest: GuestRequestContext): Promise<OrderDetail> {
  return validate(orderResponse, await paymentRpc("b02_cash_execute", {
    action: "request", input: { ...validate(requestTakeawayCashInput, input), orderId: validate(orderId, id), browserHash: guest.browserHash, grantProof: guest.grantProof },
  }));
}

const preparation = z.union([
  z.object({ order: orderResponse }),
  z.object({ reference: z.string().regex(/^\d+$/), amountVnd: z.number().int().positive(), paymentLinkId: z.string().nullable(), attempts: z.number().int().nonnegative(), leaseUntil: z.iso.datetime({ offset: true }).nullable(), providerCleared: z.boolean(), channelHash: z.string(), accountNumber: z.string() }),
]);

export async function confirmTakeawayCash(id: string, input: unknown, owner: OwnerContext): Promise<OrderDetail> {
  const command = { ...validate(confirmTakeawayCashInput, input), orderId: validate(orderId, id), storeId: owner.storeId, ownerId: owner.authUserId };
  let prepared = validate(preparation, await paymentRpc("b02_cash_execute", { action: "prepare", input: command }));
  if (!("order" in prepared) && prepared.attempts > 0) {
    const config = paymentConfig();
    if (config.PAYOS_STORE_ID !== owner.storeId || config.PAYOS_ACCOUNT_NUMBER !== prepared.accountNumber || createHash("sha256").update(config.PAYOS_CLIENT_ID).digest("hex") !== prepared.channelHash) throw new ApiFault("PAYMENT_REVIEW_REQUIRED");
    if (prepared.leaseUntil && Date.parse(prepared.leaseUntil) > Date.now()) throw new ApiFault("PAYMENT_REVIEW_REQUIRED");
    try {
      const remote = await new PayosGateway().cancelUnpaidPayment(prepared.reference, prepared.amountVnd, prepared.paymentLinkId);
      if (!remote) throw new ApiFault("PAYMENT_REVIEW_REQUIRED");
    } catch {
      // A provider timeout/partial transfer is uncertain. Keep the existing order
      // and frozen instructions, never mark paid or tell the owner to collect again.
      throw new ApiFault("PAYMENT_REVIEW_REQUIRED");
    }
    prepared = validate(preparation, await paymentRpc("b02_cash_execute", { action: "clear", input: { ...command, attempts: prepared.attempts } }));
  }
  const result = "order" in prepared ? prepared : validate(z.object({ order: orderResponse }), await paymentRpc("b02_cash_execute", { action: "confirm", input: command }));
  // Same recoverable credential path as payOS. Payment commit is not undone or
  // misreported if encryption/publication temporarily fails after acceptance.
  try { await ensurePickupCredential(result.order.id); }
  catch { traceEvent("pickup.recovery_pending"); }
  return result.order;
}
