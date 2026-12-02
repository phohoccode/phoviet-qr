import { AdminConsoleShell } from "@/components/admin/AdminConsoleShell";
import { signOutPlatformAdminAction } from "@/features/admin/auth-actions";
import { listAdminOverview } from "@/server/admin/service";
import { requirePlatformAdminCached } from "@/server/auth/require-platform-admin";

export const dynamic = "force-dynamic";

export default async function AdminConsolePage() {
  const admin = await requirePlatformAdminCached();
  const initialData = await listAdminOverview();

  return (
    <AdminConsoleShell
      initialData={initialData}
      adminLabel={admin.label}
      logoutAction={signOutPlatformAdminAction}
    />
  );
}
