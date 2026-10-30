import type { NextRequest } from "next/server";
import { apiSuccess, validate } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { orderFailure } from "@/server/orders/database";
import { cashReconcileInput } from "@/lib/validations/owner-cash";
import { legacyOwnerCashRpc } from "@/server/orders/legacy-owner-cash";
import { withApiTrace } from "@/server/security/trace";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  return withApiTrace(request, async () => {
  try {
    const owner = await requireApiOwner();
    return apiSuccess(
      await legacyOwnerCashRpc(
        owner,
        "reconcile",
        validate(
          cashReconcileInput,
          Object.fromEntries(request.nextUrl.searchParams),
        ),
      ),
    );
  } catch (error) {
    return orderFailure(error);
  }
  });
}
