import type { NextRequest } from "next/server";
import { ApiFault, apiFailure, checkOrigin, noQuery } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";

export const runtime = "nodejs";
/** H01 compatibility response while Gemini removes the retired dashboard flow. */
export async function POST(request: NextRequest) {
  try { checkOrigin(request); noQuery(request); await requireApiOwner(); throw new ApiFault("INVALID_STATE_TRANSITION"); }
  catch (error) { return apiFailure(error); }
}
