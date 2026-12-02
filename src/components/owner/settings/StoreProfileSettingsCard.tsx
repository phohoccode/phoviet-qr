"use client";

import React, { useState } from "react";
import { Check, Loader2, Store } from "lucide-react";
import { Badge, Input } from "@/components/ui";
import { iosToast } from "@/components/ui/Toast";
import { SettingsSection } from "./SettingsFlatLayout";
import {
  MenuApiError,
  patchOwnerStoreProfile,
} from "@/features/owner/api-client";
import { getStoreTypePreset } from "@/lib/stores/presets";
import type {
  StoreProfileConfig,
  StoreRuntimeRecord,
  StoreType,
} from "@/types/contracts/store-profile";

export interface StoreProfileSettingsCardProps {
  storeName: string;
  storeType?: StoreType;
  storeProfile?: StoreProfileConfig;
  onSaved?: (record: StoreRuntimeRecord) => void;
  className?: string;
}

/**
 * StoreProfileSettingsCard — Cho phép chủ quán xem mô hình quán, các khu vực chế biến đang hoạt động
 * và tự cập nhật Tên quán, Khẩu hiệu, Chân trang hóa đơn, Logo URL.
 */
export const StoreProfileSettingsCard: React.FC<
  StoreProfileSettingsCardProps
> = ({
  storeName,
  storeType = "pho_noodle",
  storeProfile,
  onSaved,
  className = "",
}) => {
  const [prevName, setPrevName] = useState(storeName);
  const [prevProfile, setPrevProfile] = useState(storeProfile);
  const [name, setName] = useState(storeName);
  const [tagline, setTagline] = useState(storeProfile?.branding.tagline ?? "");
  const [receiptFooter, setReceiptFooter] = useState(
    storeProfile?.branding.receiptFooter ?? "",
  );
  const [logoUrl, setLogoUrl] = useState(storeProfile?.branding.logoUrl ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  if (storeName !== prevName || storeProfile !== prevProfile) {
    setPrevName(storeName);
    setPrevProfile(storeProfile);
    setName(storeName);
    setTagline(storeProfile?.branding.tagline ?? "");
    setReceiptFooter(storeProfile?.branding.receiptFooter ?? "");
    setLogoUrl(storeProfile?.branding.logoUrl ?? "");
    setFieldError(null);
  }

  const preset = getStoreTypePreset(storeType);
  const stations =
    storeProfile?.kitchen.stations ?? preset.defaultProfile.kitchen.stations;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);

    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 120) {
      setFieldError("Tên quán phải từ 1 đến 120 ký tự.");
      return;
    }

    const trimmedLogo = logoUrl.trim();
    const trimmedTagline = tagline.trim();
    const trimmedFooter = receiptFooter.trim();

    setIsSaving(true);
    try {
      const updated = await patchOwnerStoreProfile({
        name: trimmedName,
        branding: {
          logoUrl: trimmedLogo ? trimmedLogo : null,
          tagline: trimmedTagline ? trimmedTagline : null,
          receiptFooter: trimmedFooter ? trimmedFooter : null,
        },
      });
      onSaved?.(updated);
      iosToast.success(
        "Đã cập nhật thông tin quán",
        "Tên quán, nhận diện và chân trang in đã được áp dụng.",
      );
    } catch (err: unknown) {
      const message =
        err instanceof MenuApiError
          ? err.error.message
          : "Không thể lưu thông tin quán. Vui lòng thử lại.";
      setFieldError(message);
      iosToast.error("Lưu thông tin quán thất bại", message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SettingsSection
      id="store-profile-settings"
      data-testid="store-profile-settings-card"
      title={
        <div className="flex items-center gap-2 flex-wrap">
          <Store className="w-4 h-4 text-[#1D725E]" aria-hidden="true" />
          <span>Thông tin &amp; Nhận diện quán</span>
          <Badge variant="success" size="sm">
            {preset.label}
          </Badge>
        </div>
      }
      description="Cấu hình tên hiển thị cho thực đơn khách hàng, màn hình bếp KDS, hóa đơn in và báo cáo CSV."
      className={className}
    >
      <div className="mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-600">
          Khu vực chế biến KDS:
        </span>
        {stations.map((st) => (
          <Badge key={st.key} variant="neutral" size="sm">
            {st.label} ({st.key})
          </Badge>
        ))}
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="owner-store-name"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Tên quán hiển thị <span className="text-rose-500">*</span>
            </label>
            <Input
              id="owner-store-name"
              type="text"
              maxLength={120}
              disabled={isSaving}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldError) setFieldError(null);
              }}
              placeholder="Ví dụ: Tiệm Trà Sữa May"
            />
          </div>

          <div>
            <label
              htmlFor="owner-store-tagline"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Khẩu hiệu ngắn (Tagline)
            </label>
            <Input
              id="owner-store-tagline"
              type="text"
              maxLength={160}
              disabled={isSaving}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Ví dụ: Pha chế tươi mới mỗi ngày"
            />
          </div>

          <div>
            <label
              htmlFor="owner-store-receipt-footer"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Chân trang hóa đơn / phiếu in
            </label>
            <Input
              id="owner-store-receipt-footer"
              type="text"
              maxLength={160}
              disabled={isSaving}
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              placeholder="Ví dụ: Wifi: Quan2026 · Cảm ơn quý khách!"
            />
          </div>

          <div>
            <label
              htmlFor="owner-store-logo-url"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              URL Logo (tùy chọn)
            </label>
            <Input
              id="owner-store-logo-url"
              type="text"
              maxLength={2048}
              disabled={isSaving}
              value={logoUrl}
              onChange={(e) => {
                setLogoUrl(e.target.value);
                if (fieldError) setFieldError(null);
              }}
              placeholder="/brand/logo.png hoặc https://..."
            />
          </div>
        </div>

        {fieldError && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {fieldError}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="h-10 px-4 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] text-white inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{isSaving ? "Đang lưu..." : "Lưu thông tin quán"}</span>
          </button>
        </div>
      </form>
    </SettingsSection>
  );
};
