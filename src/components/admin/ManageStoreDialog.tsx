"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Tv,
  UserCheck,
  X,
} from "lucide-react";
import {
  assignStoreOwnerApi,
  deleteStorePayosApi,
  manageStoreKdsApi,
  provisionStoreKdsApi,
  seedStorePresetApi,
  updateAdminStoreApi,
  upsertStorePayosApi,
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
import {
  Badge,
  Button,
  Checkbox,
  Input,
  SegmentedControl,
  Select,
} from "@/components/ui";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "@/hooks/use-animated-dialog-close";

interface ManageStoreDialogProps {
  store: AdminStoreSummary | null;
  storeTypes: AdminStoreTypeOption[];
  onClose: () => void;
  onUpdated: (store: AdminStoreSummary) => void;
}

type DialogTab = "config" | "payos" | "accounts" | "seed";

export const ManageStoreDialog: React.FC<ManageStoreDialogProps> = ({
  store,
  storeTypes,
  onClose,
  onUpdated,
}) => {
  useScrollLock(Boolean(store));

  const titleId = useId();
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
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [kdsEmail, setKdsEmail] = useState("");
  const [kdsPassword, setKdsPassword] = useState("");
  const [showKdsPassword, setShowKdsPassword] = useState(false);
  const [kdsTtlDays, setKdsTtlDays] = useState(30);

  // Seed state
  const [seedSampleTables, setSeedSampleTables] = useState(true);
  const [seedSampleMenu, setSeedSampleMenu] = useState(true);

  // PayOS form state
  const [payosClientId, setPayosClientId] = useState("");
  const [payosApiKey, setPayosApiKey] = useState("");
  const [payosChecksumKey, setPayosChecksumKey] = useState("");
  const [payosAccountNumber, setPayosAccountNumber] = useState("");
  const [payosReturnOrigin, setPayosReturnOrigin] = useState(
    store?.payosConfig?.returnOrigin ?? "",
  );
  const [payosEnabled, setPayosEnabled] = useState(
    store?.payosConfig?.enabled ?? true,
  );
  const [showPayosApiKey, setShowPayosApiKey] = useState(false);
  const [showPayosChecksumKey, setShowPayosChecksumKey] = useState(false);

  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { isClosing, handleAnimatedClose: closeDialog } =
    useAnimatedDialogClose(onClose);
  const handleAnimatedClose = useCallback(() => {
    if (!isBusy) closeDialog();
  }, [isBusy, closeDialog]);

  useEffect(() => {
    if (!store) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBusy) {
        handleAnimatedClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [store, isBusy, handleAnimatedClose]);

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
      const effectiveAcceptingOrders =
        status === "suspended" ? false : acceptingOrders;
      const updated = await updateAdminStoreApi(store.id, {
        name: name.trim(),
        slug: slug.trim() ? slug.trim().toLowerCase() : null,
        storeType,
        status,
        acceptingOrders: effectiveAcceptingOrders,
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
      setName(updated.name);
      setSlug(updated.slug ?? "");
      setStoreType(updated.storeType);
      setStatus(updated.status);
      setAcceptingOrders(updated.acceptingOrders);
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

  const handleSavePayos = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      const updated = await upsertStorePayosApi(store.id, {
        ...(payosClientId.trim() ? { clientId: payosClientId.trim() } : {}),
        ...(payosApiKey.trim() ? { apiKey: payosApiKey.trim() } : {}),
        ...(payosChecksumKey.trim()
          ? { checksumKey: payosChecksumKey.trim() }
          : {}),
        ...(payosAccountNumber.trim()
          ? { accountNumber: payosAccountNumber.trim() }
          : {}),
        ...(payosReturnOrigin.trim()
          ? { returnOrigin: payosReturnOrigin.trim() }
          : {}),
        enabled: payosEnabled,
      });
      onUpdated(updated);
      setPayosClientId("");
      setPayosApiKey("");
      setPayosChecksumKey("");
      setPayosAccountNumber("");
      setPayosReturnOrigin(updated.payosConfig?.returnOrigin ?? "");
      setPayosEnabled(updated.payosConfig?.enabled ?? true);
      setNotice("Đã mã hóa AES-256-GCM và lưu cấu hình PayOS cho quán.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể lưu cấu hình PayOS. Kiểm tra lại định dạng thông tin.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeletePayos = async () => {
    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      const updated = await deleteStorePayosApi(store.id);
      onUpdated(updated);
      setPayosClientId("");
      setPayosApiKey("");
      setPayosChecksumKey("");
      setPayosAccountNumber("");
      setPayosReturnOrigin(updated.payosConfig?.returnOrigin ?? "");
      setPayosEnabled(updated.payosConfig?.enabled ?? true);
      setNotice(
        updated.payosConfig?.source === "env"
          ? "Đã xóa cấu hình PayOS trong DB (hiện đang dùng fallback .env)."
          : "Đã xóa cấu hình PayOS riêng của quán.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể xóa cấu hình PayOS.",
      );
    } finally {
      setIsBusy(false);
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
        className={`w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl border-t border-slate-200 sm:border sm:border-slate-200 shadow-none sm:shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[calc(100dvh-1.5rem)] ${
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
        <div className="px-4 py-3.5 md:px-5 md:py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#35977D] flex items-center justify-center shrink-0">
              <Settings2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id={titleId}
                  className="text-base font-semibold text-slate-900 truncate"
                >
                  {store.name}
                </h2>
                <Badge
                  variant={store.status === "active" ? "success" : "error"}
                  size="sm"
                >
                  {store.status === "active" ? "Đang hoạt động" : "Đang khóa"}
                </Badge>
              </div>
              <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                ID: {store.id}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleAnimatedClose}
            className="w-10 h-10 shrink-0 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Flat Segmented Tabs */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 bg-slate-50/50 shrink-0 overflow-x-auto no-scrollbar">
          <SegmentedControl
            size="sm"
            value={activeTab}
            disabled={isBusy}
            onChange={(nextTab) => {
              setActiveTab(nextTab);
              setError(null);
              setNotice(null);
            }}
            options={[
              { id: "config", label: "Cấu hình & Trạm bếp" },
              {
                id: "payos",
                label: "Thanh toán PayOS",
              },
              {
                id: "accounts",
                label: "Chủ quán & KDS",
                badge: store.kdsDevices.length || undefined,
              },
              { id: "seed", label: "Dữ liệu mẫu" },
            ]}
          />
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 overscroll-contain">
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
                    disabled={isBusy}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Slug
                  </label>
                  <Input
                    value={slug}
                    disabled={isBusy}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="vd: quan-pho-viet"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Loại quán
                  </label>
                  <Select
                    value={storeType}
                    disabled={isBusy}
                    onChange={(e) => setStoreType(e.target.value as StoreType)}
                  >
                    {storeTypes.map((t) => (
                      <option key={t.type} value={t.type}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Trạng thái quán
                  </label>
                  <Select
                    value={status}
                    disabled={isBusy}
                    onChange={(e) => {
                      const nextStatus = e.target.value as StoreStatus;
                      setStatus(nextStatus);
                      if (nextStatus === "suspended") {
                        setAcceptingOrders(false);
                      }
                    }}
                  >
                    <option value="active">Đang hoạt động (Active)</option>
                    <option value="suspended">Tạm khóa (Suspended)</option>
                  </Select>
                </div>
              </div>

              <div className="space-y-2.5 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Danh sách trạm Kitchen / Pha chế
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleAddStation}
                    className="text-xs font-semibold text-[#1D725E] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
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
                        disabled={isBusy}
                        onChange={(e) =>
                          handleStationChange(idx, "key", e.target.value)
                        }
                        placeholder="key (vd: bar)"
                        containerClassName="w-36 shrink-0"
                        className="font-mono text-xs"
                      />
                      <Input
                        value={st.label}
                        disabled={isBusy}
                        onChange={(e) =>
                          handleStationChange(idx, "label", e.target.value)
                        }
                        placeholder="Tên hiển thị (vd: Quầy pha chế)"
                        className="text-xs"
                      />
                      <button
                        type="button"
                        disabled={isBusy || stations.length <= 1}
                        onClick={() => handleRemoveStation(idx)}
                        className="w-9 h-9 shrink-0 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                        aria-label="Xóa trạm"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-slate-200/80">
                <Checkbox
                  size="sm"
                  checked={status === "suspended" ? false : acceptingOrders}
                  disabled={isBusy || status === "suspended"}
                  onCheckedChange={setAcceptingOrders}
                  label={
                    status === "suspended"
                      ? "Cho phép nhận đơn (tự tắt khi tạm khóa)"
                      : "Cho phép nhận đơn"
                  }
                />
                <Checkbox
                  size="sm"
                  checked={enableDineIn}
                  disabled={isBusy}
                  onCheckedChange={setEnableDineIn}
                  label="Bật phục vụ Tại bàn (tab Bàn)"
                />
                <Checkbox
                  size="sm"
                  checked={enableTakeaway}
                  disabled={isBusy}
                  onCheckedChange={setEnableTakeaway}
                  label="Bật Mang đi"
                />
                <Checkbox
                  size="sm"
                  checked={enableStationSplit}
                  disabled={isBusy}
                  onCheckedChange={setEnableStationSplit}
                  label="Chia nhóm món theo trạm"
                />
                <Checkbox
                  size="sm"
                  checked={showSummaryBar}
                  disabled={isBusy}
                  onCheckedChange={setShowSummaryBar}
                  label="KDS: Hiện thanh cộng dồn món"
                />
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <span className="shrink-0 font-medium">Layout KDS:</span>
                  <Select
                    controlSize="sm"
                    value={layoutMode}
                    disabled={isBusy}
                    onChange={(e) =>
                      setLayoutMode(e.target.value as KitchenLayoutMode)
                    }
                  >
                    <option value="batch_summary">Gom mẻ (Phở/Cơm)</option>
                    <option value="ticket_detail">Chi tiết ly (Cafe/Trà)</option>
                  </Select>
                </div>
              </div>

              {enableTakeaway && !store.payosConfigured && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start justify-between gap-3 flex-wrap"
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Quán này chưa có cấu hình PayOS. Khách hàng quét QR Mang
                      đi sẽ chưa thể tạo giao dịch VietQR cho đến khi được gán
                      tài khoản PayOS.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setActiveTab("payos");
                      setError(null);
                      setNotice(null);
                    }}
                    className="text-xs font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700 shrink-0 cursor-pointer"
                  >
                    Cấu hình PayOS ngay →
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Lời chân hóa đơn / Bill in
                </label>
                <Input
                  value={receiptFooter}
                  disabled={isBusy}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  placeholder="Cảm ơn quý khách!"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => handleSaveConfig(true)}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Đặt lại theo mặc định loại quán
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  isLoading={isBusy}
                  onClick={() => handleSaveConfig(false)}
                  leftIcon={<Save className="w-4 h-4" />}
                >
                  Lưu cấu hình quán
                </Button>
              </div>
            </div>
          )}

          {activeTab === "payos" && (
            <div className="space-y-4">
              {/* Current PayOS vault summary */}
              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#35977D]" />
                    <h3 className="text-xs font-bold text-slate-900">
                      Trạng thái cổng PayOS (VietQR Mang đi)
                    </h3>
                  </div>
                  <Badge
                    variant={
                      store.payosConfigured
                        ? "success"
                        : store.payosConfig?.hasDbRecord
                          ? "neutral"
                          : "warning"
                    }
                    size="sm"
                  >
                    {store.payosConfig?.source === "database"
                      ? store.payosConfig.enabled
                        ? "Đang hoạt động (DB)"
                        : "Đang tạm tắt (DB)"
                      : store.payosConfig?.source === "env"
                        ? "Đang dùng .env"
                        : "Chưa cấu hình"}
                  </Badge>
                </div>

                {store.payosConfig && store.payosConfig.source !== "none" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600 pt-1">
                    <div>
                      <span className="text-slate-400 block text-[11px]">
                        Client ID
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {store.payosConfig.clientIdMasked ?? "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">
                        Số tài khoản
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {store.payosConfig.accountNumberMasked ?? "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">
                        Return Origin
                      </span>
                      <span className="font-mono text-slate-800 truncate block">
                        {store.payosConfig.returnOrigin ?? "—"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Quán chưa có thông tin PayOS. Điền thông tin bên dưới để
                    kích hoạt thanh toán chuyển khoản VietQR cho đơn Mang đi mà
                    không cần sửa file cấu hình server.
                  </p>
                )}
              </div>

              <form
                onSubmit={handleSavePayos}
                className="p-4 rounded-xl border border-slate-200/80 space-y-3.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      PayOS Client ID
                    </label>
                    <Input
                      value={payosClientId}
                      required={!store.payosConfig?.hasDbRecord}
                      disabled={isBusy}
                      onChange={(e) => setPayosClientId(e.target.value)}
                      placeholder={
                        store.payosConfig?.hasDbRecord
                          ? "Để trống để giữ nguyên Client ID hiện tại"
                          : "Nhập Client ID từ PayOS"
                      }
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Số tài khoản nhận tiền (4–40 chữ số)
                    </label>
                    <Input
                      value={payosAccountNumber}
                      required={!store.payosConfig?.hasDbRecord}
                      disabled={isBusy}
                      inputMode="numeric"
                      onChange={(e) => setPayosAccountNumber(e.target.value)}
                      placeholder={
                        store.payosConfig?.hasDbRecord
                          ? "Để trống để giữ nguyên số tài khoản"
                          : "vd: 190368686868"
                      }
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      PayOS API Key
                    </label>
                    <Input
                      type={showPayosApiKey ? "text" : "password"}
                      value={payosApiKey}
                      required={!store.payosConfig?.hasDbRecord}
                      disabled={isBusy}
                      autoComplete="new-password"
                      onChange={(e) => setPayosApiKey(e.target.value)}
                      placeholder={
                        store.payosConfig?.hasDbRecord
                          ? "Để trống để giữ nguyên API Key đã mã hóa"
                          : "Nhập API Key từ PayOS"
                      }
                      leftIcon={
                        <KeyRound className="w-4 h-4" aria-hidden="true" />
                      }
                      rightIconClassName="right-1"
                      rightIcon={
                        <button
                          type="button"
                          onClick={() => setShowPayosApiKey((v) => !v)}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                          aria-label={
                            showPayosApiKey ? "Ẩn API Key" : "Hiện API Key"
                          }
                        >
                          {showPayosApiKey ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      PayOS Checksum Key
                    </label>
                    <Input
                      type={showPayosChecksumKey ? "text" : "password"}
                      value={payosChecksumKey}
                      required={!store.payosConfig?.hasDbRecord}
                      disabled={isBusy}
                      autoComplete="new-password"
                      onChange={(e) => setPayosChecksumKey(e.target.value)}
                      placeholder={
                        store.payosConfig?.hasDbRecord
                          ? "Để trống để giữ nguyên Checksum Key đã mã hóa"
                          : "Nhập Checksum Key từ PayOS"
                      }
                      leftIcon={
                        <Lock className="w-4 h-4" aria-hidden="true" />
                      }
                      rightIconClassName="right-1"
                      rightIcon={
                        <button
                          type="button"
                          onClick={() => setShowPayosChecksumKey((v) => !v)}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                          aria-label={
                            showPayosChecksumKey
                              ? "Ẩn Checksum Key"
                              : "Hiện Checksum Key"
                          }
                        >
                          {showPayosChecksumKey ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Return Origin (tùy chọn — mặc định lấy theo tên miền hệ
                    thống)
                  </label>
                  <Input
                    value={payosReturnOrigin}
                    disabled={isBusy}
                    onChange={(e) => setPayosReturnOrigin(e.target.value)}
                    placeholder="https://ten-mien-cua-ban.vn (để trống dùng mặc định)"
                    className="font-mono text-xs"
                  />
                </div>

                <Checkbox
                  size="sm"
                  checked={payosEnabled}
                  disabled={isBusy}
                  onCheckedChange={setPayosEnabled}
                  label="Kích hoạt cổng PayOS cho quán này"
                />

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-start gap-2">
                  <Lock className="w-3.5 h-3.5 text-[#35977D] shrink-0 mt-0.5" />
                  <span>
                    API Key và Checksum Key được mã hóa AES-256-GCM trên server
                    theo đúng ID quán trước khi lưu vào bảng riêng và không bao
                    giờ trả lại trình duyệt.
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  {store.payosConfig?.hasDbRecord ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={handleDeletePayos}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      Xóa cấu hình riêng
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    isLoading={isBusy}
                    leftIcon={<Save className="w-4 h-4" />}
                  >
                    Lưu cấu hình PayOS
                  </Button>
                </div>
              </form>
            </div>
          )}

          {activeTab === "accounts" && (
            <div className="space-y-4">
              {/* Owner assignment */}
              <form
                onSubmit={handleAssignOwner}
                className="p-4 rounded-xl border border-slate-200/80 space-y-3"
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
                    disabled={isBusy}
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="Email chủ quán"
                    leftIcon={<Mail className="w-4 h-4" aria-hidden="true" />}
                  />
                  <Input
                    type={showOwnerPassword ? "text" : "password"}
                    disabled={isBusy}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Mật khẩu mới (bỏ trống nếu giữ cũ)"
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
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                >
                  Cập nhật / Đổi chủ quán
                </Button>
              </form>

              {/* KDS devices */}
              <div className="p-4 rounded-xl border border-slate-200/80 space-y-4">
                <div className="flex items-center gap-2">
                  <Tv className="w-4 h-4 text-[#35977D]" />
                  <h3 className="text-xs font-bold text-slate-900">
                    Thiết bị màn hình Kitchen ({store.kdsDevices.length})
                  </h3>
                </div>

                {store.kdsDevices.length > 0 && (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/50">
                    {store.kdsDevices.map((dev) => (
                      <div
                        key={dev.authUserId}
                        className="p-3 flex flex-wrap items-center justify-between gap-2"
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
                              {dev.active
                                ? "Đang hoạt động"
                                : "Đã thu hồi / hết hạn"}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={isBusy}
                            onClick={() =>
                              handleManageKds(dev.authUserId, "renew")
                            }
                          >
                            Gia hạn 30 ngày
                          </Button>
                          {dev.active && (
                            <Button
                              type="button"
                              variant="danger"
                              size="xs"
                              disabled={isBusy}
                              onClick={() =>
                                handleManageKds(dev.authUserId, "revoke")
                              }
                            >
                              Thu hồi
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={handleProvisionKds}
                  className="pt-3 border-t border-slate-100 space-y-3"
                >
                  <div className="text-xs font-semibold text-slate-700">
                    Cấp thêm tài khoản KDS cho quán
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Input
                      type="email"
                      required
                      disabled={isBusy}
                      value={kdsEmail}
                      onChange={(e) => setKdsEmail(e.target.value)}
                      placeholder="kds-bep@quan.vn"
                      leftIcon={<Mail className="w-4 h-4" aria-hidden="true" />}
                    />
                    <Input
                      type={showKdsPassword ? "text" : "password"}
                      required
                      disabled={isBusy}
                      value={kdsPassword}
                      onChange={(e) => setKdsPassword(e.target.value)}
                      placeholder="Mật khẩu (>= 12 ký tự)"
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
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      disabled={isBusy}
                      value={kdsTtlDays}
                      onChange={(e) => setKdsTtlDays(Number(e.target.value))}
                      placeholder="Số ngày (30)"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isBusy}
                  >
                    Cấp tài khoản KDS
                  </Button>
                </form>
              </div>
            </div>
          )}

          {activeTab === "seed" && (
            <div className="p-4 rounded-xl border border-slate-200/80 space-y-4">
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

              <div className="flex flex-col sm:flex-row gap-4 py-2">
                <Checkbox
                  size="sm"
                  checked={seedSampleTables}
                  disabled={isBusy}
                  onCheckedChange={setSeedSampleTables}
                  label="Seed bàn & QR mẫu"
                />
                <Checkbox
                  size="sm"
                  checked={seedSampleMenu}
                  disabled={isBusy}
                  onCheckedChange={setSeedSampleMenu}
                  label="Seed danh mục & món mẫu"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Nếu quán đang có danh mục trùng tên với preset, hệ thống sẽ giữ
                  nguyên danh mục hiện có.
                </span>
              </div>

              <Button
                type="button"
                variant="primary"
                size="md"
                isLoading={isBusy}
                disabled={!seedSampleTables && !seedSampleMenu}
                onClick={handleSeedPreset}
                leftIcon={<Sparkles className="w-4 h-4" />}
              >
                Chạy Seed dữ liệu mẫu
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
