"use client";

import React from "react";
import { useOwnerDashboardData } from "./use-owner-dashboard-data";
import { useOwnerDashboardCommands } from "./use-owner-dashboard-commands";
import type {
  OrderDetail,
  TableSummary,
  MenuItem,
} from "../../../docs/contracts/types";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { type ConnectionViewState } from "@/components/realtime";
import { OwnerHeader } from "./OwnerHeader";
import { type OwnerTabType } from "./OwnerHeaderPills";
import { OwnerMenuView } from "./menu/OwnerMenuView";
import { TableManagementView } from "./tables/TableManagementView";
import { TakeawayQrCard } from "./settings/TakeawayQrCard";
import { VietQrPaymentSettingsCard } from "./settings/VietQrPaymentSettingsCard";
import { StoreAdmissionControlCard } from "./settings/StoreAdmissionControlCard";
import { TableOrderingModeCard } from "./settings/TableOrderingModeCard";
import {
  VoiceNotificationSettingsCard,
  useVoiceControlFacade,
} from "@/components/voice";
import { OwnerWebPushCard } from "./settings/OwnerWebPushCard";
import { OwnerOrdersView } from "./orders/OwnerOrdersView";
import { DailyRevenueReportView } from "./reports/DailyRevenueReportView";
import { SettingsTabSkeleton } from "./OwnerTabSkeletons";

export type OwnerTabState = "ready" | "loading" | "empty" | "error";

export interface OwnerShellProps {
  storeName: string;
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
 * - Vỏ trang xám nhạt #F5F6F5
 * - Khung nổi nền trắng bo góc lớn 24px-28px (rounded-[24px] md:rounded-[28px])
 * - Phân chia 70/30 trên desktop, tự co về 1 cột trên tablet/mobile
 * - Chi tiết đơn hàng trên mobile hiển thị dạng Sheet/Dialog
 * - Đầy đủ 4 Tab: Đơn hàng, Bàn, Menu, Cài đặt với các trạng thái loading/empty/error.
 */
export const OwnerShell: React.FC<OwnerShellProps> = ({
  storeName,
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
  const {
    activeTab,
    handleTabChange,
    isSettingsLoading,
    isTablesLoading,
    orderingSettings,
    setOrderingSettings,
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
    handleTransferDevice,
    handleEndEmptySession,
  } = useOwnerDashboardCommands({
    tablesList,
    setTablesList,
    setQrCodesList,
    fetchTablesAndQRs,
  });
  const voiceFacade = useVoiceControlFacade({ audience: "owner" });

  return (
    <div
      className={`min-h-screen lg:h-screen lg:max-h-screen bg-[#F5F6F5] p-2 sm:p-4 md:p-6 text-[#1D2522] flex flex-col overflow-hidden ${className}`}
    >
      {/* =====================================================================
          SHELL CONTAINER: Panel trắng bo tròn nổi trên nền xám nhạt
         ===================================================================== */}
      <div className="max-w-[1440px] w-full mx-auto bg-white rounded-[20px] sm:rounded-[24px] md:rounded-[28px] border border-[#E9ECEA] shadow-shell overflow-hidden flex-1 min-h-0 flex flex-col">
        {/* 1. Header chuẩn ảnh tham chiếu */}
        <OwnerHeader
          storeName={storeName}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          ownerName={ownerName}
          roleLabel={roleLabel}
          isLoggingOut={isLoggingOut}
          logoutError={logoutError}
          onLogout={onLogout}
          logoutAction={logoutAction}
        />

        {/* 2. Nội dung 4 Tab */}
        <main
          className={`flex-1 p-3 sm:p-4 md:p-6 bg-white min-h-0 flex flex-col ${
            activeTab === "orders" ? "overflow-hidden" : "overflow-y-auto"
          }`}
        >
          {/* =================================================================
              TAB 1: ĐƠN HÀNG (Bố cục 70/30 Desktop, 1 cột Mobile/Tablet FIFO P3-G02)
             ================================================================= */}
          {activeTab === "orders" && (
            <OwnerOrdersView
              initialOrders={orders}
              storeName={storeName}
              connectionState={connectionState}
              onRetryConnection={onRetryConnection}
            />
          )}

          {/* =================================================================
              TAB 2: BÀN (Toàn diện: Danh sách, Thêm/Sửa, QR Preview/Tải/In, R12)
             ================================================================= */}
          {activeTab === "tables" && (
            <TableManagementView
              tables={tablesList}
              qrCodes={qrCodesList}
              storeName={storeName}
              isLoading={
                isTablesLoading ||
                isFetchingTables ||
                currentTablesState === "loading"
              }
              errorMessage={tablesErrorMessage}
              onRefresh={fetchTablesAndQRs}
              onTableCreated={handleTableCreated}
              onTableUpdated={handleTableUpdated}
              onTransferDevice={handleTransferDevice}
              onEndEmptySession={handleEndEmptySession}
              onNavigateToOrders={() => handleTabChange("orders")}
            />
          )}

          {/* =================================================================
              TAB 3: MENU (Quản lý món ăn P2-G02)
             ================================================================= */}
          {activeTab === "menu" && <OwnerMenuView />}

          {/* =================================================================
              TAB 4: BÁO CÁO (Doanh thu cuối ngày R01, phân bổ danh mục, kênh, đối soát)
             ================================================================= */}
          {activeTab === "reports" && (
            <div className="flex-1 max-w-5xl mx-auto w-full py-2 sm:py-4 space-y-4">
              <DailyRevenueReportView />
            </div>
          )}

          {/* =================================================================
              TAB 5: CÀI ĐẶT (Thiết lập quán & QR Mua mang đi tại quầy)
             ================================================================= */}
          {activeTab === "settings" && (
            <div className="flex-1 max-w-4xl mx-auto w-full py-4 sm:py-6 px-4 sm:px-6 divide-y divide-[#E9ECEA]">
              {isSettingsLoading ? (
                <SettingsTabSkeleton />
              ) : (
                <>
                  <StoreAdmissionControlCard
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

                  <OwnerWebPushCard />

                  <TableOrderingModeCard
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

                  <VoiceNotificationSettingsCard facade={voiceFacade} />

                  <TakeawayQrCard
                    storeName={storeName}
                    qrCode={takeawayQr}
                    loadState={qrLoadState}
                    onReloadQr={reloadTakeawayQr}
                    onQrUpdated={handleQrUpdated}
                  />

                  <VietQrPaymentSettingsCard
                    onNavigateToOrders={() => handleTabChange("orders")}
                  />
                </>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
