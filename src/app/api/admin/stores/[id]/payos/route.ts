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
import { upsertStorePayosInput } from "@/lib/validations/admin";
import {
  deleteStorePayosByAdmin,
  upsertStorePayosByAdmin,
} from "@/server/admin/service";

export const runtime = "nodejs";

export async function PUT(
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
        const body = await readJson(request, upsertStorePayosInput);
        return apiSuccess(
          await upsertStorePayosByAdmin(admin, (await params).id, body),
        );
      } catch (error) {
        return apiFailure(error);
      }
    },
    "admin.stores.payos.upsert",
  );
}

export async function DELETE(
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
        return apiSuccess(
          await deleteStorePayosByAdmin(admin, (await params).id),
        );
      } catch (error) {
        return apiFailure(error);
      }
    },
    "admin.stores.payos.delete",
  );
}
