import type { NextRequest } from "next/server";
import { apiSuccess, validate } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { withApiTrace } from "@/server/security/trace";
import { orderFailure } from "@/server/orders/database";
import { cashLookupInput } from "@/lib/validations/owner-cash";
import { orderResponse } from "@/lib/validations/orders";
import { legacyOwnerCashRpc } from "@/server/orders/legacy-owner-cash";
export const runtime = "nodejs";
/** Historical H01 ambiguous-submit lookup only. Creation has been retired. */
export async function GET(request: NextRequest) {
  return withApiTrace(request, async () => {
    try {
      const owner = await requireApiOwner();
      const input = validate(cashLookupInput, Object.fromEntries(request.nextUrl.searchParams));
      const result = await legacyOwnerCashRpc(owner, "lookup", input);
      return apiSuccess(result === null ? null : validate(orderResponse, result));
    } catch (error) { return orderFailure(error); }
  });
}
