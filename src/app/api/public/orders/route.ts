import { withApiTrace } from "@/server/security/trace";
import type { NextRequest } from "next/server";
import { after } from "next/server";
import { createOrderInput } from "@/lib/validations/orders";
import { apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { guestRequestContext } from "@/server/security/request-context";
import { createCustomerOrder, provisionPayment } from "@/server/payments/service";
import { orderFailure } from "@/server/orders/database";
import {
  runWithRealtimeOutboxFlush,
  scheduleRealtimeOutboxFlush,
} from "@/server/realtime/outbox-publisher";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request); noQuery(request);
      const context = guestRequestContext(request, false);
      // R04 allows 64 KiB; other JSON routes retain their 4 KiB default.
      const input = await readJson(request, createOrderInput, 65536);
      const order = await createCustomerOrder(input, context);
      if (order.payment.kind === "takeaway") {
        const intentId = order.payment.intentId;
        after(() => runWithRealtimeOutboxFlush(() => provisionPayment(intentId)));
      }
      scheduleRealtimeOutboxFlush();
      return apiSuccess(order, 201);
    } catch (error) { return orderFailure(error); }
  });
}
