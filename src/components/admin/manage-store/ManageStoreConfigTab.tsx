"use client";

import React, { useRef, useState } from "react";
import { AlertCircle, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { updateAdminStoreApi } from "@/features/admin/api-client";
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
import { Button, Checkbox, Input, Select } from "@/components/ui";

interface StationDraft extends KitchenStationConfig {
  uid: string;
}

export interface ManageStoreConfigTabProps {
  store: AdminStoreSummary;
  storeTypes: AdminStoreTypeOption[];
  isBusy: boolean;
  onBusyChange: (busy: boolean) => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
  onUpdated: (store: AdminStoreSummary) => void;
  onGoToPayosTab: () => void;
}

function createStationDrafts(
  items: KitchenStationConfig[],
  prefix: string,
): StationDraft[] {
  return items.map((st, idx) => ({ ...st, uid: `${prefix}-${idx}` }));
}

export const ManageStoreConfigTab: React.FC<ManageStoreConfigTabProps> = ({
  store,
  storeTypes,
  isBusy,
  onBusyChange,
  onError,
  onNotice,
  onUpdated,
  onGoToPayosTab,
}) => {
  const nextUidRef = useRef(0);

  const [name, setName] = useState(store.name);
  const [slug, setSlug] = useState(store.slug ?? "");
  const [storeType, setStoreType] = useState<StoreType>(store.storeType);
  const [status, setStatus] = useState<StoreStatus>(store.status);
  const [acceptingOrders, setAcceptingOrders] = useState(store.acceptingOrders);
  const [stations, setStations] = useState<StationDraft[]>(() =>
    createStationDrafts(store.profileConfig.kitchen.stations, "init"),
  );
  const [showSummaryBar, setShowSummaryBar] = useState(
    store.profileConfig.kitchen.showSummaryBar,
  );
  const [layoutMode, setLayoutMode] = useState<KitchenLayoutMode>(
    store.profileConfig.kitchen.layoutMode,
  );
  const [enableDineIn, setEnableDineIn] = useState(
    store.profileConfig.features.enableDineIn,
  );
  const [enableTakeaway, setEnableTakeaway] = useState(
    store.profileConfig.features.enableTakeaway,
  );
  const [enableCashTakeaway, setEnableCashTakeaway] = useState(
    store.profileConfig.features.enableCashTakeaway,
  );
  const [enableStationSplit, setEnableStationSplit] = useState(
    store.profileConfig.features.enableStationSplit,
  );
  const [receiptFooter, setReceiptFooter] = useState(
    store.profileConfig.branding.receiptFooter ?? "",
  );

  const handleAddStation = () => {
    const idx = stations.length + 1;
    setStations((prev) => [
      ...prev,
      {
        uid: `st-${++nextUidRef.current}`,
        key: `station_${idx}`,
        label: `Trạm ${idx}`,
        categoryKeywords: [],
        itemKeywords: [],
      },
    ]);
  };

  const handleStationChange = (
    uid: string,
    field: "key" | "label",
    value: string,
  ) => {
    setStations((prev) =>
      prev.map((st) => (st.uid === uid ? { ...st, [field]: value } : st)),
    );
  };

  const handleRemoveStation = (uid: string) => {
    if (stations.length <= 1) return;
    setStations((prev) => prev.filter((st) => st.uid !== uid));
  };

  const handleSaveConfig = async (resetToPreset = false) => {
    onError(null);
    onNotice(null);
    onBusyChange(true);
    try {
      const effectiveAcceptingOrders =
        status === "suspended" ? false : acceptingOrders;
      const stationPayload: KitchenStationConfig[] = stations.map(
        ({ uid: _uid, ...rest }) => {
          void _uid;
          return rest;
        },
      );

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
                  stations: stationPayload,
                  defaultStationKey: stationPayload[0]?.key ?? "main",
                  showSummaryBar,
                  layoutMode,
                },
                features: {
                  enableDineIn,
                  enableTakeaway,
                  enableCashTakeaway: enableTakeaway ? enableCashTakeaway : false,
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
      setStations(
        createStationDrafts(
          updated.profileConfig.kitchen.stations,
          `saved-${++nextUidRef.current}`,
        ),
      );
      setShowSummaryBar(updated.profileConfig.kitchen.showSummaryBar);
      setLayoutMode(updated.profileConfig.kitchen.layoutMode);
      setEnableDineIn(updated.profileConfig.features.enableDineIn);
      setEnableTakeaway(updated.profileConfig.features.enableTakeaway);
      setEnableCashTakeaway(updated.profileConfig.features.enableCashTakeaway);
      setEnableStationSplit(updated.profileConfig.features.enableStationSplit);
      setReceiptFooter(updated.profileConfig.branding.receiptFooter ?? "");
      onUpdated(updated);
      onNotice(
        resetToPreset
          ? "Đã đặt lại cấu hình mặc định theo loại quán."
          : "Đã lưu cấu hình quán.",
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "Không thể cập nhật quán.");
    } finally {
      onBusyChange(false);
    }
  };

  return (
    <div className="divide-y divide-slate-200/80">
      {/* 1. Core store identity */}
      <div className="pb-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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

      {/* 2. Kitchen stations — flat section */}
      <div className="py-5 space-y-3">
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
          {stations.map((st) => (
            <div key={st.uid} className="flex items-center gap-2">
              <Input
                value={st.key}
                disabled={isBusy}
                onChange={(e) =>
                  handleStationChange(st.uid, "key", e.target.value)
                }
                placeholder="key (vd: bar)"
                containerClassName="w-36 shrink-0"
                className="font-mono text-xs"
              />
              <Input
                value={st.label}
                disabled={isBusy}
                onChange={(e) =>
                  handleStationChange(st.uid, "label", e.target.value)
                }
                placeholder="Tên hiển thị (vd: Quầy pha chế)"
                className="text-xs"
              />
              <button
                type="button"
                disabled={isBusy || stations.length <= 1}
                onClick={() => handleRemoveStation(st.uid)}
                className="w-9 h-9 shrink-0 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                aria-label="Xóa trạm"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Feature toggles & KDS layout — flat section */}
      <div className="py-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            checked={enableTakeaway ? enableCashTakeaway : false}
            disabled={isBusy || !enableTakeaway}
            onCheckedChange={setEnableCashTakeaway}
            label="Cho phép Mang đi trả tiền mặt"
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
              onChange={(e) => setLayoutMode(e.target.value as KitchenLayoutMode)}
            >
              <option value="batch_summary">Gom mẻ (Phở/Cơm)</option>
              <option value="ticket_detail">Chi tiết ly (Cafe/Trà)</option>
            </Select>
          </div>
        </div>

        {enableTakeaway && !store.payosConfigured && (
          <div
            role="status"
            className="py-2.5 px-3 border-l-2 border-amber-500 bg-amber-50/50 text-xs text-amber-900 flex items-start justify-between gap-3 flex-wrap"
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Quán này chưa có cấu hình PayOS. Khách hàng quét QR Mang đi sẽ
                chưa thể tạo giao dịch VietQR cho đến khi được gán tài khoản
                PayOS.
              </span>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={onGoToPayosTab}
              className="text-xs font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700 shrink-0 cursor-pointer"
            >
              Cấu hình PayOS ngay →
            </button>
          </div>
        )}
      </div>

      {/* 4. Receipt footer & save actions */}
      <div className="pt-5 space-y-4">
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/80">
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
    </div>
  );
};
