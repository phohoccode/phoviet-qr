import type { NextRequest } from "next/server";
import { apiSuccess, noQuery } from "@/server/security/api";
import { withApiTrace } from "@/server/security/trace";
import { pushFailure } from "@/server/push/errors";
import { dispatchPushBatch, verifyPushDispatchSecret } from "@/server/push/dispatcher";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: NextRequest) {
  return withApiTrace(request, async () => {
    try { noQuery(request); verifyPushDispatchSecret(request); return apiSuccess(await dispatchPushBatch()); }
    catch (error) { return pushFailure(error); }
  });
}
