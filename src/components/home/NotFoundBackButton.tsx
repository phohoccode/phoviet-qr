'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

/**
 * Nút quay lại trang trước trên màn hình 404, tự động chuyển về trang chủ
 * nếu người dùng mở trực tiếp liên kết lỗi ở tab mới (chưa có lịch sử duyệt).
 */
export const NotFoundBackButton: React.FC = () => {
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
      return;
    }
    router.push('/');
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      className="h-11 px-5 rounded-xl text-sm font-semibold bg-white hover:bg-[#F7F8F7] text-[#1D2522] border border-[#D8DEDB] active:scale-95 transition-all inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
    >
      <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Quay lại</span>
    </button>
  );
};
