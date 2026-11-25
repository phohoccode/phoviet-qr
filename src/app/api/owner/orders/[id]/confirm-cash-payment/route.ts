import type { NextRequest } from "next/server";
import { apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { confirmTakeawayCashInput } from "@/lib/validations/takeaway-cash";
import { confirmTakeawayCash } from "@/server/payments/takeaway-cash";
import { orderFailure } from "@/server/orders/database";
import { withApiTrace } from "@/server/security/trace";
import { scheduleRealtimeOutboxFlush } from "@/server/realtime/outbox-publisher";

export const runtime = "nodejs";
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request); noQuery(request);
      const owner = await requireApiOwner();
      const result = await confirmTakeawayCash((await params).id, await readJson(request, confirmTakeawayCashInput), owner);
      scheduleRealtimeOutboxFlush();
      return apiSuccess(result);
    } catch (error) { return orderFailure(error); }
  });
}
