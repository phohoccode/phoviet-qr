import type { NextRequest } from "next/server";
import {
  apiFailure,
  apiSuccess,
  checkOrigin,
  noQuery,
  readJson,
} from "@/server/security/api";
import { requireApiPlatformAdmin } from "@/server/security/platform-admin";
import { withApiTrace } from "@/server/security/trace";
import { updateStoreAdminInput } from "@/lib/validations/admin";
import { updateAdminStore } from "@/server/admin/service";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return withApiTrace(
    request,
    async () => {
      try {
        checkOrigin(request);
        noQuery(request);
        const admin = await requireApiPlatformAdmin();
        const body = await readJson(request, updateStoreAdminInput);
        return apiSuccess(await updateAdminStore(admin, (await params).id, body));
      } catch (error) {
        return apiFailure(error);
      }
    },
    "admin.stores.update",
  );
}
