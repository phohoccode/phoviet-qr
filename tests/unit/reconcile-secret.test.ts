import { afterEach, expect, it, vi } from "vitest";
import { verifyReconcileCronSecret } from "../../src/server/payments/service";

const secret = "TEST_ONLY_CRON_SECRET_NEVER_USE_IN_RUNTIME_123456";
const thrown = (run: () => void) => {
  try { run(); return null; } catch (error) { return error; }
};

afterEach(() => vi.unstubAllEnvs());

it("accepts only the configured Vercel Cron bearer secret", () => {
  vi.stubEnv("CRON_SECRET", secret);
  expect(() => verifyReconcileCronSecret(new Request("https://test.invalid/api/internal/payments/reconcile", {
    headers: { authorization: `Bearer ${secret}` },
  }))).not.toThrow();
  expect(thrown(() => verifyReconcileCronSecret(new Request("https://test.invalid/api/internal/payments/reconcile")))).toMatchObject({ code: "UNAUTHORIZED" });
  expect(thrown(() => verifyReconcileCronSecret(new Request("https://test.invalid/api/internal/payments/reconcile", {
    headers: { authorization: "Bearer wrong" },
  })))).toMatchObject({ code: "UNAUTHORIZED" });
});
