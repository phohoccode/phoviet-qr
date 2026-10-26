import { apiFailure, apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { recoverSession, recoverSessionInput } from "@/server/table-sessions/recovery";
import { withApiTrace } from "@/server/security/trace";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withApiTrace(request, async () => {
    try {
      const owner = await requireApiOwner(); checkOrigin(request); noQuery(request);
      const result = await recoverSession(owner, (await context.params).id, await readJson(request, recoverSessionInput));
      const response = apiSuccess(result); response.headers.set("Vary", "Cookie, Origin"); return response;
    } catch (error) { return apiFailure(error); }
  });
}
