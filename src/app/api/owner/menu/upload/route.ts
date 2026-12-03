import type { NextRequest } from "next/server";
import { apiSuccess, checkOrigin, noQuery } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { readMultipartImageFile } from "@/server/images/upload";
import { uploadMenuImage } from "@/server/menu/storage";
import { menuFailure } from "@/server/menu/database";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    checkOrigin(request);
    noQuery(request);
    const owner = await requireApiOwner();
    const file = await readMultipartImageFile(request);
    return apiSuccess(await uploadMenuImage(owner, file), 201);
  } catch (error) {
    return menuFailure(error);
  }
}
