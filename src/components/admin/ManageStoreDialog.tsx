"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Tv,
  UserCheck,
  X,
} from "lucide-react";
import {
  assignStoreOwnerApi,
  manageStoreKdsApi,
  provisionStoreKdsApi,
  seedStorePresetApi,
  updateAdminStoreApi,
} from "@/features/admin/api-client";
import type {
  AdminStoreSummary,
  AdminStoreTypeOption,
} from "@/types/contracts/admin";
import type {
  KitchenLayoutMode,
  KitchenStationConfig,
  StoreStatus,
  StoreType,
} from "@/types/contracts/store-profile";
import { Input } from "@/components/ui";

interface ManageStoreDialogProps {
  store: AdminStoreSummary | null;
  storeTypes: AdminStoreTypeOption[];
  onClose: () => void;
  onUpdated: (store: AdminStoreSummary) => void;
}

type DialogTab = "config" | "accounts" | "seed";

export const ManageStoreDialog: React.FC<ManageStoreDialogProps> = ({
  store,
  storeTypes,
  onClose,
  onUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<DialogTab>("config");
  const [name, setName] = useState(store?.name ?? "");
  const [slug, setSlug] = useState(store?.slug ?? "");
  const [storeType, setStoreType] = useState<StoreType>(
    store?.storeType ?? "pho_noodle",
  );
  const [status, setStatus] = useState<StoreStatus>(store?.status ?? "active");
  const [acceptingOrders, setAcceptingOrders] = useState(
    store?.acceptingOrders ?? true,
  );
  const [stations, setStations] = useState<KitchenStationConfig[]>(
    store?.profileConfig.kitchen.stations ?? [],
  );
  const [showSummaryBar, setShowSummaryBar] = useState(
    store?.profileConfig.kitchen.showSummaryBar ?? true,
  );
  const [layoutMode, setLayoutMode] = useState<KitchenLayoutMode>(
    store?.profileConfig.kitchen.layoutMode ?? "batch_summary",
  );
  const [enableDineIn, setEnableDineIn] = useState(
    store?.profileConfig.features.enableDineIn ?? true,
  );
  const [enableTakeaway, setEnableTakeaway] = useState(
    store?.profileConfig.features.enableTakeaway ?? true,
  );
  const [enableStationSplit, setEnableStationSplit] = useState(
    store?.profileConfig.features.enableStationSplit ?? true,
  );
  const [receiptFooter, setReceiptFooter] = useState(
    store?.profileConfig.branding.receiptFooter ?? "",
  );

  // Accounts form state
  const [ownerEmail, setOwnerEmail] = useState(store?.owner?.email ?? "");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [kdsEmail, setKdsEmail] = useState("");
  const [kdsPassword, setKdsPassword] = useState("");
  const [kdsTtlDays, setKdsTtlDays] = useState(30);

  // Seed state
  const [seedSampleTables, setSeedSampleTables] = useState(true);
  const [seedSampleMenu, setSeedSampleMenu] = useState(true);

  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!store) return null;

  const handleAddStation = () => {
    const idx = stations.length + 1;
    setStations((prev) => [
      ...prev,
      {
        key: `station_${idx}`,
        label: `Trạm ${idx}`,
        categoryKeywords: [],
        itemKeywords: [],
      },
    ]);
  };

  const handleStationChange = (
    index: number,
    field: "key" | "label",
    value: string,
  ) => {
    setStations((prev) =>
      prev.map((st, idx) => (idx === index ? { ...st, [field]: value } : st)),
    );
  };

  const handleRemoveStation = (index: number) => {
    if (stations.length <= 1) return;
    setStations((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveConfig = async (resetToPreset = false) => {
    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      const updated = await updateAdminStoreApi(store.id, {
        name: name.trim(),
        slug: slug.trim() ? slug.trim().toLowerCase() : null,
        storeType,
        status,
        acceptingOrders,
        resetProfileToPreset: resetToPreset,
        ...(resetToPreset
          ? {}
          : {
              profileConfig: {
                branding: {
                  receiptFooter: receiptFooter.trim() || null,
                },
                kitchen: {
                  stations,
                  defaultStationKey: stations[0]?.key ?? "main",
                  showSummaryBar,
                  layoutMode,
                },
                features: {
                  enableDineIn,
                  enableTakeaway,
                  enableStationSplit,
                },
              },
            }),
      });
      setStations(updated.profileConfig.kitchen.stations);
      setShowSummaryBar(updated.profileConfig.kitchen.showSummaryBar);
      setLayoutMode(updated.profileConfig.kitchen.layoutMode);
      setEnableDineIn(updated.profileConfig.features.enableDineIn);
      setEnableTakeaway(updated.profileConfig.features.enableTakeaway);
      setEnableStationSplit(updated.profileConfig.features.enableStationSplit);
      setReceiptFooter(updated.profileConfig.branding.receiptFooter ?? "");
      onUpdated(updated);
      setNotice(
        resetToPreset
          ? "Đã đặt lại cấu hình mặc định theo loại quán."
          : "Đã lưu cấu hình quán.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể cập nhật quán.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleAssignOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      const updated = await assignStoreOwnerApi(store.id, {
        email: ownerEmail.trim().toLowerCase(),
        ...(ownerPassword ? { password: ownerPassword } : {}),
      });
      setOwnerPassword("");
      onUpdated(updated);
      setNotice("Đã cập nhật tài khoản chủ quán.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể gán tài khoản chủ quán.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleProvisionKds = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      const updated = await provisionStoreKdsApi(store.id, {
        email: kdsEmail.trim().toLowerCase(),
        password: kdsPassword,
        ttlDays: Number(kdsTtlDays) || 30,
      });
      setKdsEmail("");
      setKdsPassword("");
      onUpdated(updated);
      setNotice("Đã cấp tài khoản thiết bị KDS cho quán.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể cấp tài khoản KDS.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleManageKds = async (
    authUserId: string,
    action: "revoke" | "renew",
  ) => {
    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      const updated = await manageStoreKdsApi(store.id, {
        authUserId,
        action,
        ...(action === "renew" ? { ttlDays: 30 } : {}),
      });
      onUpdated(updated);
      setNotice(
        action === "revoke"
          ? "Đã thu hồi quyền thiết bị KDS."
          : "Đã gia hạn thiết bị KDS thêm 30 ngày.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể cập nhật KDS.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSeedPreset = async () => {
    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      const result = await seedStorePresetApi(store.id, {
        storeType,
        seedSampleTables,
        seedSampleMenu,
      });
      onUpdated(result.store);
      setNotice(
        `Đã seed mẫu: +${result.summary.tablesCreated} bàn, +${result.summary.categoriesCreated} danh mục, +${result.summary.itemsCreated} món.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể seed dữ liệu mẫu.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1.5px] p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Quản lý ${store.name}`}
    >
      <div className="w-full max-w-3xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {store.name}
              </h2>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  store.status === "active"
                    ? "bg-emerald-50 text-[#1D725E]"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {store.status === "active" ? "Đang hoạt động" : "Đang khóa"}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400 mt-0.5">
              ID: {store.id}
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-slate-100 flex items-center gap-2 shrink-0">
          {(
            [
              { id: "config", label: "Cấu hình & Trạm bếp" },
              { id: "accounts", label: "Chủ quán & KDS" },
              { id: "seed", label: "Dữ liệu mẫu" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setError(null);
                setNotice(null);
              }}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "border-[#35977D] text-[#1D725E]"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {activeTab === "config" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Tên quán
                  </label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Slug
                  </label>
                  <Input
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="vd: quan-pho-viet"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Loại quán
                  </label>
                  <select
                    value={storeType}
                    onChange={(e) => setStoreType(e.target.value as StoreType)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3 text-sm bg-white"
                  >
                    {storeTypes.map((t) => (
                      <option key={t.type} value={t.type}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Trạng thái quán
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StoreStatus)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3 text-sm bg-white"
                  >
                    <option value="active">Đang hoạt động (Active)</option>
                    <option value="suspended">Tạm khóa (Suspended)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Danh sách trạm Kitchen / Pha chế
                  </span>
                  <button
                    type="button"
                    onClick={handleAddStation}
                    className="text-xs font-semibold text-[#1D725E] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm trạm
                  </button>
                </div>

                <div className="space-y-2">
                  {stations.map((st, idx) => (
                    <div key={`${st.key}-${idx}`} className="flex items-center gap-2">
                      <Input
                        value={st.key}
                        onChange={(e) =>
                          handleStationChange(idx, "key", e.target.value)
                        }
                        placeholder="key (vd: bar)"
                        className="w-36 font-mono text-xs"
                      />
                      <Input
                        value={st.label}
                        onChange={(e) =>
                          handleStationChange(idx, "label", e.target.value)
                        }
                        placeholder="Tên hiển thị (vd: Quầy pha chế)"
                        className="flex-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={stations.length <= 1}
                        onClick={() => handleRemoveStation(idx)}
                        className="w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 flex items-center justify-center"
                        aria-label="Xóa trạm"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl border border-slate-200">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptingOrders}
                    onChange={(e) => setAcceptingOrders(e.target.checked)}
                    className="w-4 h-4 accent-[#35977D]"
                  />
                  <span>Cho phép nhận đơn</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableDineIn}
                    onChange={(e) => setEnableDineIn(e.target.checked)}
                    className="w-4 h-4 accent-[#35977D]"
                  />
                  <span>Bật phục vụ Tại bàn (tab Bàn)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableTakeaway}
                    onChange={(e) => setEnableTakeaway(e.target.checked)}
                    className="w-4 h-4 accent-[#35977D]"
                  />
                  <span>Bật Mang đi</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableStationSplit}
                    onChange={(e) => setEnableStationSplit(e.target.checked)}
                    className="w-4 h-4 accent-[#35977D]"
                  />
                  <span>Chia nhóm món theo trạm</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSummaryBar}
                    onChange={(e) => setShowSummaryBar(e.target.checked)}
                    className="w-4 h-4 accent-[#35977D]"
                  />
                  <span>KDS: Hiện thanh cộng dồn món</span>
                </label>
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <span className="shrink-0">Layout KDS:</span>
                  <select
                    value={layoutMode}
                    onChange={(e) =>
                      setLayoutMode(e.target.value as KitchenLayoutMode)
                    }
                    className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white"
                  >
                    <option value="batch_summary">Gom mẻ (Phở/Cơm)</option>
                    <option value="ticket_detail">Chi tiết ly (Cafe/Trà)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Lời chân hóa đơn / Bill in
                </label>
                <Input
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  placeholder="Cảm ơn quý khách!"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSaveConfig(true)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Đặt lại theo mặc định loại quán
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSaveConfig(false)}
                  className="px-5 py-2.5 rounded-xl bg-[#35977D] hover:bg-[#2a7d67] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Lưu cấu hình quán
                </button>
              </div>
            </div>
          )}

          {activeTab === "accounts" && (
            <div className="space-y-5">
              {/* Owner assignment */}
              <form
                onSubmit={handleAssignOwner}
                className="p-4 rounded-2xl border border-slate-200 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#35977D]" />
                  <h3 className="text-xs font-bold text-slate-900">
                    Chủ quán hiện tại (1 quán = 1 chủ)
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500">
                  Hiện tại:{" "}
                  <span className="font-semibold text-slate-800">
                    {store.owner?.email ?? "Chưa gán chủ quán"}
                  </span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="Email chủ quán"
                  />
                  <Input
                    type="password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Mật khẩu mới (bỏ trống nếu giữ cũ)"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  Cập nhật / Đổi chủ quán
                </button>
              </form>

              {/* KDS devices */}
              <div className="p-4 rounded-2xl border border-slate-200 space-y-4">
                <div className="flex items-center gap-2">
                  <Tv className="w-4 h-4 text-[#35977D]" />
                  <h3 className="text-xs font-bold text-slate-900">
                    Thiết bị màn hình Kitchen ({store.kdsDevices.length})
                  </h3>
                </div>

                {store.kdsDevices.length > 0 && (
                  <div className="space-y-2">
                    {store.kdsDevices.map((dev) => (
                      <div
                        key={dev.authUserId}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-semibold text-slate-800">
                            {dev.email ?? dev.authUserId}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Hết hạn:{" "}
                            {new Date(dev.expiresAt).toLocaleDateString("vi-VN")}{" "}
                            ·{" "}
                            <span
                              className={
                                dev.active
                                  ? "text-emerald-700 font-semibold"
                                  : "text-rose-600 font-semibold"
                              }
                            >
                              {dev.active ? "Đang hoạt động" : "Đã thu hồi / hết hạn"}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleManageKds(dev.authUserId, "renew")
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Gia hạn 30 ngày
                          </button>
                          {dev.active && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleManageKds(dev.authUserId, "revoke")
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              Thu hồi
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={handleProvisionKds}
                  className="pt-2 border-t border-slate-100 space-y-3"
                >
                  <div className="text-xs font-semibold text-slate-700">
                    Cấp thêm tài khoản KDS cho quán
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Input
                      type="email"
                      required
                      value={kdsEmail}
                      onChange={(e) => setKdsEmail(e.target.value)}
                      placeholder="kds-bep@quan.vn"
                    />
                    <Input
                      type="password"
                      required
                      value={kdsPassword}
                      onChange={(e) => setKdsPassword(e.target.value)}
                      placeholder="Mật khẩu (>= 12 ký tự)"
                    />
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      value={kdsTtlDays}
                      onChange={(e) => setKdsTtlDays(Number(e.target.value))}
                      placeholder="Số ngày (30)"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="px-4 py-2 rounded-xl bg-[#35977D] hover:bg-[#2a7d67] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    Cấp tài khoản KDS
                  </button>
                </form>
              </div>
            </div>
          )}

          {activeTab === "seed" && (
            <div className="p-4 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#35977D] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Khởi tạo dữ liệu mẫu theo loại quán ({storeType})
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Thao tác này chỉ bổ sung bàn, mã QR hoặc danh mục/món chưa tồn
                    tại (an toàn, không ghi đè dữ liệu chủ quán đã sửa).
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedSampleTables}
                    onChange={(e) => setSeedSampleTables(e.target.checked)}
                    className="w-4 h-4 accent-[#35977D]"
                  />
                  <span>Seed bàn & QR mẫu</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedSampleMenu}
                    onChange={(e) => setSeedSampleMenu(e.target.checked)}
                    className="w-4 h-4 accent-[#35977D]"
                  />
                  <span>Seed danh mục & món mẫu</span>
                </label>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Nếu quán đang có danh mục trùng tên với preset, hệ thống sẽ giữ
                  nguyên danh mục hiện có.
                </span>
              </div>

              <button
                type="button"
                disabled={isBusy || (!seedSampleTables && !seedSampleMenu)}
                onClick={handleSeedPreset}
                className="px-4 py-2.5 rounded-xl bg-[#35977D] hover:bg-[#2a7d67] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Chạy Seed dữ liệu mẫu
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
