import type { NextRequest } from "next/server";
import { apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { guestRequestContext } from "@/server/security/request-context";
import { requestTakeawayCashInput } from "@/lib/validations/takeaway-cash";
import { requestTakeawayCash } from "@/server/payments/takeaway-cash";
import { orderFailure } from "@/server/orders/database";
import { withApiTrace } from "@/server/security/trace";
import { scheduleRealtimeOutboxFlush } from "@/server/realtime/outbox-publisher";

export const runtime = "nodejs";
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request); noQuery(request);
      const guest = guestRequestContext(request, false);
      const result = await requestTakeawayCash((await params).id, await readJson(request, requestTakeawayCashInput), guest);
      scheduleRealtimeOutboxFlush();
      return apiSuccess(result);
    } catch (error) { return orderFailure(error); }
  });
}
