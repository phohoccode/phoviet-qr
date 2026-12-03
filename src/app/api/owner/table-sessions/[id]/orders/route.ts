import type { NextRequest } from "next/server";
import {
  apiSuccess,
  checkOrigin,
  noQuery,
  readJson,
} from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { withApiTrace } from "@/server/security/trace";
import { orderFailure } from "@/server/orders/database";
import { createOwnerDineInOrder } from "@/server/orders/owner-table-order";
import { ownerAddTableOrderInput } from "@/lib/validations/owner-table-orders";
import { scheduleRealtimeOutboxFlush } from "@/server/realtime/outbox-publisher";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return withApiTrace(
    request,
    async () => {
      try {
        checkOrigin(request);
        noQuery(request);
        const owner = await requireApiOwner();
        const body = await readJson(request, ownerAddTableOrderInput);
        const result = await createOwnerDineInOrder(
          owner,
          (await context.params).id,
          body,
        );
        scheduleRealtimeOutboxFlush();
        return apiSuccess(result, 201);
      } catch (error) {
        return orderFailure(error);
      }
    },
    "owner.table_session_add_order",
  );
}
