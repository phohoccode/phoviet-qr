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
import { seedPresetAdminInput } from "@/lib/validations/admin";
import { seedStorePresetByAdmin } from "@/server/admin/service";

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
        const body = await readJson(request, seedPresetAdminInput);
        return apiSuccess(
          await seedStorePresetByAdmin(admin, (await params).id, body),
        );
      } catch (error) {
        return apiFailure(error);
      }
    },
    "admin.stores.seed_preset",
  );
}
