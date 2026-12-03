"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Plus,
  Store,
  X,
} from "lucide-react";
import { createAdminStoreApi } from "@/features/admin/api-client";
import type {
  AdminStoreSummary,
  AdminStoreTypeOption,
} from "@/types/contracts/admin";
import type { StoreType } from "@/types/contracts/store-profile";
import { Badge, Button, Checkbox, Input } from "@/components/ui";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "@/hooks/use-animated-dialog-close";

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
  useScrollLock(isOpen);

  const titleId = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [storeType, setStoreType] = useState<StoreType>("pho_noodle");
  const [seedSampleTables, setSeedSampleTables] = useState(true);
  const [seedSampleMenu, setSeedSampleMenu] = useState(true);
  const [createOwner, setCreateOwner] = useState(true);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [createKds, setCreateKds] = useState(false);
  const [kdsEmail, setKdsEmail] = useState("");
  const [kdsPassword, setKdsPassword] = useState("");
  const [showKdsPassword, setShowKdsPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { isClosing, handleAnimatedClose: closeDialog } =
    useAnimatedDialogClose(onClose);
  const handleAnimatedClose = useCallback(() => {
    if (!isSubmitting) closeDialog();
  }, [isSubmitting, closeDialog]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        handleAnimatedClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isSubmitting, handleAnimatedClose]);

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
      setError(
        "Tài khoản chủ quán cần email hợp lệ và mật khẩu tối thiểu 8 ký tự.",
      );
      return;
    }

    if (createKds && (!kdsEmail.trim() || kdsPassword.length < 12)) {
      setError(
        "Tài khoản KDS cần email hợp lệ và mật khẩu tối thiểu 12 ký tự.",
      );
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
      closeDialog();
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
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs overflow-y-auto ${
        isClosing
          ? "animate-dialog-backdrop-out"
          : "animate-dialog-backdrop-in"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={handleAnimatedClose}
    >
      <div
        className={`w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border-t border-slate-200 sm:border sm:border-slate-200 shadow-none overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[calc(100dvh-1.5rem)] ${
          isClosing
            ? "animate-sheet-slide-down sm:animate-dialog-card-out"
            : "animate-sheet-slide-up sm:animate-dialog-card-in"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0 bg-white">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Store className="w-4 h-4 text-[#1D725E] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-base font-bold text-slate-900 truncate"
              >
                Tạo quán mới theo mô hình
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Chọn loại quán để tự động nạp cấu hình bếp, tính năng và dữ liệu mẫu.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="w-9 h-9 shrink-0 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          <div className="px-5 py-2 overflow-y-auto flex-1 overscroll-contain divide-y divide-slate-200/80">
            {error && (
              <div
                role="alert"
                className="my-3 py-2.5 px-3 border-l-2 border-rose-500 bg-rose-50/70 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* 1. Basic Info */}
            <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Tên quán <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={name}
                  disabled={isSubmitting}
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
                  disabled={isSubmitting}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="vd: cafe-moc-saigon"
                />
              </div>
            </div>

            {/* 2. Preset Selection — flat selectable list */}
            <div className="py-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="block text-xs font-semibold text-slate-700">
                  Loại quán (Preset)
                </label>
                {selectedPreset && (
                  <span className="text-[11px] text-slate-500">
                    Trạm mặc định:{" "}
                    <strong className="font-semibold text-slate-700">
                      {selectedPreset.defaultProfile.kitchen.stations
                        .map((st) => `${st.label} (${st.key})`)
                        .join(" · ")}
                    </strong>
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {storeTypes.map((preset) => {
                  const active = preset.type === storeType;
                  return (
                    <button
                      key={preset.type}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setStoreType(preset.type)}
                      className={`text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? "border-[#35977D] bg-[#E8F4F0]/50"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {preset.label}
                        </span>
                        <Badge
                          variant={active ? "success" : "neutral"}
                          size="sm"
                        >
                          {preset.defaultProfile.kitchen.stations.length} trạm
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Sample Seed Toggles */}
            <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Checkbox
                checked={seedSampleTables}
                disabled={isSubmitting}
                onCheckedChange={setSeedSampleTables}
                label="Tạo sẵn bàn & mã QR mẫu"
              />
              <Checkbox
                checked={seedSampleMenu}
                disabled={isSubmitting}
                onCheckedChange={setSeedSampleMenu}
                label="Seed thực đơn mẫu theo loại quán"
              />
            </div>

            {/* 4. Owner Account — flat section, zero box */}
            <div className="py-4 space-y-3">
              <Checkbox
                checked={createOwner}
                disabled={isSubmitting}
                onCheckedChange={setCreateOwner}
                label={
                  <span className="block text-xs font-bold leading-4 text-slate-900">
                    Cấp tài khoản Chủ quán (1 quán = 1 chủ)
                  </span>
                }
              />
              {createOwner && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <Input
                    type="email"
                    disabled={isSubmitting}
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@quancafe.vn"
                    leftIcon={<Mail className="w-4 h-4" aria-hidden="true" />}
                  />
                  <Input
                    type={showOwnerPassword ? "text" : "password"}
                    disabled={isSubmitting}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Mật khẩu (>= 8 ký tự)"
                    leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
                    rightIconClassName="right-1"
                    rightIcon={
                      <button
                        type="button"
                        onClick={() => setShowOwnerPassword((v) => !v)}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                        aria-label={
                          showOwnerPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                        }
                      >
                        {showOwnerPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    }
                  />
                </div>
              )}
            </div>

            {/* 5. Optional KDS Account — flat section, zero box */}
            <div className="py-4 space-y-3">
              <Checkbox
                checked={createKds}
                disabled={isSubmitting}
                onCheckedChange={setCreateKds}
                label={
                  <span className="block text-xs font-bold leading-4 text-slate-900">
                    Cấp sẵn tài khoản màn hình Kitchen (tùy chọn)
                  </span>
                }
              />
              {createKds && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <Input
                    type="email"
                    disabled={isSubmitting}
                    value={kdsEmail}
                    onChange={(e) => setKdsEmail(e.target.value)}
                    placeholder="kds@quancafe.vn"
                    leftIcon={<Mail className="w-4 h-4" aria-hidden="true" />}
                  />
                  <Input
                    type={showKdsPassword ? "text" : "password"}
                    disabled={isSubmitting}
                    value={kdsPassword}
                    onChange={(e) => setKdsPassword(e.target.value)}
                    placeholder="Mật khẩu KDS (>= 12 ký tự)"
                    leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
                    rightIconClassName="right-1"
                    rightIcon={
                      <button
                        type="button"
                        onClick={() => setShowKdsPassword((v) => !v)}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                        aria-label={
                          showKdsPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                        }
                      >
                        {showKdsPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    }
                  />
                </div>
              )}
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end gap-2.5 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={isSubmitting}
              onClick={handleAnimatedClose}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSubmitting}
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              {isSubmitting ? "Đang tạo quán..." : "Tạo quán ngay"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
