import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { PayOS } from "@payos/node";
import { z } from "zod";
import { ApiFault } from "@/server/security/api";
import type {
  PaymentGateway,
  PaymentInstructions,
  PaymentIntent,
  VerifiedPaymentEvent,
} from "./gateway";

export interface PayosStoreConfig {
  PAYOS_STORE_ID: string;
  PAYOS_CLIENT_ID: string;
  PAYOS_API_KEY: string;
  PAYOS_CHECKSUM_KEY: string;
  PAYOS_ACCOUNT_NUMBER: string;
  PAYMENT_RETURN_ORIGIN: string;
}

export function isValidPaymentReturnOrigin(value: string): boolean {
  try {
    const u = new URL(value);
    return (
      u.origin === value &&
      !u.username &&
      !u.password &&
      (u.protocol === "https:" ||
        (process.env.NODE_ENV !== "production" &&
          ["http://localhost", "http://127.0.0.1"].some((p) =>
            value.startsWith(p + ":"),
          )))
    );
  } catch {
    return false;
  }
}

export const payosStoreConfigSchema = z.object({
  PAYOS_STORE_ID: z.uuid(),
  PAYOS_CLIENT_ID: z.string().trim().min(1).max(128),
  PAYOS_API_KEY: z.string().trim().min(1).max(512),
  PAYOS_CHECKSUM_KEY: z.string().trim().min(1).max(512),
  PAYOS_ACCOUNT_NUMBER: z.string().regex(/^\d{4,40}$/),
  PAYMENT_RETURN_ORIGIN: z.url().refine(isValidPaymentReturnOrigin),
});
const config = payosStoreConfigSchema;

const rawStoreConfigEntry = z.object({
  storeId: z.string().optional(),
  PAYOS_STORE_ID: z.string().optional(),
  clientId: z.string().optional(),
  PAYOS_CLIENT_ID: z.string().optional(),
  apiKey: z.string().optional(),
  PAYOS_API_KEY: z.string().optional(),
  checksumKey: z.string().optional(),
  PAYOS_CHECKSUM_KEY: z.string().optional(),
  accountNumber: z.string().optional(),
  PAYOS_ACCOUNT_NUMBER: z.string().optional(),
  returnOrigin: z.string().optional(),
  PAYMENT_RETURN_ORIGIN: z.string().optional(),
});

function parseExtraStoreConfigs(): PayosStoreConfig[] {
  const raw = process.env.PAYOS_STORE_CONFIGS_JSON?.trim();
  if (!raw) return [];
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
  }
  const entries = z.array(rawStoreConfigEntry).safeParse(decoded);
  if (!entries.success) {
    throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
  }
  const defaultOrigin = process.env.PAYMENT_RETURN_ORIGIN;
  const normalized: PayosStoreConfig[] = [];
  for (const item of entries.data) {
    const candidate = {
      PAYOS_STORE_ID: item.storeId ?? item.PAYOS_STORE_ID,
      PAYOS_CLIENT_ID: item.clientId ?? item.PAYOS_CLIENT_ID,
      PAYOS_API_KEY: item.apiKey ?? item.PAYOS_API_KEY,
      PAYOS_CHECKSUM_KEY: item.checksumKey ?? item.PAYOS_CHECKSUM_KEY,
      PAYOS_ACCOUNT_NUMBER: item.accountNumber ?? item.PAYOS_ACCOUNT_NUMBER,
      PAYMENT_RETURN_ORIGIN:
        item.returnOrigin ?? item.PAYMENT_RETURN_ORIGIN ?? defaultOrigin,
    };
    const parsed = config.safeParse(candidate);
    if (!parsed.success) {
      throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
    }
    normalized.push(parsed.data);
  }
  return normalized;
}

export function listPaymentConfigs(): PayosStoreConfig[] {
  const byStore = new Map<string, PayosStoreConfig>();
  const primary = config.safeParse(process.env);
  if (primary.success) {
    byStore.set(primary.data.PAYOS_STORE_ID, primary.data);
  }
  for (const extra of parseExtraStoreConfigs()) {
    byStore.set(extra.PAYOS_STORE_ID, extra);
  }
  return Array.from(byStore.values());
}

export function paymentConfig(): PayosStoreConfig {
  const parsed = config.safeParse(process.env);
  if (!parsed.success) throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
  return parsed.data;
}

export function paymentConfigForStore(storeId: string): PayosStoreConfig {
  const configs = listPaymentConfigs();
  const match = configs.find((item) => item.PAYOS_STORE_ID === storeId);
  if (match) return match;
  // Preserve single-store fallback when only primary env is configured without matching storeId:
  // callers/RPCs expect PAYMENT_PROVIDER_UNAVAILABLE when storeId does not match any PayOS channel.
  throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
}

export function isPayosConfiguredForStore(storeId: string): boolean {
  try {
    return listPaymentConfigs().some((item) => item.PAYOS_STORE_ID === storeId);
  } catch {
    return false;
  }
}

export function payosChannelMeta(env: PayosStoreConfig) {
  return {
    configuredStoreId: env.PAYOS_STORE_ID,
    accountNumber: env.PAYOS_ACCOUNT_NUMBER,
    channelHash: createHash("sha256").update(env.PAYOS_CLIENT_ID).digest("hex"),
  };
}
const signedData = z
  .object({
    orderCode: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    amount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    description: z.string().max(2000),
    accountNumber: z.string().min(1).max(100),
    reference: z.string().min(1).max(200),
    transactionDateTime: z.string().regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/),
    currency: z.string().min(1).max(16),
    paymentLinkId: z.string().min(1).max(128),
    code: z.string().max(16),
  })
  .passthrough();
const webhook = z.object({
  data: signedData,
  signature: z.string().regex(/^[a-f0-9]{64}$/),
  code: z.string(),
  success: z.boolean(),
});

export class PayosGateway implements PaymentGateway {
  private readonly env: PayosStoreConfig;
  private readonly client: PayOS;

  constructor(storeConfig?: PayosStoreConfig) {
    this.env = storeConfig ?? paymentConfig();
    this.client = new PayOS({
      clientId: this.env.PAYOS_CLIENT_ID,
      apiKey: this.env.PAYOS_API_KEY,
      checksumKey: this.env.PAYOS_CHECKSUM_KEY,
      timeout: 10000,
      maxRetries: 0,
      logLevel: "off",
    });
  }

  async createPayment(intent: PaymentIntent): Promise<PaymentInstructions> {
    // orderCode is allocated durably once. An uncertain response never gets a new reference.
    const origin = this.env.PAYMENT_RETURN_ORIGIN;
    const data = await this.client.paymentRequests.create({
      orderCode: Number(intent.reference),
      amount: intent.amountVnd,
      description: "QR ORDER",
      returnUrl: `${origin}/order/${intent.orderId}`,
      cancelUrl: `${origin}/order/${intent.orderId}`,
      expiredAt: Math.floor(Date.parse(intent.expiresAt) / 1000),
    });
    if (
      data.orderCode !== Number(intent.reference) ||
      data.amount !== intent.amountVnd ||
      data.currency !== "VND" ||
      data.accountNumber !== this.env.PAYOS_ACCOUNT_NUMBER ||
      data.status !== "PENDING"
    )
      throw new Error("Provider response mismatch");
    const url = new URL(data.checkoutUrl);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "pay.payos.vn" ||
      url.port ||
      url.username ||
      url.password ||
      !/^[a-f0-9]{32}$/i.test(data.paymentLinkId)
    )
      throw new Error("Invalid provider instructions");
    return {
      paymentLinkId: data.paymentLinkId,
      accountNumber: data.accountNumber,
      checkoutUrl: url.href,
      // Some payOS responses omit qrCode while the hosted checkout URL is
      // still valid. Keep the durable instructions so the client can render a
      // scannable QR from that URL instead of leaving the payment blank.
      qrPayload: typeof data.qrCode === "string" && data.qrCode.trim() ? data.qrCode : null,
    };
  }

  async verifyWebhook(body: unknown): Promise<unknown> {
    const parsed = webhook.safeParse(body);
    if (!parsed.success) throw new ApiFault("VALIDATION_ERROR");
    // The payOS protocol signs sorted data, not the raw HTTP bytes. Preserve all
    // original data keys, including optional ones, before validating the projection.
    const data = (body as { data: Record<string, unknown> }).data;
    const expected = await this.client.crypto.createSignatureFromObj(
      data,
      this.env.PAYOS_CHECKSUM_KEY,
    );
    if (
      !expected ||
      !timingSafeEqual(
        Buffer.from(expected, "hex"),
        Buffer.from(parsed.data.signature, "hex"),
      )
    )
      throw new ApiFault("UNAUTHORIZED");
    // Top-level success/code are NOT signed. Only data.code controls paid status.
    return data;
  }
  parseEvent(verified: unknown): VerifiedPaymentEvent {
    const data = signedData.parse(verified);
    if (!z.iso.datetime({ offset: true }).safeParse(data.transactionDateTime.replace(" ", "T") + "+07:00").success) throw new ApiFault("VALIDATION_ERROR");
    const occurredAt = new Date(
      data.transactionDateTime.replace(" ", "T") + "+07:00",
    );
    if (!Number.isFinite(occurredAt.getTime()))
      throw new ApiFault("VALIDATION_ERROR");
    const canonical = JSON.stringify(
      Object.fromEntries(
        Object.entries(data).sort(([a], [b]) => a.localeCompare(b)),
      ),
    );
    return {
      eventId: createHash("sha256").update(canonical).digest("hex"),
      transactionId: data.reference,
      reference: String(data.orderCode),
      paymentLinkId: data.paymentLinkId,
      accountNumber: data.accountNumber,
      amountVnd: data.amount,
      currency: data.currency,
      paid: data.code === "00",
      occurredAt: occurredAt.toISOString(),
    };
  }
  async getPaymentStatus(reference: string) {
    const data = z.object({ id: z.string().regex(/^[a-f0-9]{32}$/i), orderCode: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
      amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), status: z.enum(["PENDING", "CANCELLED", "UNDERPAID", "PAID", "EXPIRED", "PROCESSING", "FAILED"]) })
      .parse(await this.client.paymentRequests.get(Number(reference)));
    return {
      status: data.status,
      amountVnd: data.amount,
      paymentLinkId: data.id,
      reference: String(data.orderCode),
    };
  }

  /** Cancellation is checked against provider money/transactions, not a UI flag.
   * Signed late bank transfers still enter the durable reconciliation inbox. */
  async cancelUnpaidPayment(reference: string, amountVnd: number, paymentLinkId: string | null): Promise<boolean> {
    const projection = z.object({ id: z.string().regex(/^[a-f0-9]{32}$/i), orderCode: z.number().int().positive(), amount: z.number().int().positive(), amountPaid: z.number().int().nonnegative(), status: z.string(), transactions: z.array(z.unknown()) });
    const matches = (value: z.infer<typeof projection>) => String(value.orderCode) === reference && value.amount === amountVnd && (!paymentLinkId || value.id === paymentLinkId) && value.amountPaid === 0 && value.transactions.length === 0;
    const current = projection.parse(await this.client.paymentRequests.get(Number(reference)));
    if (!matches(current) || !["PENDING", "CANCELLED"].includes(current.status)) return false;
    if (current.status === "PENDING") {
      const cancelled = projection.parse(await this.client.paymentRequests.cancel(Number(reference), "Customer requested cash at counter"));
      if (!matches(cancelled) || cancelled.id !== current.id || cancelled.status !== "CANCELLED") return false;
    }
    const final = projection.parse(await this.client.paymentRequests.get(Number(reference)));
    return matches(final) && final.id === current.id && final.status === "CANCELLED";
  }
}
