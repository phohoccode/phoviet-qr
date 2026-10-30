import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ get: vi.fn(), cancel: vi.fn() }));
vi.mock("@payos/node", () => ({ PayOS: class { paymentRequests = state; } }));
import { PayosGateway } from "@/server/payments/payos";
const link = "a".repeat(32);
const pending = { id: link, orderCode: 1234567890123, amount: 50000, amountPaid: 0, status: "PENDING", transactions: [] };
beforeEach(() => {
  vi.clearAllMocks();
  for (const [key, value] of Object.entries({ PAYOS_STORE_ID: "11111111-1111-4111-8111-111111111111", PAYOS_CLIENT_ID: "TEST_ONLY", PAYOS_API_KEY: "TEST_ONLY", PAYOS_CHECKSUM_KEY: "TEST_ONLY", PAYOS_ACCOUNT_NUMBER: "12345678", PAYMENT_RETURN_ORIGIN: "https://test.invalid" })) vi.stubEnv(key, value);
});
it("checks original, cancellation result and final zero-money state against link/reference/amount", async () => {
  state.get.mockResolvedValueOnce(pending).mockResolvedValueOnce({ ...pending, status: "CANCELLED" });
  state.cancel.mockResolvedValue({ ...pending, status: "CANCELLED" });
  expect(await new PayosGateway().cancelUnpaidPayment(String(pending.orderCode), 50000, link)).toBe(true);
  expect(state.cancel).toHaveBeenCalledTimes(1); expect(state.get).toHaveBeenCalledTimes(2);
});
for (const unsafe of [ { status: "PAID" }, { status: "PROCESSING" }, { amountPaid: 1 }, { transactions: [{ amount: 1 }] }, { id: "b".repeat(32) }, { amount: 49999 }, { orderCode: 1234567890124 } ]) it(`blocks unsafe initial provider projection ${JSON.stringify(unsafe)}`, async () => {
  state.get.mockResolvedValue({ ...pending, ...unsafe });
  expect(await new PayosGateway().cancelUnpaidPayment(String(pending.orderCode), 50000, link)).toBe(false);
  expect(state.cancel).not.toHaveBeenCalled();
});
it("does not accept cancel timeout, false terminal result or money arriving on final check", async () => {
  state.get.mockResolvedValue(pending); state.cancel.mockRejectedValueOnce(Error("timeout"));
  await expect(new PayosGateway().cancelUnpaidPayment(String(pending.orderCode), 50000, link)).rejects.toThrow("timeout");
  state.cancel.mockResolvedValue({ ...pending, status: "PENDING" });
  expect(await new PayosGateway().cancelUnpaidPayment(String(pending.orderCode), 50000, link)).toBe(false);
  state.get.mockResolvedValueOnce(pending).mockResolvedValueOnce({ ...pending, status: "CANCELLED", amountPaid: 50000 });
  state.cancel.mockResolvedValue({ ...pending, status: "CANCELLED" });
  expect(await new PayosGateway().cancelUnpaidPayment(String(pending.orderCode), 50000, link)).toBe(false);
});

it("pins the discovered link identity across cancellation when provisioning response was lost", async () => {
  state.get.mockResolvedValueOnce(pending).mockResolvedValueOnce({ ...pending, id: "b".repeat(32), status: "CANCELLED" });
  state.cancel.mockResolvedValue({ ...pending, status: "CANCELLED" });
  expect(await new PayosGateway().cancelUnpaidPayment(String(pending.orderCode), 50000, null)).toBe(false);
});
