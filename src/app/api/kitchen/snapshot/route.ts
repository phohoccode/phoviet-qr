import { getKitchenSnapshot } from "@/server/kitchen/access";
import { apiFailure, apiSuccess, noQuery } from "@/server/security/api";
import { withApiTrace } from "@/server/security/trace";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return withApiTrace(request, async () => {
    try {
      noQuery(request);
      return apiSuccess(await getKitchenSnapshot());
    } catch (error) {
      return apiFailure(error);
    }
  });
}
