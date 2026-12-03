"use client";

import React, { useState } from "react";
import {
  Check,
  ChefHat,
  ImageIcon,
  Loader2,
  RefreshCw,
  Store,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge, Input } from "@/components/ui";
import { iosToast } from "@/components/ui/Toast";
import { SettingsSection } from "./SettingsFlatLayout";
import { useStoreLogoUpload } from "./use-store-logo-upload";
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

interface StationLabelDraft {
  key: string;
  label: string;
}

export interface StoreProfileSettingsCardProps {
  storeName: string;
  storeType?: StoreType;
  storeProfile?: StoreProfileConfig;
  onSaved?: (record: StoreRuntimeRecord) => void;
  onUploadLogo?: (file: File) => Promise<{ url: string }>;
  className?: string;
}

function buildStationDrafts(
  stations: { key: string; label: string }[],
): StationLabelDraft[] {
  return stations.map((st) => ({ key: st.key, label: st.label }));
}

/**
 * StoreProfileSettingsCard — Cho phép chủ quán xem mô hình quán, các khu vực chế biến đang hoạt động,
 * tự cập nhật Tên quán, Nhận diện, Nhãn các khu vực chế biến KDS và Bật/Tắt chia quầy.
 */
export const StoreProfileSettingsCard: React.FC<
  StoreProfileSettingsCardProps
> = ({
  storeName,
  storeType = "pho_noodle",
  storeProfile,
  onSaved,
  onUploadLogo,
  className = "",
}) => {
  const preset = getStoreTypePreset(storeType);
  const resolvedStations =
    storeProfile?.kitchen.stations ?? preset.defaultProfile.kitchen.stations;
  const resolvedStationSplit =
    storeProfile?.features.enableStationSplit ??
    preset.defaultProfile.features.enableStationSplit;

  const [prevName, setPrevName] = useState(storeName);
  const [prevProfile, setPrevProfile] = useState(storeProfile);
  const [name, setName] = useState(storeName);
  const [tagline, setTagline] = useState(storeProfile?.branding.tagline ?? "");
  const [receiptFooter, setReceiptFooter] = useState(
    storeProfile?.branding.receiptFooter ?? "",
  );
  const [stationEdits, setStationEdits] = useState<StationLabelDraft[]>(() =>
    buildStationDrafts(resolvedStations),
  );
  const [enableStationSplit, setEnableStationSplit] =
    useState<boolean>(resolvedStationSplit);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const {
    logoUrl,
    previewUrl: logoPreviewUrl,
    uploadStatus: logoUploadStatus,
    uploadError: logoUploadError,
    isDragging: isLogoDragging,
    fileInputRef: logoFileInputRef,
    openFilePicker: handleOpenLogoPicker,
    handleFileChange: handleLogoFileChange,
    handleRemoveLogo,
    handleRetryUpload: handleRetryLogoUpload,
    handleDragOver: handleLogoDragOver,
    handleDragLeave: handleLogoDragLeave,
    handleDrop: handleLogoDrop,
  } = useStoreLogoUpload(storeProfile?.branding.logoUrl ?? "", onUploadLogo);

  if (storeName !== prevName || storeProfile !== prevProfile) {
    setPrevName(storeName);
    setPrevProfile(storeProfile);
    setName(storeName);
    setTagline(storeProfile?.branding.tagline ?? "");
    setReceiptFooter(storeProfile?.branding.receiptFooter ?? "");
    setStationEdits(buildStationDrafts(resolvedStations));
    setEnableStationSplit(resolvedStationSplit);
    setFieldError(null);
  }

  const stations = resolvedStations;

  const handleStationLabelChange = (key: string, nextLabel: string) => {
    setStationEdits((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, label: nextLabel } : item,
      ),
    );
    if (fieldError) setFieldError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);

    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 120) {
      setFieldError("Tên quán phải từ 1 đến 120 ký tự.");
      return;
    }

    const sanitizedStations = stationEdits.map((st) => ({
      key: st.key,
      label: st.label.trim(),
    }));
    if (sanitizedStations.some((st) => !st.label || st.label.length > 60)) {
      setFieldError("Nhãn khu vực chế biến phải từ 1 đến 60 ký tự.");
      return;
    }

    if (logoUploadStatus === "processing" || logoUploadStatus === "uploading") {
      setFieldError("Đang xử lý hoặc tải logo lên, vui lòng đợi hoàn tất trước khi lưu.");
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
        kitchen: {
          stations: sanitizedStations,
        },
        features: {
          enableStationSplit,
        },
      });
      onSaved?.(updated);
      iosToast.success(
        "Đã cập nhật thông tin & trạm bếp",
        "Tên quán, nhận diện và cấu hình khu vực chế biến đã được áp dụng.",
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
          <Store
            className="w-4 h-4 text-[#1D725E] shrink-0"
            aria-hidden="true"
          />
          <h3 className="text-base font-semibold text-slate-900 tracking-tight">
            Thông tin &amp; Nhận diện quán
          </h3>
          <Badge variant="brand" size="sm">
            {preset.label}
          </Badge>
        </div>
      }
      description="Cấu hình tên hiển thị cho thực đơn, màn hình bếp, hóa đơn in và báo cáo."
      className={className}
    >
      <div className="mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-600">
          Khu vực chế biến:
        </span>
        {stations.map((st) => (
          <Badge key={st.key} variant="neutral" size="sm">
            {st.label}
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
              Khẩu hiệu ngắn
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

          <div className="sm:col-span-2">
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

          {/* Tải lên Logo quán từ máy (tương tự upload ảnh món ăn) */}
          <div className="sm:col-span-2">
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              Logo quán (tùy chọn)
            </span>
            <input
              ref={logoFileInputRef}
              id="owner-store-logo-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={
                isSaving ||
                logoUploadStatus === "processing" ||
                logoUploadStatus === "uploading"
              }
              onChange={handleLogoFileChange}
              className="sr-only"
            />
            <div
              onDragOver={handleLogoDragOver}
              onDragLeave={handleLogoDragLeave}
              onDrop={handleLogoDrop}
              className={`p-3 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center gap-3 ${
                isLogoDragging
                  ? "border-dashed border-[#35977D] bg-emerald-50/50"
                  : logoUploadStatus === "failed"
                    ? "border-rose-200 bg-rose-50/40"
                    : "border-slate-200/80 bg-slate-50/60"
              }`}
            >
              {/* Preview ảnh logo */}
              <div className="relative w-14 h-14 rounded-xl bg-white border border-slate-200/80 overflow-hidden shrink-0 flex items-center justify-center">
                {logoPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoPreviewUrl}
                    alt="Xem trước logo quán"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon
                    className="w-5 h-5 text-slate-400"
                    aria-hidden="true"
                  />
                )}
                {(logoUploadStatus === "processing" ||
                  logoUploadStatus === "uploading") && (
                  <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                    <Loader2
                      className="w-4 h-4 animate-spin text-[#35977D]"
                      aria-hidden="true"
                    />
                  </div>
                )}
              </div>

              {/* Thông tin & trạng thái upload */}
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-xs font-semibold text-slate-800">
                  {logoUploadStatus === "processing"
                    ? "Đang xử lý ảnh..."
                    : logoUploadStatus === "uploading"
                      ? "Đang tải ảnh lên..."
                      : logoUploadStatus === "uploaded"
                        ? "Tải ảnh thành công."
                        : logoPreviewUrl
                          ? "Logo hiện tại của quán"
                          : "Chưa có logo riêng (dùng logo mặc định)"}
                </p>
                {logoUploadError ? (
                  <p className="text-[11px] font-medium text-rose-600">
                    {logoUploadError}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    {logoUploadStatus === "uploaded"
                      ? "Nhấn «Lưu thông tin quán» bên dưới để áp dụng logo mới."
                      : "Chọn hoặc kéo thả ảnh JPG, PNG, WebP (tối đa 5 MB)."}
                  </p>
                )}
              </div>

              {/* Nút thao tác */}
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {logoUploadStatus === "failed" ? (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleRetryLogoUpload}
                    className="h-9 px-3 rounded-xl text-xs font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Thử lại</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={
                      isSaving ||
                      logoUploadStatus === "processing" ||
                      logoUploadStatus === "uploading"
                    }
                    onClick={handleOpenLogoPicker}
                    className="h-9 px-3 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#35977D]" aria-hidden="true" />
                    <span>
                      {logoPreviewUrl ? "Đổi logo" : "Tải ảnh lên"}
                    </span>
                  </button>
                )}

                {logoPreviewUrl &&
                  logoUploadStatus !== "processing" &&
                  logoUploadStatus !== "uploading" && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleRemoveLogo}
                    aria-label="Xóa logo quán"
                    className="h-9 px-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200/80 inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xóa</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Tùy chỉnh nhãn khu vực chế biến KDS & Bật/Tắt chia quầy */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2">
              <ChefHat
                className="w-4 h-4 text-[#1D725E] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Tùy chỉnh khu vực chế biến
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Đổi tên hiển thị của các trạm bếp trên màn hình bếp và phiếu đơn.
                </p>
              </div>
            </div>

            {stationEdits.length > 1 && (
              <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
                <span className="text-xs font-medium text-slate-700">
                  Chia quầy chế biến
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enableStationSplit}
                  aria-label="Bật hoặc tắt chia khu vực chế biến"
                  disabled={isSaving}
                  onClick={() => setEnableStationSplit((prev) => !prev)}
                  className="min-w-11 min-h-9 inline-flex items-center justify-center shrink-0 cursor-pointer rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50"
                >
                  <span
                    className={`relative inline-flex h-6 w-11 items-center rounded-full border-2 border-transparent transition-colors duration-150 ease-in-out ${
                      enableStationSplit ? "bg-[#35977D]" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-150 ease-in-out ${
                        enableStationSplit ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stationEdits.map((st) => {
              const inputId = `owner-station-label-${st.key}`;
              return (
                <div key={st.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={inputId}
                      className="text-xs font-semibold text-slate-700"
                    >
                      Tên khu vực
                    </label>
                  </div>
                  <Input
                    id={inputId}
                    type="text"
                    maxLength={60}
                    disabled={isSaving}
                    value={st.label}
                    onChange={(e) =>
                      handleStationLabelChange(st.key, e.target.value)
                    }
                    placeholder="Tên hiển thị của trạm bếp"
                  />
                </div>
              );
            })}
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
            disabled={isSaving || logoUploadStatus === "uploading"}
            className="h-10 px-4 rounded-xl text-xs sm:text-sm font-bold bg-brand hover:bg-brand-hover text-white inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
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
