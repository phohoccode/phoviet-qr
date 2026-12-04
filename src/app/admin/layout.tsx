import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { NO_ZOOM_VIEWPORT_FIELDS } from "@/lib/config/viewport";

export const metadata: Metadata = {
  manifest: "/super-admin.webmanifest",
  icons: {
    icon: [
      { url: "/icons/super-admin-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/super-admin-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/super-admin-apple.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Super Admin",
  },
};

export const viewport: Viewport = {
  themeColor: "#1D725E",
  ...NO_ZOOM_VIEWPORT_FIELDS,
};

export default function AdminRootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return children;
}
