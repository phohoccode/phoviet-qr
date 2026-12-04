"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Landmark } from "lucide-react";
import { findVietQrBank, type VietQrBankOption } from "@/lib/qr/vietqr";

export interface BankLogoProps {
  bank?: VietQrBankOption | null;
  bankBin?: string | null;
  bankName?: string | null;
  size?: "sm" | "md";
  framed?: boolean;
  alt?: string;
  className?: string;
}

/**
 * BankLogo — Hiển thị logo chính thức của từng ngân hàng VietQR (lưu cục bộ tại /public/banks/)
 * kèm fallback chữ viết tắt màu thương hiệu khi thiếu ảnh hoặc ngân hàng ngoài danh mục.
 */
export const BankLogo: React.FC<BankLogoProps> = ({
  bank,
  bankBin,
  bankName,
  size = "sm",
  framed = true,
  alt,
  className = "",
}) => {
  const [failedBin, setFailedBin] = useState<string | null>(null);

  const resolvedBank =
    bank ?? findVietQrBank({ bin: bankBin, name: bankName });

  if (!resolvedBank && !bankName) return null;

  const isSm = size === "sm";
  const hasImageError = Boolean(resolvedBank && failedBin === resolvedBank.bin);

  if (resolvedBank && !hasImageError) {
    if (!framed) {
      return (
        <Image
          unoptimized
          src={resolvedBank.logoPath}
          alt={alt ?? ""}
          aria-hidden={alt ? undefined : true}
          width={isSm ? 88 : 120}
          height={isSm ? 24 : 32}
          className={`w-auto object-contain select-none shrink-0 ${
            isSm ? "h-5 max-w-[84px]" : "h-6 sm:h-7 max-w-[120px]"
          } ${className}`}
          onError={() => setFailedBin(resolvedBank.bin)}
        />
      );
    }

    return (
      <span
        className={`inline-flex items-center justify-center rounded-lg bg-white border border-[#E9ECEA] shrink-0 overflow-hidden ${
          isSm ? "h-6 px-1.5" : "h-8 px-2"
        } ${className}`}
      >
        <Image
          unoptimized
          src={resolvedBank.logoPath}
          alt={alt ?? ""}
          aria-hidden={alt ? undefined : true}
          width={isSm ? 64 : 96}
          height={isSm ? 24 : 32}
          className={`w-auto object-contain select-none ${
            isSm ? "h-4 max-w-[56px]" : "h-6 max-w-[92px]"
          }`}
          onError={() => setFailedBin(resolvedBank.bin)}
        />
      </span>
    );
  }

  if (resolvedBank) {
    return (
      <span
        aria-hidden={alt ? undefined : true}
        style={{ backgroundColor: resolvedBank.brandColor }}
        className={`inline-flex items-center justify-center rounded-lg text-white font-bold tracking-tight shrink-0 ${
          isSm ? "h-6 px-2 text-[10px]" : "h-7 px-2.5 text-[11px]"
        } ${className}`}
      >
        {resolvedBank.code}
        {alt && alt !== resolvedBank.code && (
          <span className="sr-only">{alt}</span>
        )}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-lg bg-[#E8F4F0] text-[#1D725E] shrink-0 ${
        isSm ? "w-6 h-6" : "w-7 h-7"
      } ${className}`}
    >
      <Landmark className={isSm ? "w-3.5 h-3.5" : "w-4 h-4"} />
    </span>
  );
};
