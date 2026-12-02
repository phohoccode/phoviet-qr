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
import {
  manageStoreKdsInput,
  provisionStoreKdsInput,
} from "@/lib/validations/admin";
import {
  manageStoreKdsDeviceByAdmin,
  provisionStoreKdsByAdmin,
} from "@/server/admin/service";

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
        const body = await readJson(request, provisionStoreKdsInput);
        return apiSuccess(
          await provisionStoreKdsByAdmin(admin, (await params).id, body),
          201,
        );
      } catch (error) {
        return apiFailure(error);
      }
    },
    "admin.stores.kds_provision",
  );
}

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
        const body = await readJson(request, manageStoreKdsInput);
        return apiSuccess(
          await manageStoreKdsDeviceByAdmin(admin, (await params).id, body),
        );
      } catch (error) {
        return apiFailure(error);
      }
    },
    "admin.stores.kds_manage",
  );
}
