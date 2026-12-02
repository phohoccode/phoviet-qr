"use client";

import React, { useState } from "react";
import { Check, ChefHat, Loader2, Store } from "lucide-react";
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

interface StationLabelDraft {
  key: string;
  label: string;
}

export interface StoreProfileSettingsCardProps {
  storeName: string;
  storeType?: StoreType;
  storeProfile?: StoreProfileConfig;
  onSaved?: (record: StoreRuntimeRecord) => void;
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
  const [logoUrl, setLogoUrl] = useState(storeProfile?.branding.logoUrl ?? "");
  const [stationEdits, setStationEdits] = useState<StationLabelDraft[]>(() =>
    buildStationDrafts(resolvedStations),
  );
  const [enableStationSplit, setEnableStationSplit] =
    useState<boolean>(resolvedStationSplit);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  if (storeName !== prevName || storeProfile !== prevProfile) {
    setPrevName(storeName);
    setPrevProfile(storeProfile);
    setName(storeName);
    setTagline(storeProfile?.branding.tagline ?? "");
    setReceiptFooter(storeProfile?.branding.receiptFooter ?? "");
    setLogoUrl(storeProfile?.branding.logoUrl ?? "");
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
      setFieldError("Nhãn khu vực chế biến KDS phải từ 1 đến 60 ký tự.");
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
        "Tên quán, nhận diện và cấu hình khu vực chế biến KDS đã được áp dụng.",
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
                  Tùy chỉnh khu vực chế biến (KDS)
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Đổi tên hiển thị của các trạm bếp trên KDS và phiếu đơn. Mã
                  trạm (key) được giữ cố định để không làm gián đoạn danh mục.
                </p>
              </div>
            </div>

            {stationEdits.length > 1 && (
              <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
                <span className="text-xs font-medium text-slate-700">
                  Chia quầy KDS
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enableStationSplit}
                  aria-label="Bật hoặc tắt chia khu vực chế biến KDS"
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
                      Nhãn hiển thị trạm
                    </label>
                    <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                      {st.key}
                    </span>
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
