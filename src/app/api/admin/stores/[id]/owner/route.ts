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
import { assignStoreOwnerInput } from "@/lib/validations/admin";
import { assignStoreOwnerByAdmin } from "@/server/admin/service";

export const runtime = "nodejs";

export async function POST(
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
        const body = await readJson(request, assignStoreOwnerInput);
        return apiSuccess(
          await assignStoreOwnerByAdmin(admin, (await params).id, body),
        );
      } catch (error) {
        return apiFailure(error);
      }
    },
    "admin.stores.assign_owner",
  );
}
