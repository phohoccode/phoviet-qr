"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import {
  History,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Store,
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
  "store.kds_provisioned": "Cấp màn hình bếp",
  "store.kds_revoked": "Thu hồi màn hình bếp",
  "store.kds_renewed": "Gia hạn màn hình bếp",
  "store.preset_seeded": "Tạo dữ liệu mẫu",
  "store.payos_updated": "Cập nhật cổng PayOS",
  "store.payos_deleted": "Xóa cấu hình PayOS",
};

interface AdminConsoleShellProps {
  initialData: AdminOverviewPayload;
  adminLabel: string | null;
  logoutAction: () => Promise<void>;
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
    <div className="min-h-screen bg-white text-slate-900 shadow-none">
      {/* Flat Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-0 sm:h-16 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Image
              src="/icons/super-admin-192.png"
              alt="Logo Super Admin"
              width={36}
              height={36}
              className="w-9 h-9 rounded-xl border border-slate-200 object-cover shrink-0"
              priority
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 leading-tight truncate">
                  Quản lý đa quán
                </h1>
                <span className="hidden sm:inline-block text-xs text-slate-300 shrink-0">
                  /
                </span>
                <span className="hidden sm:inline-block text-xs font-medium text-slate-500 truncate">
                  {adminLabel || "Quản trị viên"}
                </span>
              </div>
              <span className="text-[10px] font-semibold tracking-wider uppercase text-[#35977D] block whitespace-nowrap">
                SUPER ADMIN
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0 pt-2 border-t border-slate-100 sm:pt-0 sm:border-t-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Button
                type="button"
                variant={showAuditLogs ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setShowAuditLogs((v) => !v)}
                aria-label={`Nhật ký (${overview.auditLogs.length})`}
                className="px-2.5 sm:px-3"
                leftIcon={<History className="w-4 h-4" aria-hidden="true" />}
              >
                <span className="whitespace-nowrap">
                  <span className="hidden min-[380px]:inline">Nhật ký </span>(
                  {overview.auditLogs.length})
                </span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isRefreshing}
                onClick={handleRefresh}
                aria-label="Làm mới dữ liệu"
                title="Làm mới"
                className="px-2.5 sm:px-3"
                leftIcon={
                  <RefreshCw
                    className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                }
              >
                <span className="hidden sm:inline">Làm mới</span>
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setShowCreateModal(true)}
                leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
              >
                Tạo quán mới
              </Button>

              <form action={logoutAction} className="pl-1.5 border-l border-slate-200">
                <button
                  type="submit"
                  className="w-9 h-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  title="Đăng xuất"
                  aria-label="Đăng xuất Super Admin"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </header>

      {/* Single Flat Canvas */}
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-12">
        {refreshError && (
          <div
            role="alert"
            className="mt-4 py-2.5 px-3 border-l-2 border-rose-500 bg-rose-50/70 text-xs text-rose-800"
          >
            {refreshError}
          </div>
        )}

        {isRefreshing ? (
          <AdminOverviewSkeleton includeHeader={false} />
        ) : (
          <>
            {/* Flat KPI Strip — hairline divided, zero boxes */}
            <section
              aria-label="Chỉ số tổng quan"
              className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
            >
              <div className="py-5 pr-4 lg:pr-6">
                <span className="text-xs font-medium text-slate-500">
                  Tổng số quán
                </span>
                <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {totals.totalStores}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Tất cả cửa hàng
                </p>
              </div>

              <div className="py-5 pl-4 lg:px-6">
                <span className="text-xs font-medium text-slate-500">
                  Đang hoạt động
                </span>
                <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#1D725E] tracking-tight tabular-nums">
                  {totals.activeStores}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Đang mở nhận đơn
                </p>
              </div>

              <div className="py-5 pr-4 lg:px-6">
                <span className="text-xs font-medium text-slate-500">
                  Màn hình bếp hoạt động
                </span>
                <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {totals.totalKds}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Thiết bị còn hạn
                </p>
              </div>

              <div className="py-5 pl-4 lg:pl-6">
                <span className="text-xs font-medium text-slate-500">
                  Tổng đơn hàng
                </span>
                <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {totals.totalOrders}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Trên tất cả quán
                </p>
              </div>
            </section>

            {/* Flat Search & Filter Toolbar */}
            <section className="py-4 border-b border-slate-200 flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between">
              <div className="w-full xl:w-88 shrink-0 min-w-0">
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên quán, slug hoặc email chủ quán..."
                  leftIcon={<Search className="w-4 h-4" aria-hidden="true" />}
                />
              </div>

              <div className="flex items-center overflow-x-auto gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setTypeFilter("all")}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                    typeFilter === "all"
                      ? "bg-[#E8F4F0] text-[#1D725E]"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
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
                        ? "bg-[#E8F4F0] text-[#1D725E]"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Flat Store List — zero nested cards, hairline row dividers */}
            {filteredStores.length === 0 ? (
              <div className="py-16 text-center border-b border-slate-200">
                <Store
                  className="w-8 h-8 text-slate-300 mx-auto mb-3"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-slate-700">
                  Chưa có quán nào khớp bộ lọc.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Bấm &ldquo;Tạo quán mới&rdquo; để thêm cửa hàng mới.
                </p>
              </div>
            ) : (
              <section aria-label="Danh sách quán" className="divide-y divide-slate-200/80 border-b border-slate-200">
                {filteredStores.map((store) => (
                  <article
                    key={store.id}
                    className="py-4 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                          {store.name}
                        </h2>
                        {store.slug && (
                          <span className="text-xs font-mono text-slate-400 truncate">
                            /{store.slug}
                          </span>
                        )}
                        <Badge
                          variant={
                            store.status === "active" ? "success" : "error"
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
                              store.payosConfigured ? "info" : "warning"
                            }
                            size="sm"
                          >
                            {store.payosConfigured
                              ? "PayOS sẵn sàng"
                              : "Chưa gán PayOS"}
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">
                          {storeTypeLabelByKey.get(store.storeType) ??
                            store.storeType}
                        </span>
                        <span>
                          Chủ quán:{" "}
                          <strong className="font-semibold text-slate-800">
                            {store.owner?.email ?? "Chưa gán"}
                          </strong>
                        </span>
                        <span className="text-slate-400">
                          Trạm:{" "}
                          <span className="text-slate-600">
                            {store.profileConfig.kitchen.stations
                              .map((st) => st.label)
                              .join(" · ")}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between lg:justify-end gap-5 shrink-0">
                      <div className="flex items-center gap-4 text-xs text-slate-500 tabular-nums">
                        <span>
                          <strong className="text-slate-900 font-semibold">
                            {store.stats.tablesCount}
                          </strong>{" "}
                          bàn
                        </span>
                        <span>
                          <strong className="text-slate-900 font-semibold">
                            {store.stats.menuItemsCount}
                          </strong>{" "}
                          món
                        </span>
                        <span>
                          <strong className="text-slate-900 font-semibold">
                            {store.stats.ordersCount}
                          </strong>{" "}
                          đơn
                        </span>
                        <span>
                          <strong className="text-slate-900 font-semibold">
                            {store.stats.activeKdsCount}
                          </strong>{" "}
                          Màn hình bếp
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

            {/* Flat Audit Logs Section */}
            {showAuditLogs && (
              <section className="pt-8 space-y-3 animate-dialog-card-in">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">
                    Nhật ký thao tác Super Admin gần đây
                  </h3>
                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                    {overview.auditLogs.length} bản ghi
                  </span>
                </div>
                {overview.auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    Chưa có nhật ký nào.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {overview.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-[#1D725E]">
                            {ADMIN_AUDIT_ACTION_LABELS[log.action] ?? log.action}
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
