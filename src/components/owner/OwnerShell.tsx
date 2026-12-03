"use client";

import React from "react";
import dynamic from "next/dynamic";
import {
  ClipboardList,
  LayoutGrid,
  BookOpen,
  BarChart2,
  Settings,
} from "lucide-react";
import { useOwnerDashboardData } from "./use-owner-dashboard-data";
import { useOwnerDashboardCommands } from "./use-owner-dashboard-commands";
import type {
  OrderDetail,
  TableSummary,
  MenuItem,
} from "@contracts";
import type { OwnerTable } from "@/types/contracts/table-qr";
import type {
  StoreProfileConfig,
  StoreStatus,
  StoreType,
} from "@/types/contracts/store-profile";
import type { AdminStorePayosConfigSummary } from "@/types/contracts/admin";
import { type ConnectionViewState } from "@/components/realtime";
import { OwnerHeader } from "./OwnerHeader";
import { type OwnerTabType } from "./OwnerHeaderPills";
import { OwnerOrdersView } from "./orders/OwnerOrdersView";
import {
  MenuGridSkeleton,
  SettingsTabSkeleton,
  TablesGridSkeleton,
} from "./OwnerTabSkeletons";
import { DailyRevenueSkeleton } from "./reports/DailyRevenueSkeleton";

const TableManagementView = dynamic(
  () =>
    import("./tables/TableManagementView").then((m) => m.TableManagementView),
  { loading: () => <TablesGridSkeleton /> },
);
const OwnerMenuView = dynamic(
  () => import("./menu/OwnerMenuView").then((m) => m.OwnerMenuView),
  { loading: () => <MenuGridSkeleton /> },
);
const DailyRevenueReportView = dynamic(
  () =>
    import("./reports/DailyRevenueReportView").then(
      (m) => m.DailyRevenueReportView,
    ),
  { loading: () => <DailyRevenueSkeleton /> },
);
const StoreAdmissionControlCard = dynamic(() =>
  import("./settings/StoreAdmissionControlCard").then(
    (m) => m.StoreAdmissionControlCard,
  ),
);
const OwnerWebPushCard = dynamic(() =>
  import("./settings/OwnerWebPushCard").then((m) => m.OwnerWebPushCard),
);
const TableOrderingModeCard = dynamic(() =>
  import("./settings/TableOrderingModeCard").then(
    (m) => m.TableOrderingModeCard,
  ),
);
const TakeawayQrCard = dynamic(() =>
  import("./settings/TakeawayQrCard").then((m) => m.TakeawayQrCard),
);
const StoreBankTransferCard = dynamic(() =>
  import("./settings/StoreBankTransferCard").then((m) => m.StoreBankTransferCard),
);
const ReceiptPrintSettingsCard = dynamic(() =>
  import("./settings/ReceiptPrintSettingsCard").then(
    (m) => m.ReceiptPrintSettingsCard,
  ),
);
const StoreProfileSettingsCard = dynamic(() =>
  import("./settings/StoreProfileSettingsCard").then(
    (m) => m.StoreProfileSettingsCard,
  ),
);

export type OwnerTabState = "ready" | "loading" | "empty" | "error";

const SETTINGS_GRID_TILE_CLASS =
  "xl:p-6 xl:first:pt-6 xl:last:pb-6 xl:rounded-2xl xl:border xl:border-slate-200/80 xl:bg-white";

export interface OwnerShellProps {
  storeName: string;
  storeType?: StoreType;
  storeStatus?: StoreStatus;
  storeProfile?: StoreProfileConfig;
  payosStatus?: AdminStorePayosConfigSummary | null;
  webPushEnabled?: boolean;
  acceptingOrders?: boolean;
  orders: OrderDetail[];
  tables?: (OwnerTable | TableSummary)[];
  menuItems?: MenuItem[];
  initialTab?: OwnerTabType;
  ownerName?: string;
  roleLabel?: string;
  isLoggingOut?: boolean;
  logoutError?: string | null;
  ordersState?: OwnerTabState;
  tablesState?: OwnerTabState;
  menuState?: OwnerTabState;
  connectionState?: ConnectionViewState;
  onRetryConnection?: () => void;
  onRetryOrders?: () => void;
  onRetryTables?: () => void;
  onRetryMenu?: () => void;
  onClaimNext?: () => void;
  onLogout?: () => void;
  logoutAction?: () => void | Promise<void>;
  className?: string;
}

/**
 * OwnerShell — Khung giao diện toàn diện cho Dashboard Chủ quán (Desktop & Responsive).
 * Phong cách: Minimal Emerald POS (khớp assets/ui-reference.png)
 * - Vỏ trang xám nhạt bg-slate-50
 * - Khung nổi nền trắng bo góc lớn 24px-28px (rounded-[24px] md:rounded-[28px])
 * - Phân chia 70/30 trên desktop, tự co về 1 cột trên tablet/mobile
 * - Chi tiết đơn hàng trên mobile hiển thị dạng Sheet/Dialog
 * - Đầy đủ 4 Tab: Đơn hàng, Bàn, Menu, Cài đặt với các trạng thái loading/empty/error.
 */
export const OwnerShell: React.FC<OwnerShellProps> = ({
  storeName,
  storeType,
  storeStatus,
  storeProfile,
  payosStatus,
  webPushEnabled = true,
  acceptingOrders = true,
  orders,
  tables = [],
  initialTab = "orders",
  ownerName,
  roleLabel,
  isLoggingOut = false,
  logoutError = null,
  tablesState = "ready",
  connectionState,
  onRetryConnection,
  onRetryTables,
  onLogout,
  logoutAction,
  className = "",
}) => {
  const [liveStoreName, setLiveStoreName] = React.useState(storeName);
  const [liveStoreProfile, setLiveStoreProfile] = React.useState(storeProfile);
  const [prevPropStoreName, setPrevPropStoreName] = React.useState(storeName);
  const [prevPropStoreProfile, setPrevPropStoreProfile] =
    React.useState(storeProfile);

  if (storeName !== prevPropStoreName || storeProfile !== prevPropStoreProfile) {
    setPrevPropStoreName(storeName);
    setPrevPropStoreProfile(storeProfile);
    setLiveStoreName(storeName);
    setLiveStoreProfile(storeProfile);
  }
  const {
    activeTab,
    handleTabChange,
    isSettingsLoading,
    isTablesLoading,
    orderingSettings,
    setOrderingSettings,
    bankTransferSettings,
    setBankTransferSettings,
    tablesList,
    setTablesList,
    qrCodesList,
    setQrCodesList,
    takeawayQr,
    qrLoadState,
    reloadTakeawayQr,
    handleQrUpdated,
    currentTablesState,
    tablesErrorMessage,
    isFetchingTables,
    fetchTablesAndQRs,
  } = useOwnerDashboardData({ initialTab, tables, tablesState, onRetryTables });
  const {
    handleTableCreated,
    handleTableUpdated,
    handleEndEmptySession,
  } = useOwnerDashboardCommands({
    tablesList,
    setTablesList,
    setQrCodesList,
    fetchTablesAndQRs,
  });

  const isDineInEnabled = liveStoreProfile?.features.enableDineIn !== false;
  const isTakeawayEnabled = liveStoreProfile?.features.enableTakeaway !== false;
  const isTablesHidden = !isDineInEnabled;
  const hiddenTabs: OwnerTabType[] = isTablesHidden ? ["tables"] : [];

  return (
    <div
      className={`h-screen h-[100dvh] max-h-[100dvh] w-full max-w-[100vw] text-slate-900 flex flex-col overflow-hidden overscroll-x-none relative ${
        activeTab === "settings" ? "xl:bg-slate-50/70" : ""
      } ${className}`}
    >
      {/* 1. Header chuẩn ảnh tham chiếu */}
      <OwnerHeader
        storeName={liveStoreName}
        logoUrl={liveStoreProfile?.branding.logoUrl}
        hiddenTabs={hiddenTabs}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        ownerName={ownerName}
        roleLabel={roleLabel}
        isLoggingOut={isLoggingOut}
        logoutError={logoutError}
        onLogout={onLogout}
        logoutAction={logoutAction}
      />

      {storeStatus === "suspended" && (
        <div
          role="alert"
          className="w-full bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs text-rose-800 text-center font-medium shrink-0"
        >
          Quán hiện đang tạm khóa. Khách hàng tạm thời không thể gửi đơn mới.
        </div>
      )}

      {/* 2. Nội dung các Tab */}
      <main
        className={`flex-1 w-full max-w-[1440px] mx-auto px-4 pt-3 pb-24 md:px-6 md:py-5 min-h-0 min-w-0 flex flex-col ${
          activeTab === "orders" || activeTab === "tables" || activeTab === "menu"
            ? "overflow-hidden"
            : "overflow-y-auto overflow-x-hidden overscroll-x-none"
        }`}
      >
        {/* =================================================================
              TAB 1: ĐƠN HÀNG (Bố cục 70/30 Desktop, 1 cột Mobile/Tablet FIFO P3-G02)
             ================================================================= */}
        {activeTab === "orders" && (
          <OwnerOrdersView
            initialOrders={orders}
            storeName={liveStoreName}
            storeProfile={liveStoreProfile}
            connectionState={connectionState}
            onRetryConnection={onRetryConnection}
          />
        )}

        {/* =================================================================
              TAB 2: BÀN (Toàn diện: Danh sách, Thêm/Sửa, QR Preview/Tải/In, R12)
             ================================================================= */}
        {activeTab === "tables" && !isTablesHidden && (
          <TableManagementView
            tables={tablesList}
            qrCodes={qrCodesList}
            storeName={liveStoreName}
            receiptFooter={liveStoreProfile?.branding.receiptFooter}
            isLoading={
              isTablesLoading ||
              (currentTablesState === "loading" && tablesList.length === 0)
            }
            isRefreshing={isFetchingTables}
            errorMessage={tablesErrorMessage}
            onRefresh={fetchTablesAndQRs}
            onTableCreated={handleTableCreated}
            onTableUpdated={handleTableUpdated}
            onEndEmptySession={handleEndEmptySession}
            onNavigateToOrders={() => handleTabChange("orders")}
            bankTransferSettings={bankTransferSettings}
            onNavigateToSettings={() => handleTabChange("settings")}
          />
        )}

        {/* =================================================================
              TAB 3: MENU (Quản lý món ăn P2-G02)
             ================================================================= */}
        {activeTab === "menu" && <OwnerMenuView storeProfile={liveStoreProfile} />}

        {/* =================================================================
              TAB 4: BÁO CÁO (Doanh thu cuối ngày R01, phân bổ danh mục, kênh, đối soát)
             ================================================================= */}
        {activeTab === "reports" && (
          <div className="flex-1 w-full min-w-0 max-w-full py-2 sm:py-4 space-y-4">
            <DailyRevenueReportView storeName={liveStoreName} />
          </div>
        )}

        {/* =================================================================
              TAB 5: CÀI ĐẶT (Lưới 2 cột trên desktop lớn >=1280px, 1 cột phẳng trên màn hình nhỏ)
             ================================================================= */}
        {activeTab === "settings" && (
          <div className="flex-1 max-w-4xl xl:max-w-none mx-auto w-full min-w-0 py-4 sm:py-6 sm:px-6 xl:px-0">
            {isSettingsLoading ? (
              <SettingsTabSkeleton />
            ) : (
              <div
                data-testid="owner-settings-grid"
                className="divide-y divide-slate-200/80 xl:divide-y-0 xl:grid xl:grid-cols-2 xl:gap-5 xl:items-start"
              >
                <div className="divide-y divide-slate-200/80 xl:divide-y-0 xl:flex xl:flex-col xl:gap-5 min-w-0 max-xl:[&>*:last-child]:!pb-7 max-xl:[&>*:last-child]:sm:!pb-8">
                  <StoreProfileSettingsCard
                    className={SETTINGS_GRID_TILE_CLASS}
                    storeName={liveStoreName}
                    storeType={storeType}
                    storeProfile={liveStoreProfile}
                    onSaved={(updated) => {
                      setLiveStoreName(updated.name);
                      setLiveStoreProfile(updated.profileConfig);
                    }}
                  />
                  <StoreAdmissionControlCard
                    className={SETTINGS_GRID_TILE_CLASS}
                    ordering={orderingSettings}
                    onSettingsUpdated={setOrderingSettings}
                    masterAccepting={
                      orderingSettings
                        ? orderingSettings.acceptingOrders
                        : acceptingOrders !== false
                    }
                    dineInAccepting={
                      orderingSettings
                        ? orderingSettings.acceptDineIn
                        : acceptingOrders !== false
                    }
                    takeawayAccepting={
                      orderingSettings
                        ? orderingSettings.acceptTakeaway
                        : acceptingOrders !== false
                    }
                    initialVersion={orderingSettings?.version ?? 1}
                  />
                  {isTakeawayEnabled && isDineInEnabled && (
                    <TakeawayQrCard
                      className={SETTINGS_GRID_TILE_CLASS}
                      storeName={liveStoreName}
                      qrCode={takeawayQr}
                      loadState={qrLoadState}
                      payosStatus={payosStatus}
                      onReloadQr={reloadTakeawayQr}
                      onQrUpdated={handleQrUpdated}
                    />
                  )}
                </div>

                <div className="divide-y divide-slate-200/80 xl:divide-y-0 xl:flex xl:flex-col xl:gap-5 min-w-0 max-xl:[&>*:first-child]:!pt-7 max-xl:[&>*:first-child]:sm:!pt-8">
                  {isDineInEnabled && (
                    <TableOrderingModeCard
                      className={SETTINGS_GRID_TILE_CLASS}
                      ordering={orderingSettings}
                      initialMode={
                        orderingSettings?.tableEntryMode ?? "PIN_REQUIRED"
                      }
                      initialVersion={orderingSettings?.version ?? 1}
                      locationPolicy={orderingSettings?.locationPolicy ?? null}
                      isDineInAccepting={
                        orderingSettings
                          ? orderingSettings.acceptDineIn
                          : acceptingOrders !== false
                      }
                      onModeUpdated={setOrderingSettings}
                    />
                  )}

                  {webPushEnabled && (
                    <OwnerWebPushCard className={SETTINGS_GRID_TILE_CLASS} />
                  )}

                  {isTakeawayEnabled && !isDineInEnabled && (
                    <TakeawayQrCard
                      className={SETTINGS_GRID_TILE_CLASS}
                      storeName={liveStoreName}
                      qrCode={takeawayQr}
                      loadState={qrLoadState}
                      payosStatus={payosStatus}
                      onReloadQr={reloadTakeawayQr}
                      onQrUpdated={handleQrUpdated}
                    />
                  )}

                  {isDineInEnabled && (
                    <StoreBankTransferCard
                      className={SETTINGS_GRID_TILE_CLASS}
                      settings={bankTransferSettings}
                      onSaved={setBankTransferSettings}
                    />
                  )}

                  <ReceiptPrintSettingsCard className={SETTINGS_GRID_TILE_CLASS} />
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* 3. Bottom Navigation Bar chuẩn Mobile UX (5 Tab: Đơn hàng, Bàn, Thực đơn, Báo cáo, Cài đặt) */}
      <nav
        aria-label="Thanh điều hướng chính trên di động"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200/80 px-1 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] ${isTablesHidden ? "grid-cols-4" : "grid-cols-5"} grid shrink-0 shadow-lg`}
      >
        <button
          type="button"
          onClick={() => handleTabChange("orders")}
          aria-label="Đơn hàng"
          className={`flex flex-col items-center justify-center gap-1 py-1 transition-all ${
            activeTab === "orders"
              ? "text-[#35977D] font-bold"
              : "text-slate-500 hover:text-slate-800 font-medium"
          }`}
        >
          <div
            className={`px-3.5 py-1 rounded-full transition-all ${
              activeTab === "orders" ? "bg-[#35977D] text-white shadow-xs" : ""
            }`}
          >
            <ClipboardList className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-medium leading-none truncate">
            Đơn hàng
          </span>
        </button>

        {!isTablesHidden && (
          <button
            type="button"
            onClick={() => handleTabChange("tables")}
            aria-label="Bàn"
            className={`flex flex-col items-center justify-center gap-1 py-1 transition-all ${
              activeTab === "tables"
                ? "text-[#35977D] font-bold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            <div
              className={`px-3.5 py-1 rounded-full transition-all ${
                activeTab === "tables" ? "bg-[#35977D] text-white shadow-xs" : ""
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-medium leading-none truncate">
              Bàn
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => handleTabChange("menu")}
          aria-label="Thực đơn"
          className={`flex flex-col items-center justify-center gap-1 py-1 transition-all ${
            activeTab === "menu"
              ? "text-[#35977D] font-bold"
              : "text-slate-500 hover:text-slate-800 font-medium"
          }`}
        >
          <div
            className={`px-3.5 py-1 rounded-full transition-all ${
              activeTab === "menu" ? "bg-[#35977D] text-white shadow-xs" : ""
            }`}
          >
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-medium leading-none truncate">
            Thực đơn
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("reports")}
          aria-label="Báo cáo"
          className={`flex flex-col items-center justify-center gap-1 py-1 transition-all ${
            activeTab === "reports"
              ? "text-[#35977D] font-bold"
              : "text-slate-500 hover:text-slate-800 font-medium"
          }`}
        >
          <div
            className={`px-3.5 py-1 rounded-full transition-all ${
              activeTab === "reports" ? "bg-[#35977D] text-white shadow-xs" : ""
            }`}
          >
            <BarChart2 className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-medium leading-none truncate">
            Báo cáo
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("settings")}
          aria-label="Cài đặt"
          className={`flex flex-col items-center justify-center gap-1 py-1 transition-all ${
            activeTab === "settings"
              ? "text-[#35977D] font-bold"
              : "text-slate-500 hover:text-slate-800 font-medium"
          }`}
        >
          <div
            className={`px-3.5 py-1 rounded-full transition-all ${
              activeTab === "settings"
                ? "bg-[#35977D] text-white shadow-xs"
                : ""
            }`}
          >
            <Settings className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-medium leading-none truncate">
            Cài đặt
          </span>
        </button>
      </nav>
    </div>
  );
};
