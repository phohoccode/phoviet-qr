import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Home, QrCode, SearchX } from "lucide-react";
import { NotFoundBackButton } from "@/components/home/NotFoundBackButton";

export const metadata: Metadata = {
  title: "Không tìm thấy trang | Phở Việt",
  description:
    "Đường dẫn bạn truy cập không tồn tại hoặc đã thay đổi. Vui lòng quay lại trang chủ Phở Việt hoặc quét lại mã QR đặt món.",
  robots: {
    index: false,
    follow: true,
  },
};

/**
 * Trang 404 toàn cục (Not Found fallback) khi khách hàng hoặc người dùng
 * truy cập vào đường dẫn không tồn tại.
 */
export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F4F7F5] text-[#1D2522] flex flex-col font-sans selection:bg-[#E8F5F0] selection:text-[#1B6B56] relative overflow-hidden">
      {/* Hào quang trang trí nhẹ đồng bộ nhận diện Phở Việt */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[560px] rounded-full bg-[#35977D]/10 blur-3xl"
      />

      {/* Nội dung trung tâm */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10 sm:py-14">
        <section
          aria-labelledby="not-found-title"
          className="w-full max-w-md bg-white rounded-3xl border border-[#E9ECEA] shadow-sm p-6 sm:p-8 text-center"
        >
          <h1
            id="not-found-title"
            className="mt-3.5 text-xl sm:text-2xl font-bold text-[#1D2522] tracking-tight"
          >
            Trang bạn tìm không tồn tại
          </h1>

          <p className="mt-2 text-sm text-[#55605C] leading-relaxed">
            Đường dẫn này có thể đã bị nhập sai, hết hạn hoặc không còn khả
            dụng.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
            <Link
              href="/"
              className="h-11 px-5 rounded-xl text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] text-white active:scale-95 transition-all inline-flex items-center justify-center gap-2 shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] focus-visible:ring-offset-2"
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Về trang chủ</span>
            </Link>
            <NotFoundBackButton />
          </div>

          <div className="mt-6 pt-5 border-t border-[#E9ECEA] text-left">
            <div className="p-3.5 rounded-2xl bg-[#F7F8F7] border border-[#E9ECEA] flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-white border border-[#E9ECEA] text-[#1D725E] flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#1D2522]">
                  Đang muốn gọi món tại quán?
                </p>
                <p className="text-xs text-[#727B77] mt-0.5 leading-relaxed">
                  Vui lòng quét lại mã QR đặt món dán trên bàn hoặc nhờ nhân
                  viên tại quầy hỗ trợ.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 py-5 text-center text-xs text-[#727B77]">
        © Phở Việt · Đặt món bằng QR
      </footer>
    </div>
  );
}
