import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { z } from "zod";
import { ApiFault } from "@/server/security/api";

const encryptedArtifactSchema = z.strictObject({
  iv: z.string(),
  tag: z.string(),
  ciphertext: z.string(),
});

export type EncryptedPaymentSecretsArtifact = z.infer<
  typeof encryptedArtifactSchema
>;

const payosSecretPayloadSchema = z.strictObject({
  apiKey: z.string().trim().min(1).max(512),
  checksumKey: z.string().trim().min(1).max(512),
});

export type PayosSecretPayload = z.infer<typeof payosSecretPayloadSchema>;

const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;

function readRingKey(rawRing: string | undefined, keyId: string): Buffer {
  if (!rawRing || !KEY_ID_PATTERN.test(keyId)) {
    throw new Error("Missing or invalid keyring");
  }
  const ring = JSON.parse(rawRing) as Record<string, unknown>;
  const encoded = ring?.[keyId];
  if (typeof encoded !== "string") {
    throw new Error("Key ID not found in keyring");
  }
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length !== 32 || bytes.toString("base64") !== encoded) {
    throw new Error("Key must be 32-byte canonical base64");
  }
  return bytes;
}

function deriveFromTableSessionKey(baseKey: Buffer): Buffer {
  return Buffer.from(
    hkdfSync(
      "sha256",
      baseKey,
      Buffer.from("phoviet-payment-credentials"),
      Buffer.from("aes-256-gcm-v1"),
      32,
    ),
  );
}

export function resolveActivePaymentEncryptionKey(): {
  keyId: string;
  key: Buffer;
} {
  const dedicatedRaw = process.env.PAYMENT_CREDENTIALS_ENCRYPTION_KEYS?.trim();
  if (dedicatedRaw) {
    try {
      const id = process.env.PAYMENT_CREDENTIALS_ACTIVE_KEY_ID ?? "v1";
      const key = readRingKey(dedicatedRaw, id);
      return { keyId: `pay:${id}`, key };
    } catch {
      throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
    }
  }

  const fallbackRaw = process.env.TABLE_SESSION_ENCRYPTION_KEYS?.trim();
  if (fallbackRaw) {
    try {
      const id = process.env.TABLE_SESSION_ACTIVE_KEY_ID ?? "v1";
      const baseKey = readRingKey(fallbackRaw, id);
      return { keyId: `ts:${id}`, key: deriveFromTableSessionKey(baseKey) };
    } catch {
      throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
    }
  }

  throw new ApiFault("PAYMENT_PROVIDER_UNAVAILABLE");
}

function resolvePaymentEncryptionKeyById(taggedKeyId: string): Buffer {
  const colonIdx = taggedKeyId.indexOf(":");
  if (colonIdx <= 0) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  const prefix = taggedKeyId.slice(0, colonIdx);
  const rawId = taggedKeyId.slice(colonIdx + 1);
  try {
    if (prefix === "pay") {
      return readRingKey(process.env.PAYMENT_CREDENTIALS_ENCRYPTION_KEYS, rawId);
    }
    if (prefix === "ts") {
      const baseKey = readRingKey(
        process.env.TABLE_SESSION_ENCRYPTION_KEYS,
        rawId,
      );
      return deriveFromTableSessionKey(baseKey);
    }
  } catch {
    throw new ApiFault("INTERNAL_ERROR");
  }
  throw new ApiFault("INTERNAL_ERROR");
}

export function paymentCredentialsAad(storeId: string): string {
  return JSON.stringify(["store-payment-config", 1, storeId, "payos"]);
}

export function sealPaymentSecrets(
  storeId: string,
  secrets: PayosSecretPayload,
): { keyId: string; artifact: EncryptedPaymentSecretsArtifact } {
  const parsed = payosSecretPayloadSchema.safeParse(secrets);
  if (!parsed.success) {
    throw new ApiFault("VALIDATION_ERROR");
  }
  const { keyId, key } = resolveActivePaymentEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(paymentCredentialsAad(storeId)));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(parsed.data), "utf8"),
    cipher.final(),
  ]);
  return {
    keyId,
    artifact: {
      iv: iv.toString("base64"),
      tag: cipher.getAuthTag().toString("base64"),
      ciphertext: ciphertext.toString("base64"),
    },
  };
}

export function openPaymentSecrets(
  storeId: string,
  value: unknown,
  taggedKeyId: string,
): PayosSecretPayload {
  try {
    const artifact = encryptedArtifactSchema.parse(value);
    const iv = Buffer.from(artifact.iv, "base64");
    const tag = Buffer.from(artifact.tag, "base64");
    const ciphertext = Buffer.from(artifact.ciphertext, "base64");
    if (
      iv.length !== 12 ||
      tag.length !== 16 ||
      iv.toString("base64") !== artifact.iv ||
      tag.toString("base64") !== artifact.tag ||
      ciphertext.toString("base64") !== artifact.ciphertext
    ) {
      throw new Error("Invalid encrypted payment secrets envelope");
    }
    const key = resolvePaymentEncryptionKeyById(taggedKeyId);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(paymentCredentialsAad(storeId)));
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
    return payosSecretPayloadSchema.parse(JSON.parse(plaintext));
  } catch (error) {
    if (error instanceof ApiFault) throw error;
    throw new ApiFault("INTERNAL_ERROR");
  }
}

export function maskAccountNumber(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 4) return "••••";
  return `${"•".repeat(Math.min(6, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

export function maskClientId(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 6) return `${trimmed.slice(0, 2)}••••`;
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}
