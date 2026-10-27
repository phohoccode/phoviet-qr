import { beforeEach, expect, it, vi } from "vitest";
import { verifyInternalBearerSecret } from "../../src/server/security/internal-auth";

const request = (authorization?: string) => new Request("https://test.invalid/internal", {
  headers: authorization ? { authorization } : undefined,
});

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "TEST_ONLY_CRON_SECRET_NEVER_USE_IN_RUNTIME_123456");
  vi.stubEnv("PAYMENT_RECONCILE_SECRET", "TEST_ONLY_RECONCILE_SECRET_NEVER_USE_123456");
});

it("accepts only the configured Bearer secret for its selected scope", () => {
  expect(() => verifyInternalBearerSecret(request("Bearer TEST_ONLY_CRON_SECRET_NEVER_USE_IN_RUNTIME_123456"), "CRON_SECRET")).not.toThrow();
  expect(() => verifyInternalBearerSecret(request("Bearer TEST_ONLY_RECONCILE_SECRET_NEVER_USE_123456"), "PAYMENT_RECONCILE_SECRET")).not.toThrow();
});

it("rejects missing, wrong, or short credentials", () => {
  expect(() => verifyInternalBearerSecret(request(), "CRON_SECRET")).toThrow();
  expect(() => verifyInternalBearerSecret(request("Bearer wrong"), "CRON_SECRET")).toThrow();
  vi.stubEnv("CRON_SECRET", "short");
  expect(() => verifyInternalBearerSecret(request("Bearer short"), "CRON_SECRET")).toThrow();
});
