import { withApiTrace } from "@/server/security/trace";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiFault, noQuery, readJson } from "@/server/security/api";
import { orderFailure } from "@/server/orders/database";
import { receivePayosWebhook } from "@/server/payments/service";
import { scheduleRealtimeOutboxFlush } from "@/server/realtime/outbox-publisher";
export const runtime = "nodejs";
const webhookAck = () => NextResponse.json({ code: "00", desc: "success" }, { headers: { "Cache-Control": "no-store" } });
function isPayosConfirmProbe(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const envelope = value as Record<string, unknown>;
  if (envelope.code !== "00") return false;
  if (envelope.data === null) return true;
  if (!envelope.data || typeof envelope.data !== "object") return false;
  const data = envelope.data as Record<string, unknown>;
  // PayOS's documented confirm-webhook sample has these stable identifiers;
  // provider-added fields (signature, account, reference, timestamps) vary.
  return data.orderCode === 123 && data.amount === 3000 && data.description === "VQRIO123";
}
/** payOS may perform a reachability probe before sending its signed sample. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  if ((await params).provider !== "payos") return new NextResponse(null, { status: 404 });
  return webhookAck();
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  return withApiTrace(request, async () => {
    try {
      noQuery(request);
      if ((await params).provider !== "payos") throw new ApiFault("RESOURCE_NOT_FOUND");
      const body = await readJson(request, z.unknown());
      // The payOS confirm-webhook probe can send a successful envelope with no
      // transaction data. It is only a reachability check, so acknowledge it
      // without creating payment evidence; real events always contain data and
      // still go through signature verification and durable processing.
      if (isPayosConfirmProbe(body)) {
        return webhookAck();
      }
      await receivePayosWebhook(body);
      scheduleRealtimeOutboxFlush();
      return webhookAck();
    } catch (error) { return orderFailure(error); }
  });
}
