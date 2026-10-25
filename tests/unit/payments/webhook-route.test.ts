import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ApiFault } from "../../../src/server/security/api";

const { receivePayosWebhook } = vi.hoisted(() => ({ receivePayosWebhook: vi.fn() }));
vi.mock("@/server/payments/service", () => ({ receivePayosWebhook }));

import { GET, POST } from "../../../src/app/api/webhooks/payments/[provider]/route";

const endpoint = "https://shop.example.invalid/api/webhooks/payments/payos";

beforeEach(() => receivePayosWebhook.mockReset());

describe("payOS webhook endpoint", () => {
  it("answers the provider reachability probe without creating payment evidence", async () => {
    const response = await POST(new NextRequest(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: "00",
        desc: "success",
        data: { orderCode: 123, amount: 3000, description: "VQRIO123" },
      }),
    }), { params: Promise.resolve({ provider: "payos" }) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ code: "00", desc: "success" });
    expect(receivePayosWebhook).not.toHaveBeenCalled();
  });

  it("keeps the health check limited to payOS", async () => {
    const response = await GET(new NextRequest("https://shop.example.invalid/api/webhooks/payments/sepay"), {
      params: Promise.resolve({ provider: "sepay" }),
    });
    expect(response.status).toBe(404);
  });

  it("still rejects an invalid real webhook payload", async () => {
    receivePayosWebhook.mockRejectedValueOnce(new ApiFault("VALIDATION_ERROR"));
    const response = await POST(new NextRequest(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "99", data: null }),
    }), { params: Promise.resolve({ provider: "payos" }) });

    expect(response.status).toBe(400);
    expect(receivePayosWebhook).toHaveBeenCalledTimes(1);
  });
});
