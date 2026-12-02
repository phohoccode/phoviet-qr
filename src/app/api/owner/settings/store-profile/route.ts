import type { NextRequest } from "next/server";
import {
  apiFailure,
  apiSuccess,
  checkOrigin,
  noQuery,
  readJson,
} from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { withApiTrace } from "@/server/security/trace";
import { ownerStoreProfilePatchSchema } from "@/lib/validations/store-profile";
import {
  getStoreRuntimeRecord,
  updateOwnerStoreBranding,
} from "@/server/stores/profile";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return withApiTrace(
    request,
    async () => {
      try {
        noQuery(request);
        const owner = await requireApiOwner();
        return apiSuccess(await getStoreRuntimeRecord(owner.storeId));
      } catch (error) {
        return apiFailure(error);
      }
    },
    "owner.store_profile",
  );
}

export async function PATCH(request: NextRequest) {
  return withApiTrace(
    request,
    async () => {
      try {
        checkOrigin(request);
        noQuery(request);
        const owner = await requireApiOwner();
        const body = await readJson(request, ownerStoreProfilePatchSchema);
        return apiSuccess(await updateOwnerStoreBranding(owner.storeId, body));
      } catch (error) {
        return apiFailure(error);
      }
    },
    "owner.store_profile",
  );
}
