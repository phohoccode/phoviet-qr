import "server-only";
import { NextResponse } from "next/server";
import { apiFailure, ApiFault } from "@/server/security/api";

const statuses = { SUBSCRIPTION_INVALID: 400, PUSH_DISABLED: 503, SUBSCRIPTION_REQUIRED: 409, SUBSCRIPTION_CONFLICT: 409, DEVICE_LIMIT_REACHED: 409, RESUBSCRIBE_REQUIRED: 409 } as const;
export class PushFault extends Error {
  constructor(readonly code: keyof typeof statuses) { super("Không thể cập nhật thông báo. Vui lòng bật lại thông báo trên thiết bị này."); }
}
export function pushFailure(error: unknown) {
  if (!(error instanceof PushFault)) return apiFailure(error instanceof ApiFault ? error : new ApiFault("INTERNAL_ERROR"));
  return NextResponse.json({ data: null, error: { code: error.code, message: error.message } }, { status: statuses[error.code], headers: {
    "Cache-Control": "private, no-store", Pragma: "no-cache", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
  } });
}
