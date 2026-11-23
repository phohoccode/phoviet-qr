import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Màn hình Bếp KDS | Phở Việt',
  description: 'Màn hình hiển thị đơn chế biến tại bếp (Passive Kitchen Display System).',
};

export const viewport: Viewport = {
  themeColor: '#35977D',
  width: 'device-width',
  initialScale: 1,
};

export default function KitchenLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white text-[#1D2522] antialiased">
      {children}
    </div>
  );
}
