import type { Metadata } from "next";
import { redirect, unstable_rethrow } from "next/navigation";
import { AdminLoginSection } from "@/components/admin/AdminLoginSection";
import { getCurrentPlatformAdmin } from "@/server/auth/require-platform-admin";
import { PlatformAdminAccessError } from "@/server/auth/verify-platform-admin";

export const metadata: Metadata = {
  title: "Đăng nhập Super Admin | Quản lý đa quán",
  description: "Cổng đăng nhập quản trị nền tảng dành cho chủ hệ thống.",
};

interface AdminLoginPageProps {
  searchParams: Promise<{ reason?: string }>;
}

export default async function AdminLoginPage({
  searchParams,
}: AdminLoginPageProps) {
  const params = await searchParams;
  let systemMessage: string | null = null;

  if (params?.reason === "access_denied") {
    systemMessage =
      "Tài khoản này không có quyền quản trị hệ thống. Nếu bạn là chủ quán, hãy đăng nhập tại trang dành cho chủ quán.";
  } else if (params?.reason === "service_unavailable") {
    systemMessage =
      "Không thể kết nối đăng nhập lúc này. Vui lòng thử lại sau.";
  }

  let destination: string | undefined;
  try {
    if (await getCurrentPlatformAdmin()) {
      destination = "/admin";
    }
  } catch (error) {
    unstable_rethrow(error);
    if (
      error instanceof PlatformAdminAccessError &&
      error.code === "refresh_required"
    ) {
      destination = "/api/admin/auth/refresh";
    } else {
      systemMessage =
        error instanceof PlatformAdminAccessError &&
        error.code === "forbidden"
          ? "Tài khoản này không có quyền quản trị hệ thống."
          : "Không thể kết nối đăng nhập lúc này. Vui lòng thử lại sau.";
    }
  }

  if (destination) redirect(destination);

  return (
    <main className="min-h-screen w-full bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
      <AdminLoginSection systemMessage={systemMessage} />
    </main>
  );
}
