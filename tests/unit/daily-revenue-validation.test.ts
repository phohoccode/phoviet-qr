import { describe, expect, it } from "vitest";
import { dailyRevenueReportSchema } from "../../src/lib/validations/daily-revenue";

const validReport = {
  businessDate: "2026-10-26",
  timezone: "Asia/Ho_Chi_Minh",
  currency: "VND",
  generatedAt: "2026-10-26T12:00:00.000Z",
  sourceOfTruth: "payments.paid_at and session_settlements.settled_at",
  totals: {
    grossItemSales: 120000,
    netCollected: 120000,
    attributedCategoryNet: 120000,
    unallocatedAdjustments: 0,
    paidOrderCount: 2,
    paidSessionCount: 1,
    quantitySold: 3,
  },
  categories: [{
    categoryId: "00000000-0000-4000-8000-000000000001",
    categoryName: "Phở",
    quantity: 3,
    grossItemSales: 120000,
    attributedNet: 120000,
  }],
  channels: [{
    channel: "DINE_IN",
    netCollected: 120000,
    paidOrderCount: 2,
    grossItemSales: 120000,
    quantitySold: 3,
  }],
  paymentMethods: [{ method: "CASH", netCollected: 120000, paidOrderCount: 2 }],
  reconciliation: {
    difference: 0,
    warnings: [],
    refundSupport: false,
    unallocatedAdjustments: 0,
  },
};

describe("daily revenue RPC response schema", () => {
  it("accepts the documented report shape", () => {
    expect(dailyRevenueReportSchema.safeParse(validReport).success).toBe(true);
  });

  it("rejects malformed money, channels, and unsupported refund claims", () => {
    expect(dailyRevenueReportSchema.safeParse({
      ...validReport,
      totals: { ...validReport.totals, netCollected: 1.5 },
    }).success).toBe(false);
    expect(dailyRevenueReportSchema.safeParse({
      ...validReport,
      channels: [{ ...validReport.channels[0], channel: "UNKNOWN" }],
    }).success).toBe(false);
    expect(dailyRevenueReportSchema.safeParse({
      ...validReport,
      reconciliation: { ...validReport.reconciliation, refundSupport: true },
    }).success).toBe(false);
  });
});
