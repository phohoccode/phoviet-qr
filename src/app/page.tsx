import type { Metadata } from 'next';
import { HomeHeader } from '@/components/home/HomeHeader';
import { HomeHero } from '@/components/home/HomeHero';
import { HowItWorksSection } from '@/components/home/HowItWorksSection';
import { DineInGuideSection } from '@/components/home/DineInGuideSection';
import { CounterSupportSection } from '@/components/home/CounterSupportSection';
import { HomeFooter } from '@/components/home/HomeFooter';
import { generateQrMatrix, matrixToSvg } from '@/lib/qr/qr-code';
import { getPublicTakeawayQr } from '@/server/qr/public-takeaway';

// The takeaway QR uses Supabase credentials available at runtime.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Phở Việt — Đặt món bằng QR | Ăn tại bàn & Mang đi',
  description:
    'Quét mã QR tại quán để xem thực đơn và gọi món nhanh chóng trên điện thoại. Hỗ trợ khách ăn tại bàn và khách mua mang đi nhận tại quầy.',
  keywords: [
    'Phở Việt',
    'gọi món bằng QR',
    'đặt món tại bàn',
    'đặt món mang đi',
    'thực đơn điện tử',
    'quét mã gọi món',
  ],
};

/**
 * Trang chủ công khai (Public Homepage) — https://phoviet.work/
 *
 * Refactor H03: Modern SaaS Landing Page — Gradient Split Hero + Floating UI Showcase
 * - Bám sát ngôn ngữ thiết kế tham khảo: Nền Soft Mesh Gradient xanh ngọc/trắng dịu mắt.
 * - Hero Split-Screen: Headline lớn "Quét QR. Gọi món thật dễ dàng.", nhóm nút CTA đôi & thống kê 3 cột.
 * - CSS Phone Mockup: Khung điện thoại thuần CSS dựng bằng Tailwind với screenshot giao diện đặt món thật.
 * - Floating UI bao quanh: Thông tin bàn, trạng thái bếp, món gợi ý và thẻ QR Mang đi thật không bị biến dạng.
 * - Minimal How It Works: 3 bước nằm trên một hàng (desktop) / xếp dọc (mobile), số lớn, không dùng card riêng.
 * - Dine-In Guide riêng biệt: Nhấn mạnh "Ăn tại quán? Quét QR ngay trên bàn".
 * - Dải nội dung Assistance: Hỗ trợ thực khách không có điện thoại / không rành công nghệ tại quầy.
 */
export default async function Home() {
  const takeawayQr = await getPublicTakeawayQr();
  let qrSvgMarkup: string | null = null;
  if (takeawayQr?.url) {
    try {
      const matrix = generateQrMatrix(takeawayQr.url);
      qrSvgMarkup = matrixToSvg(matrix, {
        margin: 4,
        size: 160,
        fgColor: '#121815',
        bgColor: '#FFFFFF',
      });
    } catch {
      qrSvgMarkup = null;
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-[#E8F5F0] selection:text-[#1B6B56]">
      <HomeHeader />
      <main className="flex-1">
        {/* 1. Split-Screen Hero: Title & Selection bên trái, QR Mang đi thật & CTA bên phải */}
        <HomeHero takeawayQr={takeawayQr} qrSvgMarkup={qrSvgMarkup} />

        {/* 2. Minimal How It Works Guide: 01, 02, 03 không dùng card riêng */}
        <HowItWorksSection />

        {/* 3. Dine-In Guide: "Ăn tại quán? Quét QR ngay trên bàn" */}
        <DineInGuideSection />

        {/* 4. Assistance: Dải nội dung hỗ trợ khách tại quầy thu ngân */}
        <CounterSupportSection />
      </main>
      <HomeFooter />
    </div>
  );
}
