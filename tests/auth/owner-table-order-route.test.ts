import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ApiFault } from "../../src/server/security/api";

const mocks = vi.hoisted(() => ({
  requireOwner: vi.fn(),
  createOwnerDineInOrder: vi.fn(),
  flushOutbox: vi.fn(),
}));

vi.mock("@/server/security/owner", () => ({
  requireApiOwner: mocks.requireOwner,
}));

vi.mock("@/server/orders/owner-table-order", () => ({
  createOwnerDineInOrder: mocks.createOwnerDineInOrder,
}));

vi.mock("@/server/realtime/outbox-publisher", () => ({
  scheduleRealtimeOutboxFlush: mocks.flushOutbox,
}));

import { POST } from "../../src/app/api/owner/table-sessions/[id]/orders/route";

const origin = "http://localhost:3000";
const sessionId = "33333333-3333-4000-8000-333333333333";
const ownerContext = {
  authUserId: "11111111-1111-4000-8000-111111111111",
  storeId: "22222222-2222-4000-8000-222222222222",
};

function makeReq(
  path: string,
  body?: unknown,
  reqOrigin = origin,
) {
  return new NextRequest(`${origin}${path}`, {
    method: "POST",
    headers: {
      origin: reqOrigin,
      host: "localhost:3000",
      "content-type": "application/json",
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("POST /api/owner/table-sessions/[id]/orders", () => {
  beforeEach(() => {
    mocks.requireOwner.mockReset();
    mocks.createOwnerDineInOrder.mockReset();
    mocks.flushOutbox.mockReset();
  });

  it("blocks unauthenticated, cross-origin, query-string, and invalid payloads", async () => {
    mocks.requireOwner.mockRejectedValueOnce(new ApiFault("UNAUTHORIZED"));
    const unauth = await POST(
      makeReq(`/api/owner/table-sessions/${sessionId}/orders`, {}),
      { params: Promise.resolve({ id: sessionId }) },
    );
    expect(unauth.status).toBe(401);

    mocks.requireOwner.mockResolvedValue(ownerContext);
    const crossOrigin = await POST(
      makeReq(
        `/api/owner/table-sessions/${sessionId}/orders`,
        {},
        "https://evil.example",
      ),
      { params: Promise.resolve({ id: sessionId }) },
    );
    expect(crossOrigin.status).toBe(403);

    const withQuery = await POST(
      makeReq(`/api/owner/table-sessions/${sessionId}/orders?storeId=hack`, {}),
      { params: Promise.resolve({ id: sessionId }) },
    );
    expect(withQuery.status).toBe(400);

    const emptyItems = await POST(
      makeReq(`/api/owner/table-sessions/${sessionId}/orders`, {
        requestId: "44444444-4444-4000-8000-444444444444",
        fulfillmentMode: "kitchen",
        items: [],
      }),
      { params: Promise.resolve({ id: sessionId }) },
    );
    expect(emptyItems.status).toBe(400);

    const badMode = await POST(
      makeReq(`/api/owner/table-sessions/${sessionId}/orders`, {
        requestId: "44444444-4444-4000-8000-444444444444",
        fulfillmentMode: "free_override",
        items: [
          {
            menuItemId: "55555555-5555-4000-8000-555555555555",
            quantity: 1,
            optionIds: [],
          },
        ],
      }),
      { params: Promise.resolve({ id: sessionId }) },
    );
    expect(badMode.status).toBe(400);
    expect(mocks.createOwnerDineInOrder).not.toHaveBeenCalled();
  });

  it("delegates valid owner assisted dine-in order and schedules outbox flush", async () => {
    mocks.requireOwner.mockResolvedValueOnce(ownerContext);
    const fakeResult = {
      order: { id: "66666666-6666-4000-8000-666666666666", status: "completed" },
      bill: { totalVnd: 10000 },
    };
    mocks.createOwnerDineInOrder.mockResolvedValueOnce(fakeResult);

    const res = await POST(
      makeReq(`/api/owner/table-sessions/${sessionId}/orders`, {
        requestId: "44444444-4444-4000-8000-444444444444",
        fulfillmentMode: "served",
        items: [
          {
            menuItemId: "55555555-5555-4000-8000-555555555555",
            quantity: 2,
            optionIds: [],
            note: "Trà đá",
          },
        ],
        note: "Khách gọi thêm tại bàn",
      }),
      { params: Promise.resolve({ id: sessionId }) },
    );

    expect(res.status).toBe(201);
    expect(mocks.createOwnerDineInOrder).toHaveBeenCalledWith(
      ownerContext,
      sessionId,
      expect.objectContaining({
        requestId: "44444444-4444-4000-8000-444444444444",
        fulfillmentMode: "served",
        note: "Khách gọi thêm tại bàn",
      }),
    );
    expect(mocks.flushOutbox).toHaveBeenCalledOnce();
    const json = (await res.json()) as { data: unknown; error: null };
    expect(json).toEqual({ data: fakeResult, error: null });
  });
});
