import { pushOwnerHandler } from "@/server/push/http";
export const runtime = "nodejs";
export const GET = pushOwnerHandler("config");
