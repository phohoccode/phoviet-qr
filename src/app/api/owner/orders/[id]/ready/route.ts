import { withApiTrace } from "@/server/security/trace";
import { apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { readyOrderInput } from "@/lib/validations/owner-orders";
import { markOwnerOrderReady } from "@/server/orders/owner-service";
import { orderFailure } from "@/server/orders/database";
import { scheduleRealtimeOutboxFlush } from "@/server/realtime/outbox-publisher";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withApiTrace(request, async () => {
    try {
      const owner = await requireApiOwner();
      checkOrigin(request); noQuery(request);
      const result = await markOwnerOrderReady(owner, (await context.params).id, await readJson(request, readyOrderInput));
      scheduleRealtimeOutboxFlush();
      return apiSuccess(result);
    } catch (error) { return orderFailure(error); }
  });
}
