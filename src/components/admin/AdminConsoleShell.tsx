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
import { Badge, Button, Input } from "@/components/ui";
import { AdminOverviewSkeleton } from "./AdminOverviewSkeleton";
import { CreateStoreDialog } from "./CreateStoreDialog";
import { ManageStoreDialog } from "./ManageStoreDialog";

const ADMIN_AUDIT_ACTION_LABELS: Record<string, string> = {
  "store.created": "Tạo quán mới",
  "store.updated": "Cập nhật cấu hình quán",
  "store.owner_assigned": "Gán / đổi chủ quán",
  "store.kds_provisioned": "Cấp thiết bị KDS",
  "store.kds_revoked": "Thu hồi thiết bị KDS",
  "store.kds_renewed": "Gia hạn thiết bị KDS",
  "store.preset_seeded": "Seed dữ liệu mẫu",
  "store.payos_updated": "Cập nhật cổng PayOS",
  "store.payos_deleted": "Xóa cấu hình PayOS",
};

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
    // Quietly refresh audit logs in the background without triggering the top spinner
    void fetchAdminOverview()
      .then((fresh) => {
        setOverview((prev) => ({
          ...prev,
          auditLogs: fresh.auditLogs,
        }));
      })
      .catch(() => {});
  };

  return (
    <div className="min-h-screen bg-[#F7F8F7] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200/80">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E8F4F0] border border-[#C6E7DC] text-[#1D725E] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold tracking-wider uppercase text-[#35977D] block">
                SUPER ADMIN · CHỦ HỆ THỐNG
              </span>
              <h1 className="text-base font-bold text-slate-900 leading-tight truncate">
                Quản lý đa quán ({adminLabel || "Platform Owner"})
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant={showAuditLogs ? "secondary" : "outline"}
              size="sm"
              onClick={() => setShowAuditLogs((v) => !v)}
              leftIcon={<History className="w-4 h-4" aria-hidden="true" />}
            >
              Nhật ký ({overview.auditLogs.length})
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRefreshing}
              onClick={handleRefresh}
              leftIcon={
                <RefreshCw
                  className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              }
            >
              Làm mới
            </Button>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setShowCreateModal(true)}
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Tạo quán mới
            </Button>

            <form action={logoutAction}>
              <button
                type="submit"
                className="w-9 h-9 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                title="Đăng xuất"
                aria-label="Đăng xuất Super Admin"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 space-y-5">
        {refreshError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800"
          >
            {refreshError}
          </div>
        )}

        {isRefreshing ? (
          <AdminOverviewSkeleton includeHeader={false} />
        ) : (
          <>
            {/* KPI Cards — Modern Flat UI matching DailyRevenueSummaryCards */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
              <div className="p-4 md:p-5 rounded-xl bg-white border border-slate-200/80 shadow-none flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Tổng số quán
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-slate-100 text-[#35977D] flex items-center justify-center shrink-0">
                    <Store className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {totals.totalStores}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Tất cả điểm bán trong hệ thống
                </p>
              </div>

              <div className="p-4 md:p-5 rounded-xl bg-white border border-slate-200/80 shadow-none flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Đang hoạt động
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="text-2xl md:text-3xl font-bold text-[#1D725E] tracking-tight tabular-nums">
                  {totals.activeStores}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Quán đang mở nhận đơn QR
                </p>
              </div>

              <div className="p-4 md:p-5 rounded-xl bg-white border border-slate-200/80 shadow-none flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Thiết bị KDS active
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                    <Tv className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {totals.totalKds}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Màn hình bếp đang còn hạn
                </p>
              </div>

              <div className="p-4 md:p-5 rounded-xl bg-white border border-slate-200/80 shadow-none flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Tổng đơn toàn hệ thống
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                    <Utensils className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {totals.totalOrders}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Lũy kế đơn qua các quán
                </p>
              </div>
            </section>

            {/* Filter & Search Bar */}
            <section className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200/80 shadow-none flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="flex-1 max-w-md">
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên quán, slug hoặc email chủ quán..."
                  leftIcon={<Search className="w-4 h-4" aria-hidden="true" />}
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setTypeFilter("all")}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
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
                    className={`h-8 px-3 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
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
              <div className="rounded-xl bg-white border border-slate-200/80 shadow-none p-10 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  Chưa có quán nào khớp bộ lọc.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Bấm &ldquo;Tạo quán mới&rdquo; để khởi tạo một quán theo mô
                  hình bạn muốn.
                </p>
              </div>
            ) : (
              <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredStores.map((store) => (
                  <article
                    key={store.id}
                    className="rounded-xl bg-white border border-slate-200/80 shadow-none p-5 flex flex-col justify-between gap-4 hover:border-[#35977D]/60 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="success" size="sm">
                            {storeTypeLabelByKey.get(store.storeType) ??
                              store.storeType}
                          </Badge>
                          <Badge
                            variant={
                              store.status === "active" ? "info" : "error"
                            }
                            size="sm"
                          >
                            {store.status === "active"
                              ? "Hoạt động"
                              : "Tạm khóa"}
                          </Badge>
                          {store.profileConfig.features.enableTakeaway && (
                            <Badge
                              variant={
                                store.payosConfigured ? "success" : "warning"
                              }
                              size="sm"
                            >
                              {store.payosConfigured
                                ? "PayOS sẵn sàng"
                                : "Chưa gán PayOS"}
                            </Badge>
                          )}
                        </div>
                        <h2 className="text-base font-bold text-slate-900 mt-2.5 truncate">
                          {store.name}
                        </h2>
                        {store.slug && (
                          <p className="text-xs font-mono text-slate-400 truncate">
                            /{store.slug}
                          </p>
                        )}
                      </div>

                      <div className="text-xs text-slate-600 space-y-2">
                        <div className="truncate">
                          <span className="text-slate-400">Chủ quán: </span>
                          <span className="font-semibold text-slate-800">
                            {store.owner?.email ?? "Chưa gán"}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {store.profileConfig.kitchen.stations.map((st) => (
                            <Badge key={st.key} variant="neutral" size="sm">
                              {st.label}
                            </Badge>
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

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedStoreId(store.id)}
                        leftIcon={
                          <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                        }
                      >
                        Quản lý
                      </Button>
                    </div>
                  </article>
                ))}
              </section>
            )}

            {/* Audit Logs Panel */}
            {showAuditLogs && (
              <section className="rounded-xl bg-white border border-slate-200/80 shadow-none p-5 space-y-3 animate-dialog-card-in">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Nhật ký thao tác Super Admin gần đây
                  </h3>
                  <Badge variant="neutral" size="sm">
                    {overview.auditLogs.length} bản ghi
                  </Badge>
                </div>
                {overview.auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Chưa có nhật ký nào.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {overview.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-[#1D725E]">
                            {ADMIN_AUDIT_ACTION_LABELS[log.action] ?? log.action}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            ({log.action})
                          </span>
                          {log.targetStoreName && (
                            <span className="text-slate-700 font-semibold">
                              · {log.targetStoreName}
                            </span>
                          )}
                          {log.adminEmail && (
                            <span className="text-slate-400">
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
          </>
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
