import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireOwnerCached } from "@/server/auth/require-owner";

export const metadata: Metadata = {
  manifest: "/admin.webmanifest",
  icons: {
    icon: [{ url: "/icons/admin-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/icons/admin-apple.png",
  },
};

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await requireOwnerCached();
  return children;
}
