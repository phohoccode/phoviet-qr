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
import { createStoreAdminInput } from "@/lib/validations/admin";
import { createAdminStore, listAdminOverview } from "@/server/admin/service";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return withApiTrace(
    request,
    async () => {
      try {
        noQuery(request);
        await requireApiPlatformAdmin();
        return apiSuccess(await listAdminOverview());
      } catch (error) {
        return apiFailure(error);
      }
    },
    "admin.stores.list",
  );
}

export async function POST(request: NextRequest) {
  return withApiTrace(
    request,
    async () => {
      try {
        checkOrigin(request);
        noQuery(request);
        const admin = await requireApiPlatformAdmin();
        const body = await readJson(request, createStoreAdminInput);
        return apiSuccess(await createAdminStore(admin, body), 201);
      } catch (error) {
        return apiFailure(error);
      }
    },
    "admin.stores.create",
  );
}
