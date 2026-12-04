import { traceEvent } from "@/server/security/trace";
import "server-only";
import type {
  CreateOrderV1Input,
  OrderDetail,
  TakeawayPaymentViewState,
  WebhookReceipt,
} from "@contracts";
import {
  createOrderInput,
  orderId,
  orderResponse,
  takeawayPaymentResponse,
} from "@/lib/validations/orders";
import { ApiFault, validate } from "@/server/security/api";
import type { GuestRequestContext } from "@/server/security/request-context";
import { createDineInOrder } from "@/server/orders/service";
import { OrderFault } from "@/server/orders/database";
import {
  PayosGateway,
  paymentConfig,
  payosChannelMeta,
  type PayosStoreConfig,
} from "./payos";
import {
  resolveAllPaymentConfigs,
  resolvePaymentConfigForStore,
  resolvePaymentConfigsForWebhook,
} from "./store-configs";
import type { PaymentIntent } from "./gateway";
import { paymentDatabase, paymentRpc } from "./database";
import { verifyInternalBearerSecret } from "@/server/security/internal-auth";

const proof = (context: GuestRequestContext) => ({
  browserHash: context.browserHash,
  grantProof: context.grantProof,
});
async function channel(storeId?: string) {
  const env = storeId
    ? await resolvePaymentConfigForStore(storeId)
    : paymentConfig();
  return payosChannelMeta(env);
}

async function resolveIntentStoreId(intentId: string): Promise<string | null> {
  const { data } = await paymentDatabase()
    .from("payment_intents")
    .select("store_id")
    .eq("id", intentId)
    .maybeSingle();
  return data?.store_id ?? null;
}
async function mapWithConcurrency<T, R>(
  values: T[],
  limit: number,
  worker: (value: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(values.length);
  let next = 0;
  async function run() {
    while (true) {
      const index = next++;
      if (index >= values.length) return;
      results[index] = await worker(values[index]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, values.length) }, () => run()),
  );
  return results;
}
export async function createCustomerOrder(
  input: CreateOrderV1Input,
  context: GuestRequestContext,
): Promise<OrderDetail> {
  const command = validate(createOrderInput, input);
  const { data, error } = await paymentDatabase()
    .from("qr_codes")
    .select("type, store_id")
    .eq("public_code", command.qrCode)
    .maybeSingle();
  if (error) throw new OrderFault("INTERNAL_ERROR");
  if (!data) throw new OrderFault("INVALID_QR");
  if (data.type === "table") return createDineInOrder(command, context);
  const value = await paymentRpc("p4_checkout", {
    input: { command, ...proof(context), ...(await channel(data.store_id)) },
  });
  // Immutable command response contains the persisted pending intent. Instructions
  // are fetched via R06, so retries always return precisely the original result.
  return validate(orderResponse, value);
}

async function intentForOrder(id: string): Promise<string | null> {
  const { data, error } = await paymentDatabase()
    .from("payment_intents")
    .select("id")
    .eq("order_id", validate(orderId, id))
    .maybeSingle();
  if (error) throw new OrderFault("INTERNAL_ERROR");
  return data?.id ?? null;
}
export async function getTakeawayOrder(
  id: string,
  context: GuestRequestContext,
  includePickup = false,
): Promise<OrderDetail | null> {
  const intentId = await intentForOrder(id);
  if (!intentId) return null;
  let value: unknown;
  try {
    value = await paymentRpc("p4_payment_execute", {
      action: "order",
      input: { intentId, includePickup, ...proof(context) },
    });
  } catch (error) {
    if (error instanceof ApiFault && error.code === "RESOURCE_NOT_FOUND")
      throw new OrderFault("ORDER_NOT_FOUND");
    throw error;
  }
  return validate(orderResponse, value);
}
export async function getCustomerPayment(
  id: string,
  context: GuestRequestContext,
): Promise<TakeawayPaymentViewState> {
  // GET is DB-only. No provider call or write triggered by browser polling.
  return validate(
    takeawayPaymentResponse,
    await paymentRpc("p4_payment_execute", {
      action: "get",
      input: { intentId: validate(orderId, id), ...proof(context) },
    }),
  );
}

/** Explicit guest command, separate from read-only polling. The database owns
 * authorization, expiry, reconciliation checks and one replacement per intent. */
export async function renewCustomerPayment(id: string, context: GuestRequestContext): Promise<OrderDetail> {
  const validatedId = validate(orderId, id);
  const storeId = await resolveIntentStoreId(validatedId);
  const scope = storeId ? await channel(storeId) : await channel();
  return validate(orderResponse, await paymentRpc("p4_renew_payment", {
    input: { intentId: validatedId, ...proof(context), ...scope },
  }));
}

/**
 * Verifies with PayOS whether a pending takeaway payment link was explicitly cancelled
 * on the provider page (e.g. customer returned via cancelUrl) and transitions the
 * unpaid, non-cash order cleanly to cancelled/expired instead of leaving a dead QR/link.
 */
export async function syncCustomerPayosCancellation(
  id: string,
  context: GuestRequestContext,
): Promise<OrderDetail> {
  const validatedId = validate(orderId, id);
  const payment = await getCustomerPayment(validatedId, context);

  if (payment.status === "pending" && !payment.cashPaymentRequested) {
    const storeId = await resolveIntentStoreId(validatedId);
    const env = storeId ? await resolvePaymentConfigForStore(storeId) : paymentConfig();
    const scope = payosChannelMeta(env);
    try {
      const inspection = await paymentRpc<{
        reference: string;
        hasInstructions: boolean;
        pending: boolean;
      }>("p4_payment_execute", {
        action: "inspect",
        input: { intentId: validatedId, ...scope },
      });

      if (inspection.pending && inspection.hasInstructions && inspection.reference) {
        const remote = await new PayosGateway(env).getPaymentStatus(inspection.reference);
        if (remote.reference === inspection.reference) {
          if (remote.status === "CANCELLED") {
            await paymentRpc("p4_cancel_provider_payment", {
              input: { intentId: validatedId, ...scope },
            });
          } else {
            await paymentRpc("p4_payment_execute", {
              action: "observe",
              input: { intentId: validatedId, status: remote.status, ...scope },
            });
          }
        }
      }
    } catch {
      // Transient provider errors must not fail returning the authoritative DB order snapshot.
    }
  }

  let value: unknown;
  try {
    value = await paymentRpc("p4_payment_execute", {
      action: "order",
      input: { intentId: validatedId, includePickup: false, ...proof(context) },
    });
  } catch (error) {
    if (error instanceof ApiFault && error.code === "RESOURCE_NOT_FOUND") {
      throw new OrderFault("ORDER_NOT_FOUND");
    }
    throw error;
  }
  return validate(orderResponse, value);
}

export async function provisionPayment(intentId: string, configOverride?: PayosStoreConfig) {
  const resolvedStoreId = configOverride ? null : await resolveIntentStoreId(intentId);
  const env = configOverride ?? (resolvedStoreId ? await resolvePaymentConfigForStore(resolvedStoreId) : paymentConfig());
  const gateway = new PayosGateway(env);
  const scope = payosChannelMeta(env);
  const work = await paymentRpc<
    | (PaymentIntent & {
        lease: string;
        attempt: number;
        accountNumber: string;
      })
    | null
  >("p4_payment_execute", { action: "prepare", input: { intentId, ...scope } });
  if (!work) return;
  try {
    if (work.attempt > 1) {
      // Recover an uncertain first create using the SAME reference. A confirmed
      // existing request is observed, never replaced by a second payment intent.
      try {
        const remote = await gateway.getPaymentStatus(work.reference);
        if (
          remote.reference !== work.reference ||
          remote.amountVnd !== work.amountVnd ||
          !/^[a-f0-9]{32}$/i.test(remote.paymentLinkId)
        )
          throw new Error("Provider recovery mismatch");
        await paymentRpc("p4_payment_execute", {
          action: "observe",
          input: { intentId, status: remote.status, ...scope },
        });
        if (remote.status !== "PENDING") return;
        await paymentRpc("p4_payment_execute", {
          action: "attach",
          input: {
            intentId,
            lease: work.lease,
            ...scope,
            paymentLinkId: remote.paymentLinkId,
            checkoutUrl: `https://pay.payos.vn/web/${remote.paymentLinkId}`,
            qrPayload: null,
          },
        });
        return;
      } catch {
        // An unavailable status query cannot establish whether the first POST
        // committed. Keep the durable reference for the next reconciliation run.
        return;
      }
    }
    const instructions = await gateway.createPayment(work);
    await paymentRpc("p4_payment_execute", {
      action: "attach",
      input: { intentId, lease: work.lease, ...scope, ...instructions },
    });
  } catch {
    // Leave the durable lease/attempt for the worker. Never log SDK errors,
    // provider responses, account numbers or bodies (may contain credentials).
    traceEvent("payment.provision_pending");
  }
}
export async function receivePayosWebhook(
  body: unknown,
): Promise<WebhookReceipt> {
  const rawAccountNumber =
    typeof body === "object" &&
    body !== null &&
    "data" in body &&
    typeof (body as { data?: unknown }).data === "object" &&
    (body as { data?: Record<string, unknown> }).data !== null &&
    typeof (body as { data?: Record<string, unknown> }).data?.accountNumber === "string"
      ? ((body as { data: Record<string, unknown> }).data.accountNumber as string)
      : null;

  const { candidates: initialCandidates, exhaustedAll } =
    await resolvePaymentConfigsForWebhook(rawAccountNumber);
  if (initialCandidates.length === 0) {
    throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
  }

  const tryVerifyAgainst = async (configs: PayosStoreConfig[]) => {
    for (const cfg of configs) {
      const candidateGateway = new PayosGateway(cfg);
      try {
        const verified = await candidateGateway.verifyWebhook(body);
        return { matchedConfig: cfg, gateway: candidateGateway, verified };
      } catch (error) {
        if (error instanceof ApiFault && error.code === "UNAUTHORIZED") {
          continue;
        }
        throw error;
      }
    }
    return null;
  };

  let verifiedMatch = await tryVerifyAgainst(initialCandidates);
  if (!verifiedMatch && !exhaustedAll) {
    const triedStores = new Set(initialCandidates.map((c) => c.PAYOS_STORE_ID));
    const remaining = (await resolveAllPaymentConfigs()).filter(
      (c) => !triedStores.has(c.PAYOS_STORE_ID),
    );
    if (remaining.length > 0) {
      verifiedMatch = await tryVerifyAgainst(remaining);
    }
  }
  if (!verifiedMatch) {
    throw new ApiFault("UNAUTHORIZED");
  }

  const { matchedConfig, gateway, verified } = verifiedMatch;
  const event = gateway.parseEvent(verified);
  const inbox = await paymentRpc<{ id: string }>("p4_ingest", {
    input: {
      event,
      evidence: body,
      channelHash: payosChannelMeta(matchedConfig).channelHash,
    },
  });
  const receipt = await paymentRpc<WebhookReceipt>("p4_process", {
    event_uuid: inbox.id,
  });
  return receipt;
}
export function verifyReconcileSecret(request: Request) {
  verifyInternalBearerSecret(request, "PAYMENT_RECONCILE_SECRET");
}
/** Vercel Cron sends CRON_SECRET as a Bearer Authorization header. Keep this
 * separate from the manual maintenance secret so rotation/runbook ownership is
 * explicit and a public URL never carries credentials. */
export function verifyReconcileCronSecret(request: Request) {
  verifyInternalBearerSecret(request, "CRON_SECRET");
}
async function reconcileChannel(env: PayosStoreConfig, processEvents: boolean) {
  const scope = payosChannelMeta(env);
  const jobs = await paymentRpc<{
    events: Array<{ id: string; storeId: string | null }>;
    intents: string[];
  }>(
    "p4_payment_execute",
    { action: "reconcile_jobs", input: scope },
  );
  let retried = 0;
  let failedEvents = 0;
  if (processEvents) {
    const eventGroups = new Map<string | null, string[]>();
    for (const { id, storeId } of jobs.events) {
      const ids = eventGroups.get(storeId) ?? [];
      ids.push(id);
      eventGroups.set(storeId, ids);
    }
    for (const [storeId, ids] of eventGroups) {
      for (let start = 0; start < ids.length; start += 10) {
        const batch = ids.slice(start, start + 10);
        try {
          const result = await paymentRpc<{ retried: number; failed: number; deferred: boolean }>(
            "p4_payment_execute",
            { action: "reconcile_events", input: { storeId, ids: batch } },
          );
          retried += result.retried;
          failedEvents += result.failed;
          if (result.deferred) break;
        } catch {
          failedEvents += batch.length;
          break;
        }
      }
    }
  }

  let failedIntents = 0;
  let inspections: Array<{
    intentId: string;
    reference: string;
    hasInstructions: boolean;
    pending: boolean;
  }> = [];
  if (jobs.intents.length) {
    try {
      const prepared = await paymentRpc<{ intents: typeof inspections; failed: number }>(
        "p4_payment_execute",
        { action: "reconcile_intents", input: { ids: jobs.intents, ...scope } },
      );
      inspections = prepared.intents;
      failedIntents += prepared.failed;
    } catch {
      failedIntents += jobs.intents.length;
    }
  }

  const intentResults = await mapWithConcurrency(inspections, 3, async inspection => {
    const { intentId, reference, hasInstructions, pending } = inspection;
    if (!pending) return true;
    try {
      if (hasInstructions) {
        try {
          const remote = await new PayosGateway(env).getPaymentStatus(reference);
          if (remote.status === "CANCELLED") {
            await paymentRpc("p4_cancel_provider_payment", {
              input: { intentId, ...scope },
            });
          } else {
            await paymentRpc("p4_payment_execute", {
              action: "observe",
              input: { intentId, status: remote.status, ...scope },
            });
          }
        } catch {
          /* Retain pending; the next scheduled run queries again. */
        }
      } else {
        await provisionPayment(intentId, env);
      }
      return true;
    } catch {
      return false; /* Durable intent remains for the next bounded run. */
    }
  });
  failedIntents += intentResults.filter(result => !result).length;
  return {
    retried,
    checked: jobs.intents.length,
    failedEvents,
    failedIntents,
  };
}

export async function reconcilePayments() {
  const configs = await resolveAllPaymentConfigs();
  if (configs.length === 0) {
    paymentConfig();
  }
  const summary = {
    retried: 0,
    checked: 0,
    failedEvents: 0,
    failedIntents: 0,
  };
  for (let i = 0; i < configs.length; i++) {
    const result = await reconcileChannel(configs[i], i === 0);
    summary.retried += result.retried;
    summary.checked += result.checked;
    summary.failedEvents += result.failedEvents;
    summary.failedIntents += result.failedIntents;
  }
  return summary;
}
