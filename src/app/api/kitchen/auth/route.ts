import { kitchenLogin } from "@/features/kitchen/schemas";
import { signInKitchenDevice } from "@/server/kitchen/access";
import { apiFailure, apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { withApiTrace } from "@/server/security/trace";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request);
      noQuery(request);
      const { email, password } = await readJson(request, kitchenLogin);
      return apiSuccess(await signInKitchenDevice(email, password));
    } catch (error) {
      return apiFailure(error);
    }
  });
}
