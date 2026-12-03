import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requirePlatformAdminCached } from "@/server/auth/require-platform-admin";

export const metadata: Metadata = {
  title: "Super Admin | Quản lý đa quán",
  description: "Trang quản trị hệ thống dành cho chủ nền tảng.",
};

export default async function AdminConsoleLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePlatformAdminCached();
  return children;
}
