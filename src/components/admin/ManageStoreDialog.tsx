"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import { AlertCircle, CheckCircle2, Settings2, X } from "lucide-react";
import type {
  AdminStoreSummary,
  AdminStoreTypeOption,
} from "@/types/contracts/admin";
import { Badge } from "@/components/ui";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "@/hooks/use-animated-dialog-close";
import { ManageStoreConfigTab } from "./manage-store/ManageStoreConfigTab";
import { ManageStorePayosTab } from "./manage-store/ManageStorePayosTab";
import { ManageStoreAccountsTab } from "./manage-store/ManageStoreAccountsTab";
import { ManageStoreSeedTab } from "./manage-store/ManageStoreSeedTab";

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

  const tabs: Array<{ id: DialogTab; label: string; badge?: number }> = [
    { id: "config", label: "Cấu hình & Trạm bếp" },
    { id: "payos", label: "Thanh toán PayOS" },
    {
      id: "accounts",
      label: "Chủ quán & KDS",
      badge: store.kdsDevices.length || undefined,
    },
    { id: "seed", label: "Dữ liệu mẫu" },
  ];

  const sharedTabProps = {
    store,
    isBusy,
    onBusyChange: setIsBusy,
    onError: setError,
    onNotice: setNotice,
    onUpdated,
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
        className={`w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl border-t border-slate-200 sm:border sm:border-slate-200 shadow-none overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[calc(100dvh-1.5rem)] ${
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

        {/* Flat Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Settings2
              className="w-4 h-4 text-[#1D725E] shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id={titleId}
                  className="text-base font-bold text-slate-900 truncate"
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
            className="w-9 h-9 shrink-0 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Flat Underline Tabs — zero nested pill container */}
        <div
          role="tablist"
          aria-label="Chức năng quản lý quán"
          className="px-5 border-b border-slate-200 bg-white flex items-center gap-5 shrink-0 overflow-x-auto no-scrollbar"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={isBusy}
                onClick={() => {
                  setActiveTab(tab.id);
                  setError(null);
                  setNotice(null);
                }}
                className={`py-3 text-xs font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 ${
                  active
                    ? "border-[#1D725E] text-[#1D725E]"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                    ({tab.badge})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Flat Body */}
        <div className="px-5 py-4 overflow-y-auto space-y-4 flex-1 overscroll-contain bg-white">
          {error && (
            <div
              role="alert"
              className="py-2.5 px-3 border-l-2 border-rose-500 bg-rose-50/70 text-xs text-rose-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="py-2.5 px-3 border-l-2 border-emerald-500 bg-emerald-50/70 text-xs text-emerald-800 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {activeTab === "config" && (
            <ManageStoreConfigTab
              {...sharedTabProps}
              storeTypes={storeTypes}
              onGoToPayosTab={() => {
                setActiveTab("payos");
                setError(null);
                setNotice(null);
              }}
            />
          )}

          {activeTab === "payos" && <ManageStorePayosTab {...sharedTabProps} />}

          {activeTab === "accounts" && (
            <ManageStoreAccountsTab {...sharedTabProps} />
          )}

          {activeTab === "seed" && <ManageStoreSeedTab {...sharedTabProps} />}
        </div>
      </div>
    </div>
  );
};
