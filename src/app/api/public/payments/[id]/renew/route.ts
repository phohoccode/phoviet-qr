import type { NextRequest } from "next/server";
import { after } from "next/server";
import { apiSuccess, checkOrigin, noQuery } from "@/server/security/api";
import { guestRequestContext } from "@/server/security/request-context";
import { orderFailure } from "@/server/orders/database";
import { provisionPayment, renewCustomerPayment } from "@/server/payments/service";
import {
  runWithRealtimeOutboxFlush,
  scheduleRealtimeOutboxFlush,
} from "@/server/realtime/outbox-publisher";
import { withApiTrace } from "@/server/security/trace";

export const runtime = "nodejs";
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request); noQuery(request);
      const order = await renewCustomerPayment((await params).id, guestRequestContext(request, false));
      if (order.payment.kind === "takeaway" && order.payment.status === "pending") {
        const intentId = order.payment.intentId;
        after(() => runWithRealtimeOutboxFlush(() => provisionPayment(intentId)));
      }
      scheduleRealtimeOutboxFlush();
      return apiSuccess(order);
    } catch (error) { return orderFailure(error); }
  });
}
