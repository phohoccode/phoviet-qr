import type { Metadata } from 'next';
import { signOutOwnerAction } from '@/features/owner/auth-actions';
import { OwnerShell } from '@/components/owner/OwnerShell';
import type { OwnerTabType } from '@/components/owner/OwnerHeaderPills';
import { requireOwnerCached } from '@/server/auth/require-owner';
import { getStorePayosSummaryMap } from '@/server/payments/store-configs';
import { getStoreRuntimeRecord } from '@/server/stores/profile';
import type { AdminStorePayosConfigSummary } from '@/types/contracts/admin';
import type {
  StoreProfileConfig,
  StoreStatus,
  StoreType,
} from '@/types/contracts/store-profile';

export const metadata: Metadata = {
  title: 'Quản lý quán | Đặt món QR',
  description: 'Quản lý đơn hàng, bàn và thực đơn dành cho chủ quán.',
};

interface OwnerDashboardPageProps {
  searchParams?: Promise<{ tab?: string }>;
}

/**
 * Trang Chủ quán (Owner Dashboard) — /dashboard
 *
 * Được bảo vệ bởi Server Layout Guard (src/app/(owner)/dashboard/layout.tsx):
 * - requireOwner() kiểm tra session Supabase thật và quyền owner_members.
 * - Guest chưa đăng nhập tự động chuyển hướng về /login.
 * - User không đủ quyền bị chuyển hướng về /login?reason=access_denied.
 * - Hỗ trợ query ?tab=orders|tables|menu|settings chỉ cho UI view state, không cấp quyền.
 * - Nạp snapshot tên quán và trạng thái nhận đơn thực tế từ stores table (UI-05).
 * - Nạp dữ liệu động từ API thật R11 (tables), R16 (menu), R17 (qr-codes/categories), FIFO orders.
 * - Nút Đăng xuất kết nối trực tiếp tới Server Action signOutOwnerAction của Codex P1-C02.
 */
export default async function OwnerDashboardPage({ searchParams }: OwnerDashboardPageProps) {
  const params = await searchParams;

  const validTabs: OwnerTabType[] = ['orders', 'tables', 'menu', 'reports', 'settings'];
  const tabParam = params?.tab as OwnerTabType | undefined;
  const initialTab = tabParam && validTabs.includes(tabParam) ? tabParam : 'orders';

  // Lấy snapshot store & profile theo loại quán từ database
  const owner = await requireOwnerCached();
  let storeName = 'QUÁN CỦA BẠN';
  let acceptingOrders = true;
  let storeType: StoreType | undefined;
  let storeStatus: StoreStatus | undefined;
  let storeProfile: StoreProfileConfig | undefined;
  let payosStatus: AdminStorePayosConfigSummary | null = null;

  try {
    const [store, payosSummaryMap] = await Promise.all([
      getStoreRuntimeRecord(owner.storeId),
      getStorePayosSummaryMap([owner.storeId]).catch(() => null),
    ]);
    if (store) {
      storeName = store.name;
      acceptingOrders = store.acceptingOrders;
      storeType = store.storeType;
      storeStatus = store.status;
      storeProfile = store.profileConfig;
    }
    payosStatus = payosSummaryMap?.get(owner.storeId) ?? null;
  } catch {
    // Giữ default nếu query SSR gặp lỗi mạng tạm thời
  }

  const effectiveInitialTab =
    initialTab === 'tables' && storeProfile?.features.enableDineIn === false
      ? 'orders'
      : initialTab;

  const webPushEnabled = process.env.WEB_PUSH_ENABLED === 'true';

  return (
    <OwnerShell
      storeName={storeName}
      storeType={storeType}
      storeStatus={storeStatus}
      storeProfile={storeProfile}
      payosStatus={payosStatus}
      webPushEnabled={webPushEnabled}
      acceptingOrders={acceptingOrders}
      orders={[]}
      tables={[]}
      menuItems={[]}
      initialTab={effectiveInitialTab}
      ownerName="Chủ quán"
      roleLabel="Quản lý"
      logoutAction={signOutOwnerAction}
    />
  );
}

