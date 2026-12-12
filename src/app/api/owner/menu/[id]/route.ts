import type { NextRequest } from "next/server";
import { apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { patchMenuItemInput } from "@/lib/validations/menu";
import { updateMenuItem } from "@/server/menu/service";
import { menuFailure } from "@/server/menu/database";
import { archiveResource } from "@/server/menu/hotfix";
import { scheduleRealtimeOutboxFlush } from "@/server/realtime/outbox-publisher";
export const runtime = "nodejs";
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkOrigin(request); noQuery(request);
    const owner = await requireApiOwner();
    const archived = await archiveResource(owner, "item", (await params).id);
    scheduleRealtimeOutboxFlush();
    return apiSuccess(archived);
  } catch (error) { return menuFailure(error); }
}
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkOrigin(request); noQuery(request);
    const owner = await requireApiOwner();
    const updated = await updateMenuItem(owner, (await params).id, await readJson(request, patchMenuItemInput));
    scheduleRealtimeOutboxFlush();
    return apiSuccess(updated);
  } catch (error) { return menuFailure(error); }
}
