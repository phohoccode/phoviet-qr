import { authorizeKitchenRealtime } from "@/server/kitchen/access";
import { apiFailure, apiSuccess, checkOrigin, noQuery } from "@/server/security/api";
import { withApiTrace } from "@/server/security/trace";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request);
      noQuery(request);
      return apiSuccess(await authorizeKitchenRealtime());
    } catch (error) {
      return apiFailure(error);
    }
  });
}
