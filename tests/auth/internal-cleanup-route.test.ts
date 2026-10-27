import { beforeEach, expect, it, vi } from "vitest";

const cleanup = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock("@/server/menu/storage", () => ({ cleanupMenuImages: cleanup.run }));

import { GET, POST } from "@/app/api/internal/menu-images/cleanup/route";

const cron = "TEST_ONLY_CRON_SECRET_NEVER_USE_IN_RUNTIME_123456";
const manual = "TEST_ONLY_RECONCILE_SECRET_NEVER_USE_123456";
const request = (method: "GET" | "POST", authorization?: string) =>
  new Request("https://test.invalid/api/internal/menu-images/cleanup", {
    method,
    headers: authorization ? { authorization } : undefined,
  });

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", cron);
  vi.stubEnv("PAYMENT_RECONCILE_SECRET", manual);
  cleanup.run.mockReset().mockResolvedValue({ removed: 2, pending: 1 });
});

it("keeps the cron cleanup response and bounded batch behavior", async () => {
  const response = await GET(request("GET", `Bearer ${cron}`));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: { removed: 2, pending: 1 }, error: null });
  expect(cleanup.run).toHaveBeenCalledTimes(1);
});

it("keeps manual auth and unauthorized status behavior", async () => {
  const response = await POST(request("POST", `Bearer ${manual}`));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: { removed: 2, pending: 1 }, error: null });
  expect((await GET(request("GET"))).status).toBe(401);
});
