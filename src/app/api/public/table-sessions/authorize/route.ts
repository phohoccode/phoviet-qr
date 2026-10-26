import type { NextRequest } from "next/server";
import {
  ApiFault,
  apiFailure,
  apiSuccess,
  checkOrigin,
  noQuery,
  readJson,
} from "@/server/security/api";
import {
  guestRequestContext,
  setGuestCookie,
} from "@/server/security/request-context";
import { authorizeSessionInput } from "@/lib/validations/table-sessions";
import { authorizeQuickSession } from "@/server/table-sessions/service";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    checkOrigin(request);
    noQuery(request);
    const input = await readJson(request, authorizeSessionInput);
    let context = guestRequestContext(request);
    let data;
    try {
      data = await authorizeQuickSession(input.qrCode, context, input.location);
    } catch (error) {
      if (
        !(error instanceof ApiFault) ||
        error.code !== "UNAUTHORIZED" ||
        context.isNew
      )
        throw error;
      context = guestRequestContext(request, true, true);
      data = await authorizeQuickSession(input.qrCode, context, input.location);
    }
    const response = apiSuccess(data);
    if (context.isNew) setGuestCookie(response, context);
    return response;
  } catch (error) {
    return apiFailure(error);
  }
}
