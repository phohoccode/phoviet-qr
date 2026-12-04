import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Be_Vietnam_Pro } from "next/font/google";
import "@/app/globals.css";
import { Toaster } from "@/components/ui/Toast";
import { DisableZoomGuard } from "@/components/shared/DisableZoomGuard";
import { NO_ZOOM_VIEWPORT_FIELDS } from "@/lib/config/viewport";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#1B6B56",
  ...NO_ZOOM_VIEWPORT_FIELDS,
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_BASE_URL || "http://localhost:3000"),
  title: "Phở Việt | Đặt món bằng QR",
  description: "Quét QR, xem thực đơn và đặt món nhanh chóng tại Phở Việt.",

  manifest: "/site.webmanifest",

  icons: {
    icon: [
      {
        url: "/favicon.ico?v=3",
        sizes: "any",
      },
      {
        url: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        url: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
    apple: "/icons/apple-touch-icon.png",
    shortcut: "/favicon.ico?v=3",
  },

  openGraph: {
    title: "Phở Việt | Đặt món bằng QR",
    description: "Quét QR, xem thực đơn và đặt món nhanh chóng tại Phở Việt.",
    type: "website",
    images: [
      {
        url: "/social/share-1200x630.png",
        width: 1200,
        height: 630,
        alt: "Phở Việt – Đặt món bằng QR",
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: "Phở Việt | Đặt món bằng QR",
    images: ["/social/share-1200x630.png"],
  },
};

const GLOBAL_HORIZONTAL_SCROLLBAR_HIDE_CLASS =
  "[&::-webkit-scrollbar:horizontal]:hidden [&_*::-webkit-scrollbar:horizontal]:hidden";

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="vi" className={GLOBAL_HORIZONTAL_SCROLLBAR_HIDE_CLASS}>
      <body
        className={`${beVietnamPro.variable} ${GLOBAL_HORIZONTAL_SCROLLBAR_HIDE_CLASS}`}
      >
        <DisableZoomGuard />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
