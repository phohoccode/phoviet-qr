import type { NextRequest } from "next/server";
import { apiFailure, apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { guestRequestContext } from "@/server/security/request-context";
import { createRecoveryChallenge, recoveryChallengeInput } from "@/server/table-sessions/recovery";
import { withApiTrace } from "@/server/security/trace";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request); noQuery(request);
      const result = await createRecoveryChallenge(await readJson(request, recoveryChallengeInput), guestRequestContext(request, false));
      const response = apiSuccess(result, 201); response.headers.set("Vary", "Cookie, Origin"); return response;
    } catch (error) { return apiFailure(error); }
  });
}
