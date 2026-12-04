import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { NO_ZOOM_VIEWPORT_FIELDS } from '@/lib/config/viewport';

export const metadata: Metadata = {
  title: 'Màn hình Bếp | Đặt món QR',
  description: 'Màn hình hiển thị các món đang được chuẩn bị tại bếp.',
  manifest: '/kitchen.webmanifest',
  icons: {
    icon: [{ url: '/icons/kitchen-192.png', sizes: '192x192', type: 'image/png' }],
    apple: '/icons/kitchen-apple.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#1D725E',
  ...NO_ZOOM_VIEWPORT_FIELDS,
};

export default function KitchenLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-hidden overscroll-x-none bg-[#F5F6F5] text-[#1D2522] antialiased selection:bg-[#35977D] selection:text-white">
      {children}
    </div>
  );
}
