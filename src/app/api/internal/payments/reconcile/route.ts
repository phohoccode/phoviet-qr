import { withApiTrace } from "@/server/security/trace";
import type { NextRequest } from "next/server";
import { apiSuccess, noQuery } from "@/server/security/api";
import { orderFailure } from "@/server/orders/database";
import { reconcilePayments, verifyReconcileCronSecret, verifyReconcileSecret } from "@/server/payments/service";
import { scheduleRealtimeOutboxFlush } from "@/server/realtime/outbox-publisher";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: NextRequest) {
  return withApiTrace(request, async () => {
    try {
      noQuery(request); verifyReconcileCronSecret(request);
      const result = await reconcilePayments();
      scheduleRealtimeOutboxFlush();
      return apiSuccess(result);
    } catch (error) { return orderFailure(error); }
  });
}
export async function POST(request: NextRequest) {
  return withApiTrace(request, async () => {
    try {
      noQuery(request); verifyReconcileSecret(request);
      const result = await reconcilePayments();
      scheduleRealtimeOutboxFlush();
      return apiSuccess(result);
    } catch (error) { return orderFailure(error); }
  });
}
