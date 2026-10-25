import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Liveness endpoint for the production container and reverse proxy. */
export function GET() {
  return NextResponse.json(
    { status: "ok" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
