import { randomBytes } from "node:crypto";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { decryptPickup, encryptPickup, newPickupCode, pickupCommandFingerprint, pickupKeys, pickupVerifier } from "../../src/server/pickup/crypto";
import { completeOrderInput } from "../../src/lib/validations/owner-orders";
import { pinVerifier } from "../../src/server/table-sessions/pin-crypto";
import { matchesOwnerTakeawayQuickPin } from "../../src/server/pickup/quick-pin";
vi.mock("node:crypto", async importOriginal => ({ ...await importOriginal<typeof import("node:crypto")>(), randomInt: () => 42 }));
const store = "00000000-0000-4000-8000-000000000001", order = "00000000-0000-4000-8000-000000000002";
beforeEach(() => {
  vi.stubEnv("PICKUP_ENCRYPTION_KEYS", JSON.stringify({ v1: randomBytes(32).toString("base64") }));
  vi.stubEnv("PICKUP_HMAC_KEYS", JSON.stringify({ v1: randomBytes(32).toString("base64") }));
  vi.stubEnv("PICKUP_ACTIVE_ENCRYPTION_KEY_ID", "v1"); vi.stubEnv("PICKUP_ACTIVE_HMAC_KEY_ID", "v1");
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN_ENABLED", "false"); vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN", "");
});
afterEach(() => vi.unstubAllEnvs());
it("CSPRNG integer is padded into exactly six ASCII digits; strict wire validation retains zeros", () => {
  expect(newPickupCode()).toBe("000042");
  const cmd = { requestId: order, expectedVersion: 1, type: "takeaway", pickupCode: "000042" };
  expect(completeOrderInput.parse(cmd)).toEqual(cmd);
  for (const pickupCode of [42, "12345", "1234567", "１２３４５６", "١٢٣٤٥٦", " 123456", "123456\n", null, undefined])
    expect(completeOrderInput.safeParse({ ...cmd, pickupCode }).success).toBe(false);
});
it("HMAC verifier binds order/store; command fingerprint binds actor, key, version and code", () => {
  const proof = pickupVerifier("000042", store, order, "v1");
  expect(proof).toMatch(/^[a-f0-9]{64}$/);
  expect(pickupVerifier("000042", store, order, "v1")).toBe(proof);
  expect(pickupVerifier("000042", order, store, "v1")).not.toBe(proof);
  const fp = (code = "000042", owner = store, request = order, version = 1) => pickupCommandFingerprint(code, store, owner, order, request, version, "v1");
  expect(fp()).not.toBe(proof);
  for (const value of [fp("000043"), fp("000042", order), fp("000042", store, store), fp("000042", store, order, 2)]) expect(value).not.toBe(fp());
});
it("a table PIN proof cannot authorize pickup, even with identical numeric text, key bytes and IDs", () => {
  // Deliberately reuse TEST ONLY bytes to verify cryptographic domain separation.
  vi.stubEnv("TABLE_PIN_HMAC_KEYS", process.env.PICKUP_HMAC_KEYS!);
  expect(pinVerifier("000042", store, order, 1, "v1")).not.toBe(pickupVerifier("000042", store, order, "v1"));
});
it("AEAD recovery is stable plaintext with fresh nonces; tamper, context swap, missing keys fail closed", () => {
  const first = encryptPickup("000042", store, order, "v1"), second = encryptPickup("000042", store, order, "v1");
  expect(first).not.toEqual(second);
  expect(decryptPickup(first, store, order, "v1")).toBe("000042");
  for (const value of [{ ...first, tag: randomBytes(16).toString("base64") }, { ...first, ciphertext: "broken" }, { ...first, code: "000042" }])
    expect(() => decryptPickup(value, store, order, "v1")).toThrow();
  expect(() => decryptPickup(first, order, store, "v1")).toThrow();
  vi.stubEnv("PICKUP_ENCRYPTION_KEYS", "{}");
  expect(() => decryptPickup(first, store, order, "v1")).toThrow();
});
it("missing, malformed, noncanonical or shared active key bytes are rejected", () => {
  expect(pickupKeys()).toEqual({ encryptionKeyId: "v1", hmacKeyId: "v1" });
  vi.stubEnv("PICKUP_HMAC_KEYS", process.env.PICKUP_ENCRYPTION_KEYS!);
  expect(() => pickupKeys()).toThrow();
  for (const value of ["", "not json", '{}', '{"v1":"short"}']) {
    vi.stubEnv("PICKUP_HMAC_KEYS", value); expect(() => pickupKeys()).toThrow();
  }
});
it("owner takeaway quick PIN is opt-in, six ASCII digits, server-only and fail-closed", () => {
  expect(matchesOwnerTakeawayQuickPin("001234")).toBe(false);
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN_ENABLED", "true");
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN", "001234");
  expect(matchesOwnerTakeawayQuickPin("001234")).toBe(true);
  expect(matchesOwnerTakeawayQuickPin("001235")).toBe(false);
  expect(matchesOwnerTakeawayQuickPin("1234")).toBe(false);
  for (const value of ["", "12345", "1234567", " 001234", "001234\n", "１２３４５６", "abcdef"]) {
    vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN", value);
    expect(matchesOwnerTakeawayQuickPin(value)).toBe(false);
  }
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN", undefined);
  expect(matchesOwnerTakeawayQuickPin("001234")).toBe(false);
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN", "001234");
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN_ENABLED", undefined);
  expect(matchesOwnerTakeawayQuickPin("001234")).toBe(false);
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN_ENABLED", "false");
  expect(matchesOwnerTakeawayQuickPin("001234")).toBe(false);
});
it("wire input cannot request an owner-PIN bypass or inject a store/owner context", () => {
  const command = { requestId: order, expectedVersion: 1, type: "takeaway", pickupCode: "000042" };
  for (const extra of [{ ownerQuickPinVerified: true }, { storeId: store }, { ownerId: store }, { paid: true }, { ready: true }])
    expect(completeOrderInput.safeParse({ ...command, ...extra }).success).toBe(false);
});
it("invalid opt-in emits only an allowlisted warning without secret values or parsed ENV errors", async () => {
  vi.resetModules();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN_ENABLED", "true");
  const invalid = "INVALID_TEST_ONLY_" + randomBytes(10).toString("hex");
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN", invalid);
  try {
    const { getOwnerTakeawayQuickPin } = await import("../../src/lib/env/server");
    expect(getOwnerTakeawayQuickPin()).toBeNull();
    expect(getOwnerTakeawayQuickPin()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    const output = JSON.stringify(warn.mock.calls);
    expect(output.includes(invalid)).toBe(false);
    expect(output.includes("pickup.quick_pin_config_invalid")).toBe(true);
    vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN_ENABLED", "TRUE");
    expect(getOwnerTakeawayQuickPin()).toBeNull();
  } finally { warn.mockRestore(); }
});
