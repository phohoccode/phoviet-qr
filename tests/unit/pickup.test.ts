import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { completeOrderInput } from "../../src/lib/validations/owner-orders";

const store = "00000000-0000-4000-8000-000000000001";
const order = "00000000-0000-4000-8000-000000000002";

it("takeaway completion accepts requestId + expectedVersion without a 6-digit pickup code", () => {
  const cmd = { requestId: order, expectedVersion: 1, type: "takeaway" as const };
  expect(completeOrderInput.parse(cmd)).toEqual(cmd);
});

it("wire input rejects legacy pickupCode or forged tenant/payment overrides", () => {
  const command = { requestId: randomUUID(), expectedVersion: 1, type: "takeaway" as const };
  for (const extra of [
    { pickupCode: "000042" },
    { ownerQuickPinVerified: true },
    { storeId: store },
    { ownerId: store },
    { paid: true },
    { ready: true },
  ]) {
    expect(completeOrderInput.safeParse({ ...command, ...extra }).success).toBe(false);
  }
});
