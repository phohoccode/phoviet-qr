import type { NextRequest } from "next/server";
import { requireApiOwner } from "@/server/security/owner";
import { getStorePayosSummaryMap } from "@/server/payments/store-configs";
import { apiFailure, apiSuccess, noQuery } from "@/server/security/api";
import { withApiTrace } from "@/server/security/trace";
import type { AdminStorePayosConfigSummary } from "@/types/contracts/admin";

export const runtime = "nodejs";

const EMPTY_PAYOS_SUMMARY: AdminStorePayosConfigSummary = {
  configured: false,
  source: "none",
  enabled: false,
  clientIdMasked: null,
  accountNumberMasked: null,
  returnOrigin: null,
  updatedAt: null,
  hasDbRecord: false,
};

export async function GET(request: NextRequest) {
  return withApiTrace(
    request,
    async () => {
      try {
        noQuery(request);
        const owner = await requireApiOwner();
        const summaryMap = await getStorePayosSummaryMap([owner.storeId]);
        const summary = summaryMap.get(owner.storeId) ?? EMPTY_PAYOS_SUMMARY;
        return apiSuccess(summary);
      } catch (error) {
        return apiFailure(error);
      }
    },
    "owner.payos_status",
  );
}
