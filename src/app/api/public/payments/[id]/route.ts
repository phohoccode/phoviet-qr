import { withApiTrace } from "@/server/security/trace";
import type { NextRequest } from "next/server";
import { after } from "next/server";
import { apiSuccess, noQuery } from "@/server/security/api";
import { guestRequestContext } from "@/server/security/request-context";
import { orderFailure } from "@/server/orders/database";
import { getCustomerPayment, provisionPayment } from "@/server/payments/service";
import { runWithRealtimeOutboxFlush } from "@/server/realtime/outbox-publisher";
export const runtime = "nodejs";
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withApiTrace(request, async () => {
    try {
      noQuery(request);
      const intentId = (await params).id;
      const payment = await getCustomerPayment(intentId, guestRequestContext(request, false));
      // The client asks for a retry only when the projection is still empty.
      // The durable lease in prepare/attach prevents duplicate payment links.
      if (request.headers.get('x-payment-instruction-retry') === '1' && payment.status === 'pending' && !payment.checkoutUrl && !payment.qrPayload) {
        after(() => runWithRealtimeOutboxFlush(() => provisionPayment(intentId)));
      }
      return apiSuccess(payment);
    } catch (error) { return orderFailure(error); }
  });
}
