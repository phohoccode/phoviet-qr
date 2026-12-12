import { tableQrFailure } from "@/server/qr/database";
import type { NextRequest } from "next/server";
import { apiSuccess, checkOrigin, noQuery, readJson } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { updateTableInput } from "@/lib/validations/table-qr";
import { updateTable } from "@/server/tables/service";
import { archiveResource } from "@/server/menu/hotfix";
import { scheduleRealtimeOutboxFlush } from "@/server/realtime/outbox-publisher";
export const runtime = "nodejs";
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkOrigin(request); noQuery(request);
    const owner = await requireApiOwner();
    const archived = await archiveResource(owner, "table", (await params).id);
    scheduleRealtimeOutboxFlush();
    return apiSuccess(archived);
  } catch (error) { return tableQrFailure(error); }
}
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const owner = await requireApiOwner();
    checkOrigin(request); noQuery(request);
    const updated = await updateTable(owner, (await params).id, await readJson(request, updateTableInput));
    scheduleRealtimeOutboxFlush();
    return apiSuccess(updated);
  } catch (error) { return tableQrFailure(error); }
}
