import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { OrderDetail } from "@contracts";
import type { OwnerContext } from "@/server/auth/verify-owner";
import type { GuestRequestContext } from "@/server/security/request-context";
import { ApiFault, validate } from "@/server/security/api";
import { OrderFault } from "@/server/orders/database";
import { normalizeStoreType, resolveStoreProfileConfig } from "@/lib/stores/presets";
import { orderId, orderResponse } from "@/lib/validations/orders";
import { confirmTakeawayCashInput, requestTakeawayCashInput } from "@/lib/validations/takeaway-cash";
import { paymentDatabase, paymentRpc } from "./database";
import { PayosGateway } from "./payos";
import { resolvePaymentConfigForStore } from "./store-configs";

export async function requestTakeawayCash(id: string, input: unknown, guest: GuestRequestContext): Promise<OrderDetail> {
  const validatedOrderId = validate(orderId, id);
  const validatedInput = validate(requestTakeawayCashInput, input);

  if (process.env.OWNER_TAKEAWAY_CASH_ENABLED === "false") {
    throw new OrderFault("INVALID_STATE_TRANSITION");
  }

  const { data: orderRow } = await paymentDatabase()
    .from("orders")
    .select("store_id")
    .eq("id", validatedOrderId)
    .maybeSingle<{ store_id: string }>();

  if (orderRow?.store_id) {
    const { data: storeRow } = await paymentDatabase()
      .from("stores")
      .select("store_type, profile_config")
      .eq("id", orderRow.store_id)
      .maybeSingle<{ store_type: string | null; profile_config: unknown }>();
    if (storeRow) {
      const profile = resolveStoreProfileConfig(
        normalizeStoreType(storeRow.store_type),
        storeRow.profile_config,
      );
      if (!profile.features.enableCashTakeaway) {
        throw new OrderFault("INVALID_STATE_TRANSITION");
      }
    }
  }

  return validate(orderResponse, await paymentRpc("b02_cash_execute", {
    action: "request", input: { ...validatedInput, orderId: validatedOrderId, browserHash: guest.browserHash, grantProof: guest.grantProof },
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
    const config = await resolvePaymentConfigForStore(owner.storeId);
    if (config.PAYOS_STORE_ID !== owner.storeId || config.PAYOS_ACCOUNT_NUMBER !== prepared.accountNumber || createHash("sha256").update(config.PAYOS_CLIENT_ID).digest("hex") !== prepared.channelHash) throw new ApiFault("PAYMENT_REVIEW_REQUIRED");
    if (prepared.leaseUntil && Date.parse(prepared.leaseUntil) > Date.now()) throw new ApiFault("PAYMENT_REVIEW_REQUIRED");
    try {
      const remote = await new PayosGateway(config).cancelUnpaidPayment(prepared.reference, prepared.amountVnd, prepared.paymentLinkId);
      if (!remote) throw new ApiFault("PAYMENT_REVIEW_REQUIRED");
    } catch {
      // A provider timeout/partial transfer is uncertain. Keep the existing order
      // and frozen instructions, never mark paid or tell the owner to collect again.
      throw new ApiFault("PAYMENT_REVIEW_REQUIRED");
    }
    prepared = validate(preparation, await paymentRpc("b02_cash_execute", { action: "clear", input: { ...command, attempts: prepared.attempts } }));
  }
  const result = "order" in prepared ? prepared : validate(z.object({ order: orderResponse }), await paymentRpc("b02_cash_execute", { action: "confirm", input: command }));
  return result.order;
}
