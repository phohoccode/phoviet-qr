"use client";

import React, { useState } from "react";
import { AlertCircle, Loader2, Plus, Store, X } from "lucide-react";
import { createAdminStoreApi } from "@/features/admin/api-client";
import type {
  AdminStoreSummary,
  AdminStoreTypeOption,
} from "@/types/contracts/admin";
import type { StoreType } from "@/types/contracts/store-profile";
import { Input } from "@/components/ui";

interface CreateStoreDialogProps {
  isOpen: boolean;
  storeTypes: AdminStoreTypeOption[];
  onClose: () => void;
  onCreated: (store: AdminStoreSummary) => void;
}

export const CreateStoreDialog: React.FC<CreateStoreDialogProps> = ({
  isOpen,
  storeTypes,
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [storeType, setStoreType] = useState<StoreType>("pho_noodle");
  const [seedSampleTables, setSeedSampleTables] = useState(true);
  const [seedSampleMenu, setSeedSampleMenu] = useState(true);
  const [createOwner, setCreateOwner] = useState(true);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [createKds, setCreateKds] = useState(false);
  const [kdsEmail, setKdsEmail] = useState("");
  const [kdsPassword, setKdsPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedPreset =
    storeTypes.find((t) => t.type === storeType) ?? storeTypes[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Vui lòng nhập tên quán.");
      return;
    }

    if (createOwner && (!ownerEmail.trim() || ownerPassword.length < 8)) {
      setError("Tài khoản chủ quán cần email hợp lệ và mật khẩu tối thiểu 8 ký tự.");
      return;
    }

    if (createKds && (!kdsEmail.trim() || kdsPassword.length < 12)) {
      setError("Tài khoản KDS cần email hợp lệ và mật khẩu tối thiểu 12 ký tự.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createAdminStoreApi({
        name: trimmedName,
        slug: slug.trim() ? slug.trim().toLowerCase() : null,
        storeType,
        seedSampleTables,
        seedSampleMenu,
        ...(createOwner
          ? {
              owner: {
                email: ownerEmail.trim().toLowerCase(),
                password: ownerPassword,
              },
            }
          : {}),
        ...(createKds
          ? {
              kds: {
                email: kdsEmail.trim().toLowerCase(),
                password: kdsPassword,
                ttlDays: 30,
              },
            }
          : {}),
      });
      setName("");
      setSlug("");
      setOwnerEmail("");
      setOwnerPassword("");
      setKdsEmail("");
      setKdsPassword("");
      onCreated(result.store);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể tạo quán mới.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1.5px] p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Tạo quán mới"
    >
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center">
              <Store className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Tạo quán mới theo mô hình
              </h2>
              <p className="text-xs text-slate-500">
                Chọn loại quán để tự động nạp cấu hình bếp, tính năng và dữ liệu mẫu.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 space-y-5 max-h-[82dvh] overflow-y-auto"
        >
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Tên quán *
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Cà phê Mộc Sài Gòn"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Slug định danh (tùy chọn)
              </label>
              <Input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="vd: cafe-moc-saigon"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Loại quán (Preset)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {storeTypes.map((preset) => {
                const active = preset.type === storeType;
                return (
                  <button
                    key={preset.type}
                    type="button"
                    onClick={() => setStoreType(preset.type)}
                    className={`text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                      active
                        ? "border-[#35977D] bg-[#E8F4F0]/60 ring-1 ring-[#35977D]"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {preset.label}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {preset.defaultProfile.kitchen.stations.length} trạm
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {selectedPreset && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-600 flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700">
                  Trạm bếp mặc định:
                </span>
                {selectedPreset.defaultProfile.kitchen.stations.map((st) => (
                  <span
                    key={st.key}
                    className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-medium"
                  >
                    {st.label} ({st.key})
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={seedSampleTables}
                onChange={(e) => setSeedSampleTables(e.target.checked)}
                className="w-4 h-4 accent-[#35977D]"
              />
              <span>Tạo sẵn bàn & mã QR mẫu</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={seedSampleMenu}
                onChange={(e) => setSeedSampleMenu(e.target.checked)}
                className="w-4 h-4 accent-[#35977D]"
              />
              <span>Seed thực đơn mẫu theo loại quán</span>
            </label>
          </div>

          {/* Owner Account */}
          <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-bold text-slate-900">
                Cấp tài khoản Chủ quán (1 quán = 1 chủ)
              </span>
              <input
                type="checkbox"
                checked={createOwner}
                onChange={(e) => setCreateOwner(e.target.checked)}
                className="w-4 h-4 accent-[#35977D]"
              />
            </label>
            {createOwner && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <Input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="owner@quancafe.vn"
                />
                <Input
                  type="password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Mật khẩu (>= 8 ký tự)"
                />
              </div>
            )}
          </div>

          {/* Optional KDS Account */}
          <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-bold text-slate-900">
                Cấp sẵn tài khoản màn hình Kitchen (tùy chọn)
              </span>
              <input
                type="checkbox"
                checked={createKds}
                onChange={(e) => setCreateKds(e.target.checked)}
                className="w-4 h-4 accent-[#35977D]"
              />
            </label>
            {createKds && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <Input
                  type="email"
                  value={kdsEmail}
                  onChange={(e) => setKdsEmail(e.target.value)}
                  placeholder="kds@quancafe.vn"
                />
                <Input
                  type="password"
                  value={kdsPassword}
                  onChange={(e) => setKdsPassword(e.target.value)}
                  placeholder="Mật khẩu KDS (>= 12 ký tự)"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-[#35977D] hover:bg-[#2a7d67] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tạo...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Tạo quán mới</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
