import type { NextRequest } from "next/server";
import { apiSuccess, checkOrigin, noQuery } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { withApiTrace } from "@/server/security/trace";
import { readMultipartImageFile } from "@/server/images/upload";
import { uploadStoreLogo } from "@/server/menu/storage";
import { menuFailure } from "@/server/menu/database";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return withApiTrace(
    request,
    async () => {
      try {
        checkOrigin(request);
        noQuery(request);
        const owner = await requireApiOwner();
        const file = await readMultipartImageFile(request);
        return apiSuccess(await uploadStoreLogo(owner, file), 201);
      } catch (error) {
        return menuFailure(error);
      }
    },
    "owner.store_logo_upload",
  );
}
