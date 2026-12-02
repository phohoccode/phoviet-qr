"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  History,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Store,
  Tv,
  Utensils,
} from "lucide-react";
import { fetchAdminOverview } from "@/features/admin/api-client";
import type {
  AdminOverviewPayload,
  AdminStoreSummary,
} from "@/types/contracts/admin";
import type { StoreType } from "@/types/contracts/store-profile";
import { Input } from "@/components/ui";
import { CreateStoreDialog } from "./CreateStoreDialog";
import { ManageStoreDialog } from "./ManageStoreDialog";

interface AdminConsoleShellProps {
  initialData: AdminOverviewPayload;
  adminLabel: string | null;
  logoutAction: () => void | Promise<void>;
}

export const AdminConsoleShell: React.FC<AdminConsoleShellProps> = ({
  initialData,
  adminLabel,
  logoutAction,
}) => {
  const [overview, setOverview] = useState<AdminOverviewPayload>(initialData);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | StoreType>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [showAuditLogs, setShowAuditLogs] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const storeTypeLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of overview.storeTypes) {
      map.set(item.type, item.label);
    }
    return map;
  }, [overview.storeTypes]);

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return overview.stores.filter((store) => {
      if (typeFilter !== "all" && store.storeType !== typeFilter) return false;
      if (!q) return true;
      return (
        store.name.toLowerCase().includes(q) ||
        (store.slug ?? "").toLowerCase().includes(q) ||
        (store.owner?.email ?? "").toLowerCase().includes(q)
      );
    });
  }, [overview.stores, searchQuery, typeFilter]);

  const selectedStore = useMemo(
    () => overview.stores.find((s) => s.id === selectedStoreId) ?? null,
    [overview.stores, selectedStoreId],
  );

  const totals = useMemo(() => {
    let activeStores = 0;
    let totalKds = 0;
    let totalOrders = 0;
    for (const store of overview.stores) {
      if (store.status === "active") activeStores += 1;
      totalKds += store.stats.activeKdsCount;
      totalOrders += store.stats.ordersCount;
    }
    return {
      totalStores: overview.stores.length,
      activeStores,
      totalKds,
      totalOrders,
    };
  }, [overview.stores]);

  const handleRefresh = async () => {
    setRefreshError(null);
    setIsRefreshing(true);
    try {
      const fresh = await fetchAdminOverview();
      setOverview(fresh);
    } catch (err) {
      setRefreshError(
        err instanceof Error ? err.message : "Không thể làm mới danh sách.",
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleStoreCreated = (created: AdminStoreSummary) => {
    setOverview((prev) => ({
      ...prev,
      stores: [created, ...prev.stores],
    }));
    void handleRefresh();
  };

  const handleStoreUpdated = (updated: AdminStoreSummary) => {
    setOverview((prev) => ({
      ...prev,
      stores: prev.stores.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200/80">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F382C] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold tracking-wider uppercase text-[#35977D] block">
                SUPER ADMIN · CHỦ HỆ THỐNG
              </span>
              <h1 className="text-base font-extrabold text-slate-900 leading-tight">
                Quản lý đa quán ({adminLabel || "Platform Owner"})
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAuditLogs((v) => !v)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-4 h-4 text-slate-500" />
              <span>Nhật ký ({overview.auditLogs.length})</span>
            </button>

            <button
              type="button"
              disabled={isRefreshing}
              onClick={handleRefresh}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 text-slate-500 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 rounded-xl bg-[#35977D] hover:bg-[#2a7d67] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo quán mới</span>
            </button>

            <form action={logoutAction}>
              <button
                type="submit"
                className="p-2.5 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="Đăng xuất"
                aria-label="Đăng xuất Super Admin"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {refreshError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800"
          >
            {refreshError}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Tổng số quán</span>
              <Store className="w-4 h-4 text-[#35977D]" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
              {totals.totalStores}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Đang hoạt động</span>
              <Activity className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-1.5 tabular-nums">
              {totals.activeStores}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Thiết bị KDS active</span>
              <Tv className="w-4 h-4 text-[#35977D]" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
              {totals.totalKds}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Tổng đơn toàn hệ thống</span>
              <Utensils className="w-4 h-4 text-[#35977D]" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
              {totals.totalOrders}
            </div>
          </div>
        </section>

        {/* Filter Bar */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên quán, slug hoặc email chủ quán..."
              className="pl-10"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0">
            <button
              type="button"
              onClick={() => setTypeFilter("all")}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                typeFilter === "all"
                  ? "bg-[#35977D] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Tất cả ({overview.stores.length})
            </button>
            {overview.storeTypes.map((t) => (
              <button
                key={t.type}
                type="button"
                onClick={() => setTypeFilter(t.type)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                  typeFilter === t.type
                    ? "bg-[#35977D] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </section>

        {/* Stores Grid */}
        {filteredStores.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Chưa có quán nào khớp bộ lọc.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Bấm &ldquo;Tạo quán mới&rdquo; để khởi tạo một quán theo mô hình bạn muốn.
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredStores.map((store) => (
              <article
                key={store.id}
                className="bg-white rounded-3xl border border-slate-200/80 p-5 flex flex-col justify-between gap-4 hover:border-[#35977D]/50 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#E8F4F0] text-[#1D725E]">
                          {storeTypeLabelByKey.get(store.storeType) ??
                            store.storeType}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            store.status === "active"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {store.status === "active" ? "Hoạt động" : "Tạm khóa"}
                        </span>
                      </div>
                      <h2 className="text-base font-extrabold text-slate-900 mt-2 truncate">
                        {store.name}
                      </h2>
                      {store.slug && (
                        <p className="text-xs font-mono text-slate-400">
                          /{store.slug}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    <div>
                      <span className="text-slate-400">Chủ quán: </span>
                      <span className="font-semibold text-slate-800">
                        {store.owner?.email ?? "Chưa gán"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {store.profileConfig.kitchen.stations.map((st) => (
                        <span
                          key={st.key}
                          className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-medium"
                        >
                          {st.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
                    <span>
                      <strong className="text-slate-800">
                        {store.stats.tablesCount}
                      </strong>{" "}
                      bàn
                    </span>
                    <span>
                      <strong className="text-slate-800">
                        {store.stats.menuItemsCount}
                      </strong>{" "}
                      món
                    </span>
                    <span>
                      <strong className="text-slate-800">
                        {store.stats.activeKdsCount}
                      </strong>{" "}
                      KDS
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedStoreId(store.id)}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Quản lý
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}

        {/* Audit Logs Panel */}
        {showAuditLogs && (
          <section className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Nhật ký thao tác Super Admin gần đây
            </h3>
            {overview.auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có nhật ký nào.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#1D725E]">
                        {log.action}
                      </span>
                      {log.targetStoreName && (
                        <span className="text-slate-700 font-semibold ml-2">
                          · {log.targetStoreName}
                        </span>
                      )}
                      {log.adminEmail && (
                        <span className="text-slate-400 ml-2">
                          bởi {log.adminEmail}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {new Date(log.createdAt).toLocaleString("vi-VN")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <CreateStoreDialog
        isOpen={showCreateModal}
        storeTypes={overview.storeTypes}
        onClose={() => setShowCreateModal(false)}
        onCreated={handleStoreCreated}
      />

      <ManageStoreDialog
        key={selectedStore?.id ?? "none"}
        store={selectedStore}
        storeTypes={overview.storeTypes}
        onClose={() => setSelectedStoreId(null)}
        onUpdated={handleStoreUpdated}
      />
    </div>
  );
};
