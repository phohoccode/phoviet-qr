import type { Metadata } from 'next';
import { CustomerQRContainer } from '@/components/customer/CustomerQRContainer';
import { isCashTakeawayEnabledForQrCode } from '@/server/stores/profile';

interface CustomerQREntryPageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({
  params,
}: CustomerQREntryPageProps): Promise<Metadata> {
  const { code } = await params;

  return {
    title: 'Đặt món QR',
    description:
      'Trang chào và thực đơn gọi món tối giản bằng mã QR cho khách tại bàn hoặc mang đi.',
    manifest: `/api/pwa/q/${encodeURIComponent(code)}`,
  };
}

/**
 * Trang Đặt món bằng mã QR (Customer QR Entry) — /q/[code]
 *
 * Triển khai theo tiêu chuẩn Minimal Emerald POS (P2-G01):
 * - URL thống nhất cho cả hai chế độ: Tại bàn (Table) và Mang đi (Takeaway).
 * - Tự động phân giải QR (R01) và hiển thị đúng ngữ cảnh; yêu cầu xác thực bàn nếu là QR tại bàn.
 * - Nạp thực đơn công khai (R03) thời gian thực từ máy chủ, hiển thị skeleton đồng bộ khi tải.
 */
export default async function CustomerQREntryPage({
  params,
}: CustomerQREntryPageProps) {
  const { code } = await params;
  const enableCashTakeaway = await isCashTakeawayEnabledForQrCode(code);

  return (
    <main className="min-h-screen bg-slate-50">
      <CustomerQRContainer
        qrCode={code}
        categories={[]}
        items={[]}
        enableCashTakeaway={enableCashTakeaway}
      />
    </main>
  );
}
