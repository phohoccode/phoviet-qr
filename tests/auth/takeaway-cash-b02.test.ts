import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { ApiFault } from "@/server/security/api";

const state = vi.hoisted(() => ({ owner: vi.fn(), confirm: vi.fn(), request: vi.fn() }));
vi.mock("@/server/security/owner", () => ({ requireApiOwner: state.owner }));
vi.mock("@/server/payments/takeaway-cash", () => ({ confirmTakeawayCash: state.confirm, requestTakeawayCash: state.request }));
import { POST as confirm } from "@/app/api/owner/orders/[id]/confirm-cash-payment/route";
import { POST as request } from "@/app/api/public/orders/[id]/request-cash-payment/route";

const id = randomUUID(), params = () => ({ params: Promise.resolve({ id }) });
const http = (body: unknown, extra: Record<string, string> = {}) => new NextRequest("http://localhost/api/order", { method: "POST", headers: { origin: "http://localhost", "content-type": "application/json", ...extra }, body: JSON.stringify(body) });
beforeEach(() => {
  vi.stubEnv("APP_ORIGIN", "http://localhost"); vi.clearAllMocks();
  state.owner.mockResolvedValue({ storeId: randomUUID(), authUserId: randomUUID() });
  state.confirm.mockResolvedValue({ id }); state.request.mockResolvedValue({ id });
});
it("owner-only confirmation rejects unauthenticated guest before invoking domain writes", async () => {
  state.owner.mockRejectedValue(new ApiFault("UNAUTHORIZED"));
  expect((await confirm(http({ requestId: randomUUID(), receivedConfirmed: true }), params())).status).toBe(401);
  expect(state.confirm).not.toHaveBeenCalled();
});
it("rejects cross-site Origin and spoofed authority/amount/paid without invoking domain", async () => {
  const valid = { requestId: randomUUID(), receivedConfirmed: true };
  expect((await confirm(http(valid, { origin: "https://attacker.invalid" }), params())).status).toBe(403);
  for (const extra of [{ amountVnd: 1 }, { paid: true }, { storeId: randomUUID() }, { receivedConfirmed: false }]) expect((await confirm(http({ ...valid, ...extra }), params())).status).toBe(400);
  expect(state.confirm).not.toHaveBeenCalled();
});
it("passes validated owner context and stable request key, with private/no-store response", async () => {
  const input = { requestId: randomUUID(), receivedConfirmed: true };
  const response = await confirm(http(input), params());
  expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(state.confirm).toHaveBeenCalledWith(id, input, await state.owner.mock.results[0].value);
});
it("guest cash request requires existing browser cookie and cannot accept a paid field", async () => {
  const input = { requestId: randomUUID() };
  expect((await request(http(input), params())).status).toBe(401);
  const cookie = "qr_guest=" + "a".repeat(43);
  expect((await request(http({ ...input, paid: true }, { cookie }), params())).status).toBe(400);
  expect(state.request).not.toHaveBeenCalled();
  expect((await request(http(input, { cookie }), params())).status).toBe(200);
  expect(state.request).toHaveBeenCalledWith(id, input, expect.objectContaining({ isNew: false }));
});
