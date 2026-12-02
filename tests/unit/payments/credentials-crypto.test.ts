import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  maskAccountNumber,
  maskClientId,
  openPaymentSecrets,
  sealPaymentSecrets,
} from "../../../src/server/payments/credentials-crypto";

const storeA = "c0200000-0000-4000-8000-000000000001";
const storeB = "c0200000-0000-4000-8000-000000000002";

function makeKeyBase64() {
  return randomBytes(32).toString("base64");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("store payment credentials AES-256-GCM crypto", () => {
  it("seals and opens secrets with dedicated PAYMENT_CREDENTIALS_ENCRYPTION_KEYS", () => {
    vi.stubEnv(
      "PAYMENT_CREDENTIALS_ENCRYPTION_KEYS",
      JSON.stringify({ v1: makeKeyBase64() }),
    );
    vi.stubEnv("PAYMENT_CREDENTIALS_ACTIVE_KEY_ID", "v1");

    const { keyId, artifact } = sealPaymentSecrets(storeA, {
      apiKey: "secret-api-key-a",
      checksumKey: "secret-checksum-key-a",
    });

    expect(keyId).toBe("pay:v1");
    expect(JSON.stringify(artifact)).not.toContain("secret-api-key-a");
    expect(JSON.stringify(artifact)).not.toContain("secret-checksum-key-a");

    const opened = openPaymentSecrets(storeA, artifact, keyId);
    expect(opened).toEqual({
      apiKey: "secret-api-key-a",
      checksumKey: "secret-checksum-key-a",
    });
  });

  it("binds ciphertext to storeId AAD and rejects tampering", () => {
    vi.stubEnv(
      "PAYMENT_CREDENTIALS_ENCRYPTION_KEYS",
      JSON.stringify({ v1: makeKeyBase64() }),
    );

    const { keyId, artifact } = sealPaymentSecrets(storeA, {
      apiKey: "api-a",
      checksumKey: "chk-a",
    });

    // Cross-store ciphertext replay must fail
    expect(() => openPaymentSecrets(storeB, artifact, keyId)).toThrow();

    // Tampered tag/ciphertext must fail
    const badTag = Buffer.from(artifact.tag, "base64");
    badTag[0] ^= 0xff;
    expect(() =>
      openPaymentSecrets(storeA, { ...artifact, tag: badTag.toString("base64") }, keyId),
    ).toThrow();
  });

  it("derives from TABLE_SESSION_ENCRYPTION_KEYS when dedicated keyring is absent and stays readable after migration", () => {
    const tsKey = makeKeyBase64();
    vi.stubEnv("PAYMENT_CREDENTIALS_ENCRYPTION_KEYS", "");
    vi.stubEnv("TABLE_SESSION_ENCRYPTION_KEYS", JSON.stringify({ v1: tsKey }));
    vi.stubEnv("TABLE_SESSION_ACTIVE_KEY_ID", "v1");

    const sealedLegacy = sealPaymentSecrets(storeA, {
      apiKey: "legacy-api",
      checksumKey: "legacy-chk",
    });
    expect(sealedLegacy.keyId).toBe("ts:v1");
    expect(openPaymentSecrets(storeA, sealedLegacy.artifact, sealedLegacy.keyId)).toEqual({
      apiKey: "legacy-api",
      checksumKey: "legacy-chk",
    });

    // After enabling dedicated PAYMENT_CREDENTIALS_ENCRYPTION_KEYS, new writes use pay:v1 while old ts:v1 rows still open
    vi.stubEnv(
      "PAYMENT_CREDENTIALS_ENCRYPTION_KEYS",
      JSON.stringify({ v1: makeKeyBase64() }),
    );
    const sealedNew = sealPaymentSecrets(storeB, {
      apiKey: "new-api",
      checksumKey: "new-chk",
    });
    expect(sealedNew.keyId).toBe("pay:v1");
    expect(openPaymentSecrets(storeA, sealedLegacy.artifact, sealedLegacy.keyId).apiKey).toBe("legacy-api");
    expect(openPaymentSecrets(storeB, sealedNew.artifact, sealedNew.keyId).apiKey).toBe("new-api");
  });

  it("fails closed when no valid encryption keyring is configured", () => {
    vi.stubEnv("PAYMENT_CREDENTIALS_ENCRYPTION_KEYS", "");
    vi.stubEnv("TABLE_SESSION_ENCRYPTION_KEYS", "");

    expect(() =>
      sealPaymentSecrets(storeA, { apiKey: "a", checksumKey: "b" }),
    ).toThrow();
  });

  it("masks account numbers and client IDs safely for admin display", () => {
    expect(maskAccountNumber("19036868681234")).toBe("••••••1234");
    expect(maskAccountNumber("1234")).toBe("••••");
    expect(maskClientId("abc123456789xyz9")).toBe("abc1••••xyz9");
    expect(maskClientId("short")).toBe("sh••••");
  });
});
