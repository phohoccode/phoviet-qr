import type { NextRequest } from "next/server";
import { apiSuccess, noQuery } from "@/server/security/api";
import { withApiTrace } from "@/server/security/trace";
import { pushFailure } from "@/server/push/errors";
import { pushHealth, verifyPushDispatchSecret } from "@/server/push/dispatcher";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  return withApiTrace(request, async () => {
    try { noQuery(request); verifyPushDispatchSecret(request); return apiSuccess(await pushHealth()); }
    catch (error) { return pushFailure(error); }
  });
}
