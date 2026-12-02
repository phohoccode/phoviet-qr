"use client";

import React, { useState } from "react";
import {
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Save,
  Trash2,
} from "lucide-react";
import {
  deleteStorePayosApi,
  upsertStorePayosApi,
} from "@/features/admin/api-client";
import type { AdminStoreSummary } from "@/types/contracts/admin";
import { Badge, Button, Checkbox, Input } from "@/components/ui";

export interface ManageStorePayosTabProps {
  store: AdminStoreSummary;
  isBusy: boolean;
  onBusyChange: (busy: boolean) => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
  onUpdated: (store: AdminStoreSummary) => void;
}

export const ManageStorePayosTab: React.FC<ManageStorePayosTabProps> = ({
  store,
  isBusy,
  onBusyChange,
  onError,
  onNotice,
  onUpdated,
}) => {
  const [payosClientId, setPayosClientId] = useState("");
  const [payosApiKey, setPayosApiKey] = useState("");
  const [payosChecksumKey, setPayosChecksumKey] = useState("");
  const [payosAccountNumber, setPayosAccountNumber] = useState("");
  const [payosReturnOrigin, setPayosReturnOrigin] = useState(
    store.payosConfig?.returnOrigin ?? "",
  );
  const [payosEnabled, setPayosEnabled] = useState(
    store.payosConfig?.enabled ?? true,
  );
  const [showPayosApiKey, setShowPayosApiKey] = useState(false);
  const [showPayosChecksumKey, setShowPayosChecksumKey] = useState(false);

  const handleSavePayos = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onNotice(null);
    onBusyChange(true);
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
      onNotice("Đã mã hóa AES-256-GCM và lưu cấu hình PayOS cho quán.");
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : "Không thể lưu cấu hình PayOS. Kiểm tra lại định dạng thông tin.",
      );
    } finally {
      onBusyChange(false);
    }
  };

  const handleDeletePayos = async () => {
    onError(null);
    onNotice(null);
    onBusyChange(true);
    try {
      const updated = await deleteStorePayosApi(store.id);
      onUpdated(updated);
      setPayosClientId("");
      setPayosApiKey("");
      setPayosChecksumKey("");
      setPayosAccountNumber("");
      setPayosReturnOrigin(updated.payosConfig?.returnOrigin ?? "");
      setPayosEnabled(updated.payosConfig?.enabled ?? true);
      onNotice(
        updated.payosConfig?.source === "env"
          ? "Đã xóa cấu hình PayOS trong DB (hiện đang dùng fallback .env)."
          : "Đã xóa cấu hình PayOS riêng của quán.",
      );
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Không thể xóa cấu hình PayOS.",
      );
    } finally {
      onBusyChange(false);
    }
  };

  return (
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
            Quán chưa có thông tin PayOS. Điền thông tin bên dưới để kích hoạt
            thanh toán chuyển khoản VietQR cho đơn Mang đi mà không cần sửa file
            cấu hình server.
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
              leftIcon={<KeyRound className="w-4 h-4" aria-hidden="true" />}
              rightIconClassName="right-1"
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowPayosApiKey((v) => !v)}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                  aria-label={showPayosApiKey ? "Ẩn API Key" : "Hiện API Key"}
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
              leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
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
            Return Origin (tùy chọn — mặc định lấy theo tên miền hệ thống)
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
            API Key và Checksum Key được mã hóa AES-256-GCM trên server theo
            đúng ID quán trước khi lưu vào bảng riêng và không bao giờ trả lại
            trình duyệt.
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
  );
};
