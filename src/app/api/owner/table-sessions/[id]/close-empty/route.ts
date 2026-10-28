import { apiFailure, apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { closeEmptySessionInput } from "@/lib/validations/session-billing";
import { closeEmptySession } from "@/server/table-sessions/lifecycle";
import { withApiTrace } from "@/server/security/trace";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withApiTrace(request, async () => {
    try {
      const owner = await requireApiOwner();
      checkOrigin(request);
      noQuery(request);
      const input = await readJson(request, closeEmptySessionInput);
      const response = apiSuccess(await closeEmptySession(owner, (await context.params).id, input));
      response.headers.set("Vary", "Cookie, Origin");
      return response;
    } catch (error) {
      const response = apiFailure(error);
      response.headers.set("Vary", "Cookie, Origin");
      return response;
    }
  });
}
