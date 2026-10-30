import { pushOwnerHandler } from "@/server/push/http";
export const runtime = "nodejs";
export const POST = pushOwnerHandler("subscribe");
export const DELETE = pushOwnerHandler("remove");
