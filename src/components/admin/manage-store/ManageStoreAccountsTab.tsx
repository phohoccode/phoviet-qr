"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock, Mail, Tv, UserCheck } from "lucide-react";
import {
  assignStoreOwnerApi,
  manageStoreKdsApi,
  provisionStoreKdsApi,
} from "@/features/admin/api-client";
import type { AdminStoreSummary } from "@/types/contracts/admin";
import { Button, Input } from "@/components/ui";

export interface ManageStoreAccountsTabProps {
  store: AdminStoreSummary;
  isBusy: boolean;
  onBusyChange: (busy: boolean) => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
  onUpdated: (store: AdminStoreSummary) => void;
}

export const ManageStoreAccountsTab: React.FC<ManageStoreAccountsTabProps> = ({
  store,
  isBusy,
  onBusyChange,
  onError,
  onNotice,
  onUpdated,
}) => {
  const [ownerEmail, setOwnerEmail] = useState(store.owner?.email ?? "");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [kdsEmail, setKdsEmail] = useState("");
  const [kdsPassword, setKdsPassword] = useState("");
  const [showKdsPassword, setShowKdsPassword] = useState(false);
  const [kdsTtlDays, setKdsTtlDays] = useState(30);

  const handleAssignOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onNotice(null);
    onBusyChange(true);
    try {
      const updated = await assignStoreOwnerApi(store.id, {
        email: ownerEmail.trim().toLowerCase(),
        ...(ownerPassword ? { password: ownerPassword } : {}),
      });
      setOwnerPassword("");
      onUpdated(updated);
      onNotice("Đã cập nhật tài khoản chủ quán.");
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : "Không thể gán tài khoản chủ quán.",
      );
    } finally {
      onBusyChange(false);
    }
  };

  const handleProvisionKds = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onNotice(null);
    onBusyChange(true);
    try {
      const updated = await provisionStoreKdsApi(store.id, {
        email: kdsEmail.trim().toLowerCase(),
        password: kdsPassword,
        ttlDays: Number(kdsTtlDays) || 30,
      });
      setKdsEmail("");
      setKdsPassword("");
      onUpdated(updated);
      onNotice("Đã cấp tài khoản thiết bị KDS cho quán.");
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Không thể cấp tài khoản KDS.",
      );
    } finally {
      onBusyChange(false);
    }
  };

  const handleManageKds = async (
    authUserId: string,
    action: "revoke" | "renew",
  ) => {
    onError(null);
    onNotice(null);
    onBusyChange(true);
    try {
      const updated = await manageStoreKdsApi(store.id, {
        authUserId,
        action,
        ...(action === "renew" ? { ttlDays: 30 } : {}),
      });
      onUpdated(updated);
      onNotice(
        action === "revoke"
          ? "Đã thu hồi quyền thiết bị KDS."
          : "Đã gia hạn thiết bị KDS thêm 30 ngày.",
      );
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Không thể cập nhật KDS.",
      );
    } finally {
      onBusyChange(false);
    }
  };

  return (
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
                aria-label={showOwnerPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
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
                    {new Date(dev.expiresAt).toLocaleDateString("vi-VN")} ·{" "}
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
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => handleManageKds(dev.authUserId, "renew")}
                  >
                    Gia hạn 30 ngày
                  </Button>
                  {dev.active && (
                    <Button
                      type="button"
                      variant="danger"
                      size="xs"
                      disabled={isBusy}
                      onClick={() => handleManageKds(dev.authUserId, "revoke")}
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
                  aria-label={showKdsPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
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
  );
};
