import "server-only";
import { ApiFault } from "@/server/security/api";
import { traceEvent } from "@/server/security/trace";
import type { AdminStorePayosConfigSummary } from "@/types/contracts/admin";
import { paymentDatabase } from "./database";
import {
  isValidPaymentReturnOrigin,
  listPaymentConfigs,
  paymentConfigForStore,
  payosChannelMeta,
  payosStoreConfigSchema,
  type PayosStoreConfig,
} from "./payos";
import {
  maskAccountNumber,
  maskClientId,
  openPaymentSecrets,
  sealPaymentSecrets,
} from "./credentials-crypto";

export interface StorePaymentConfigDbRow {
  store_id: string;
  provider: string;
  client_id: string;
  channel_hash: string;
  account_number: string;
  return_origin: string;
  encrypted_secrets: unknown;
  encryption_key_id: string;
  enabled: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertStorePayosConfigInput {
  clientId?: string;
  apiKey?: string;
  checksumKey?: string;
  accountNumber?: string;
  returnOrigin?: string;
  enabled?: boolean;
}

export function resolveDefaultPaymentReturnOrigin(): string | null {
  for (const candidate of [
    process.env.PAYMENT_RETURN_ORIGIN,
    process.env.APP_ORIGIN,
    process.env.APP_BASE_URL,
  ]) {
    const trimmed = candidate?.trim();
    if (trimmed && isValidPaymentReturnOrigin(trimmed)) {
      return trimmed;
    }
  }
  return null;
}

function hydrateDbRowToPayosConfig(
  row: StorePaymentConfigDbRow,
): PayosStoreConfig {
  const secrets = openPaymentSecrets(
    row.store_id,
    row.encrypted_secrets,
    row.encryption_key_id,
  );
  const parsed = payosStoreConfigSchema.safeParse({
    PAYOS_STORE_ID: row.store_id,
    PAYOS_CLIENT_ID: row.client_id,
    PAYOS_API_KEY: secrets.apiKey,
    PAYOS_CHECKSUM_KEY: secrets.checksumKey,
    PAYOS_ACCOUNT_NUMBER: row.account_number,
    PAYMENT_RETURN_ORIGIN: row.return_origin,
  });
  if (!parsed.success) {
    throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
  }
  return parsed.data;
}

async function fetchDbRowByStoreId(
  storeId: string,
): Promise<StorePaymentConfigDbRow | null> {
  const { data, error } = await paymentDatabase()
    .from("store_payment_configs")
    .select(
      "store_id, provider, client_id, channel_hash, account_number, return_origin, encrypted_secrets, encryption_key_id, enabled, updated_by, created_at, updated_at",
    )
    .eq("store_id", storeId)
    .eq("provider", "payos")
    .maybeSingle<StorePaymentConfigDbRow>();
  if (error) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  return data ?? null;
}

async function fetchAllDbRows(
  storeIds?: string[],
): Promise<StorePaymentConfigDbRow[]> {
  let query = paymentDatabase()
    .from("store_payment_configs")
    .select(
      "store_id, provider, client_id, channel_hash, account_number, return_origin, encrypted_secrets, encryption_key_id, enabled, updated_by, created_at, updated_at",
    )
    .eq("provider", "payos");
  if (storeIds && storeIds.length > 0) {
    query = query.in("store_id", storeIds);
  }
  const { data, error } = await query.returns<StorePaymentConfigDbRow[]>();
  if (error) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  return data ?? [];
}

/**
 * Resolves active PayOS config for a specific store:
 * 1. DB vault row (if present): enabled -> decrypted PayosStoreConfig; disabled -> fail closed.
 * 2. Environment fallback (`PAYOS_STORE_CONFIGS_JSON` / `PAYOS_*`).
 */
export async function resolvePaymentConfigForStore(
  storeId: string,
): Promise<PayosStoreConfig> {
  const dbRow = await fetchDbRowByStoreId(storeId);
  if (dbRow) {
    if (!dbRow.enabled) {
      throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
    }
    return hydrateDbRowToPayosConfig(dbRow);
  }
  return paymentConfigForStore(storeId);
}

function tryHydrateDbRowToPayosConfig(
  row: StorePaymentConfigDbRow,
): PayosStoreConfig | null {
  try {
    return hydrateDbRowToPayosConfig(row);
  } catch {
    traceEvent("payment.reconcile_failed");
    return null;
  }
}

async function fetchDbRowsByAccountNumber(
  accountNumber: string,
): Promise<StorePaymentConfigDbRow[]> {
  const { data, error } = await paymentDatabase()
    .from("store_payment_configs")
    .select(
      "store_id, provider, client_id, channel_hash, account_number, return_origin, encrypted_secrets, encryption_key_id, enabled, updated_by, created_at, updated_at",
    )
    .eq("provider", "payos")
    .eq("enabled", true)
    .eq("account_number", accountNumber)
    .returns<StorePaymentConfigDbRow[]>();
  if (error) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  return data ?? [];
}

/**
 * Resolves all active PayOS channels across DB vault and `.env` fallback.
 * Enabled DB rows override `.env` entries for the same store; disabled DB rows suppress `.env` for that store.
 * Isolates decryption/config faults per store so one broken store never breaks other active stores.
 */
export async function resolveAllPaymentConfigs(): Promise<PayosStoreConfig[]> {
  const byStore = new Map<string, PayosStoreConfig>();
  let envError: unknown = null;
  try {
    for (const envCfg of listPaymentConfigs()) {
      byStore.set(envCfg.PAYOS_STORE_ID, envCfg);
    }
  } catch (error) {
    envError = error;
    traceEvent("payment.reconcile_failed");
  }

  const dbRows = await fetchAllDbRows();
  for (const row of dbRows) {
    if (!row.enabled) {
      byStore.delete(row.store_id);
      continue;
    }
    const hydrated = tryHydrateDbRowToPayosConfig(row);
    if (hydrated) {
      byStore.set(row.store_id, hydrated);
    } else {
      byStore.delete(row.store_id);
    }
  }

  if (byStore.size === 0 && envError) {
    throw envError;
  }
  return Array.from(byStore.values());
}

/**
 * Fast indexed lookup for PayOS webhook verification using `idx_store_payment_configs_account_enabled`.
 * Avoids decrypting unrelated stores on the hot webhook path.
 */
export async function resolvePaymentConfigsForWebhook(
  accountNumber: string | null,
): Promise<{ candidates: PayosStoreConfig[]; exhaustedAll: boolean }> {
  const trimmedAccount = accountNumber?.trim() || null;
  if (!trimmedAccount) {
    return { candidates: await resolveAllPaymentConfigs(), exhaustedAll: true };
  }

  const byStore = new Map<string, PayosStoreConfig>();
  const dbRows = await fetchDbRowsByAccountNumber(trimmedAccount);
  const dbStoreIds = new Set(dbRows.map((r) => r.store_id));

  for (const row of dbRows) {
    const hydrated = tryHydrateDbRowToPayosConfig(row);
    if (hydrated) {
      byStore.set(row.store_id, hydrated);
    }
  }

  try {
    for (const envCfg of listPaymentConfigs()) {
      if (
        envCfg.PAYOS_ACCOUNT_NUMBER === trimmedAccount &&
        !dbStoreIds.has(envCfg.PAYOS_STORE_ID)
      ) {
        byStore.set(envCfg.PAYOS_STORE_ID, envCfg);
      }
    }
  } catch {
    traceEvent("payment.reconcile_failed");
  }

  if (byStore.size > 0) {
    return { candidates: Array.from(byStore.values()), exhaustedAll: false };
  }

  return { candidates: await resolveAllPaymentConfigs(), exhaustedAll: true };
}

function buildSummaryForStore(
  dbRow: StorePaymentConfigDbRow | undefined,
  envCfg: PayosStoreConfig | undefined,
): AdminStorePayosConfigSummary {
  if (dbRow) {
    return {
      configured: dbRow.enabled,
      source: "database",
      enabled: dbRow.enabled,
      clientIdMasked: maskClientId(dbRow.client_id),
      accountNumberMasked: maskAccountNumber(dbRow.account_number),
      returnOrigin: dbRow.return_origin,
      updatedAt: dbRow.updated_at,
      hasDbRecord: true,
    };
  }
  if (envCfg) {
    return {
      configured: true,
      source: "env",
      enabled: true,
      clientIdMasked: maskClientId(envCfg.PAYOS_CLIENT_ID),
      accountNumberMasked: maskAccountNumber(envCfg.PAYOS_ACCOUNT_NUMBER),
      returnOrigin: envCfg.PAYMENT_RETURN_ORIGIN,
      updatedAt: null,
      hasDbRecord: false,
    };
  }
  return {
    configured: false,
    source: "none",
    enabled: false,
    clientIdMasked: null,
    accountNumberMasked: null,
    returnOrigin: null,
    updatedAt: null,
    hasDbRecord: false,
  };
}

export async function getStorePayosSummaryMap(
  storeIds: string[],
): Promise<Map<string, AdminStorePayosConfigSummary>> {
  const envByStore = new Map<string, PayosStoreConfig>();
  try {
    for (const cfg of listPaymentConfigs()) {
      envByStore.set(cfg.PAYOS_STORE_ID, cfg);
    }
  } catch {
    // Malformed env fallback never breaks Admin overview rendering
  }

  const dbRows = storeIds.length > 0 ? await fetchAllDbRows(storeIds) : [];
  const dbByStore = new Map(dbRows.map((row) => [row.store_id, row]));

  const summaryMap = new Map<string, AdminStorePayosConfigSummary>();
  for (const storeId of storeIds) {
    summaryMap.set(
      storeId,
      buildSummaryForStore(dbByStore.get(storeId), envByStore.get(storeId)),
    );
  }
  return summaryMap;
}

export async function upsertStorePayosConfig(
  storeId: string,
  input: UpsertStorePayosConfigInput,
  adminUserId: string,
): Promise<AdminStorePayosConfigSummary> {
  const existing = await fetchDbRowByStoreId(storeId);
  const clientId = input.clientId?.trim() || existing?.client_id || "";
  const accountNumber =
    input.accountNumber?.trim() || existing?.account_number || "";
  let apiKey = input.apiKey?.trim() || "";
  let checksumKey = input.checksumKey?.trim() || "";

  if (existing && (!apiKey || !checksumKey)) {
    const existingSecrets = openPaymentSecrets(
      existing.store_id,
      existing.encrypted_secrets,
      existing.encryption_key_id,
    );
    if (!apiKey) apiKey = existingSecrets.apiKey;
    if (!checksumKey) checksumKey = existingSecrets.checksumKey;
  }

  if (!clientId || !accountNumber || !apiKey || !checksumKey) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  const returnOrigin =
    input.returnOrigin?.trim() ||
    existing?.return_origin ||
    resolveDefaultPaymentReturnOrigin() ||
    "";

  const validated = payosStoreConfigSchema.safeParse({
    PAYOS_STORE_ID: storeId,
    PAYOS_CLIENT_ID: clientId,
    PAYOS_API_KEY: apiKey,
    PAYOS_CHECKSUM_KEY: checksumKey,
    PAYOS_ACCOUNT_NUMBER: accountNumber,
    PAYMENT_RETURN_ORIGIN: returnOrigin,
  });
  if (!validated.success) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  const { keyId, artifact } = sealPaymentSecrets(storeId, {
    apiKey: validated.data.PAYOS_API_KEY,
    checksumKey: validated.data.PAYOS_CHECKSUM_KEY,
  });
  const meta = payosChannelMeta(validated.data);
  const enabled = input.enabled ?? existing?.enabled ?? true;

  const { data, error } = await paymentDatabase()
    .from("store_payment_configs")
    .upsert(
      {
        store_id: storeId,
        provider: "payos",
        client_id: validated.data.PAYOS_CLIENT_ID,
        channel_hash: meta.channelHash,
        account_number: validated.data.PAYOS_ACCOUNT_NUMBER,
        return_origin: validated.data.PAYMENT_RETURN_ORIGIN,
        encrypted_secrets: artifact,
        encryption_key_id: keyId,
        enabled,
        updated_by: adminUserId,
      },
      { onConflict: "store_id" },
    )
    .select(
      "store_id, provider, client_id, channel_hash, account_number, return_origin, encrypted_secrets, encryption_key_id, enabled, updated_by, created_at, updated_at",
    )
    .single<StorePaymentConfigDbRow>();

  if (error || !data) {
    throw new ApiFault("INTERNAL_ERROR");
  }

  return buildSummaryForStore(data, undefined);
}

export async function deleteStorePayosConfig(storeId: string): Promise<void> {
  const { error } = await paymentDatabase()
    .from("store_payment_configs")
    .delete()
    .eq("store_id", storeId)
    .eq("provider", "payos");
  if (error) {
    throw new ApiFault("INTERNAL_ERROR");
  }
}
