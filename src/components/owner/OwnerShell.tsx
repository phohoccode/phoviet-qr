"use client";

import React, { useState, useCallback, useEffect } from "react";
import { useAuthorizedSnapshot } from "@/features/realtime/use-authorized-snapshot";
import { fetchOwnerTables, fetchOwnerQrCodes, fetchOrderingSettings, recoverOwnerTableSession, MenuApiError } from "@/features/owner/api-client";
import type {
  OrderDetail,
  TableSummary,
  MenuItem,
  OrderingSettingsView,
} from "../../../docs/contracts/types";
import type { OwnerTable, OwnerQrCode } from "@/types/contracts/table-qr";
import { type ConnectionViewState } from "@/components/realtime";
import { OwnerHeader } from "./OwnerHeader";
import { type OwnerTabType } from "./OwnerHeaderPills";
import { OwnerMenuView } from "./menu/OwnerMenuView";
import { TableManagementView } from "./tables/TableManagementView";
import { TakeawayQrCard } from "./settings/TakeawayQrCard";
import { VietQrPaymentSettingsCard } from "./settings/VietQrPaymentSettingsCard";
import { StoreAdmissionControlCard } from "./settings/StoreAdmissionControlCard";
import { TableOrderingModeCard } from "./settings/TableOrderingModeCard";
import { VoiceNotificationSettingsCard, useVoiceControlFacade } from "@/components/voice";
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

function toOwnerTables(items: (TableSummary | OwnerTable)[]): OwnerTable[] {
  return items.map((t) => ({
    ...t,
    updatedAt:
      (t as OwnerTable).updatedAt || "1970-01-01T00:00:00.000000+00:00",
    qr: (t as OwnerTable).qr ?? null,
  }));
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
  const [activeTab, setActiveTab] = useState<OwnerTabType>(initialTab);
  const [isSettingsLoading, setIsSettingsLoading] = useState<boolean>(false);
  const [isTablesLoading, setIsTablesLoading] = useState<boolean>(false);
  const [orderingSettings, setOrderingSettings] = useState<OrderingSettingsView | null>(null);
  const voiceFacade = useVoiceControlFacade({ audience: 'owner' });

  // =========================================================================
  // KẾT NỐI API THỰC TẾ CHO TAB BÀN (R11 GET /api/owner/tables & R17 GET /api/owner/qr-codes)
  // =========================================================================
  const [tablesList, setTablesList] = useState<OwnerTable[]>(
    toOwnerTables(tables),
  );
  const [qrCodesList, setQrCodesList] = useState<OwnerQrCode[]>([]);
  const [currentTablesState, setCurrentTablesState] = useState<OwnerTabState>(
    tables.length > 0 ? tablesState : "loading",
  );
  const [tablesErrorMessage, setTablesErrorMessage] = useState<string | null>(
    null,
  );
  const [isFetchingTables, setIsFetchingTables] = useState<boolean>(false);

  const handleTabChange = useCallback((newTab: OwnerTabType) => {
    if (newTab === activeTab) return;
    if (newTab === 'settings') {
      setIsSettingsLoading(true);
    } else if (newTab === 'tables') {
      setIsTablesLoading(true);
    }
    setActiveTab(newTab);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'settings') return;
    let cancelled = false;

    const startTime = Date.now();
    Promise.all([
      fetchOrderingSettings().catch(() => null),
      fetchOwnerQrCodes().catch(() => []),
      fetchOwnerTables().catch(() => ({ tables: [] })),
    ]).then(([settings, qrData, tableData]) => {
      if (cancelled) return;
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 300 - elapsed);
      setTimeout(() => {
        if (cancelled) return;
        if (settings) setOrderingSettings(settings);
        if (Array.isArray(qrData)) setQrCodesList(qrData);
        if (tableData && Array.isArray(tableData.tables)) setTablesList(tableData.tables);
        setIsSettingsLoading(false);
      }, remaining);
    });

    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'tables') return;
    let cancelled = false;

    const startTime = Date.now();
    Promise.all([
      fetchOwnerTables().catch(() => ({ tables: [] })),
      fetchOwnerQrCodes().catch(() => []),
    ]).then(([tableData, qrData]) => {
      if (cancelled) return;
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 300 - elapsed);
      setTimeout(() => {
        if (cancelled) return;
        if (tableData && Array.isArray(tableData.tables)) setTablesList(tableData.tables);
        if (Array.isArray(qrData)) setQrCodesList(qrData);
        setIsTablesLoading(false);
        setCurrentTablesState('ready');
      }, remaining);
    });

    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const tablesSync = useAuthorizedSnapshot({
    scope: 'owner-tables:' + activeTab, audience: 'owner',
    enabled: activeTab === 'tables' || activeTab === 'settings',
    fetchSnapshot: signal => Promise.all([fetchOwnerTables(undefined, signal), fetchOwnerQrCodes(signal)]),
    onSnapshot: ([tableData, qrData]) => {
      setTablesList(tableData.tables); setQrCodesList(qrData);
      setCurrentTablesState('ready'); setTablesErrorMessage(null); setIsFetchingTables(false); setIsTablesLoading(false);
    },
    onError: err => {
      setTablesErrorMessage(err instanceof MenuApiError ? err.error.message : 'Mất kết nối dịch vụ quản lý bàn.');
      setCurrentTablesState('error'); setIsFetchingTables(false); setIsTablesLoading(false);
    },
    onConnectionModeChange: mode => {
      if (mode === 'unauthorized') { setTablesList([]); setQrCodesList([]); }
    },
  });
  const { retry: retryTables } = tablesSync;
  const fetchTablesAndQRs = useCallback(async () => {
    setIsFetchingTables(true);
    setIsTablesLoading(true);
    onRetryTables?.();
    const startTime = Date.now();
    try {
      await retryTables();
    } finally {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 300 - elapsed);
      setTimeout(() => {
        setIsFetchingTables(false);
        setIsTablesLoading(false);
      }, remaining);
    }
  }, [retryTables, onRetryTables]);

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
            activeTab === 'orders' ? 'overflow-hidden' : 'overflow-y-auto'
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
              isLoading={isTablesLoading || isFetchingTables || currentTablesState === "loading"}
              errorMessage={tablesErrorMessage}
              onRefresh={fetchTablesAndQRs}
              onTableCreated={(newTable) => {
                setTablesList((prev) => {
                  const existingIdx = prev.findIndex(
                    (t) => t.id === newTable.id,
                  );
                  if (existingIdx >= 0) {
                    const copy = [...prev];
                    copy[existingIdx] = newTable;
                    return copy;
                  }
                  return [...prev, newTable];
                });
                if (newTable.qr) {
                  setQrCodesList((prev) => [
                    ...prev.filter((q) => q.id !== newTable.qr?.id),
                    newTable.qr!,
                  ]);
                }
                fetchTablesAndQRs();
              }}
              onTableUpdated={(updatedTable) => {
                setTablesList((prev) =>
                  prev.map((t) =>
                    t.id === updatedTable.id ? updatedTable : t,
                  ),
                );
                if (updatedTable.qr) {
                  const newQr = updatedTable.qr;
                  setQrCodesList((prev) => {
                    const retiredPrev = prev.map((q) =>
                      q.type === 'table' && q.table?.id === updatedTable.id && q.id !== newQr.id
                        ? { ...q, active: false, retiredAt: q.retiredAt || new Date().toISOString() }
                        : q,
                    );
                    const withoutSameId = retiredPrev.filter((q) => q.id !== newQr.id);
                    return [...withoutSameId, newQr];
                  });
                }
                fetchTablesAndQRs();
              }}
              onTransferDevice={async (tableId, sessionId, input) => {
                const requestId = crypto.randomUUID();
                await recoverOwnerTableSession(sessionId, {
                  challenge: input.challenge,
                  requestId,
                  expectedVersion: input.expectedVersion,
                  reason: input.reason,
                  confirm: true,
                });
                await fetchTablesAndQRs();
              }}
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
            <div className="flex-1 max-w-3xl mx-auto w-full py-4 space-y-4">
              {isSettingsLoading ? (
                <SettingsTabSkeleton />
              ) : (
                <>
                  {/* CARD 1: Điều khiển trạng thái tiếp nhận đơn hàng quán (P6-G02) */}
                  <StoreAdmissionControlCard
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

                  {/* CARD 2: Quy trình đặt món tại bàn — TẾT QR QUICK + EXCLUSIVE I02 */}
                  <TableOrderingModeCard
                    initialMode={orderingSettings?.tableEntryMode ?? "PIN_REQUIRED"}
                    initialVersion={orderingSettings?.version ?? 1}
                    locationPolicy={orderingSettings?.locationPolicy ?? null}
                    isDineInAccepting={
                      orderingSettings
                        ? orderingSettings.acceptDineIn
                        : acceptingOrders !== false
                    }
                    onModeUpdated={(newSettings) => {
                      setOrderingSettings(newSettings);
                    }}
                  />

                  {/* CARD 3: QR Mua mang đi tại quầy (P2-G04, lọc chính xác mã active chưa thu hồi theo UI-01) */}
                  <TakeawayQrCard
                    storeName={storeName}
                    initialQrCode={qrCodesList.find(
                      (q) => q.type === "takeaway" && q.active && !q.retiredAt,
                    )}
                    onQrUpdated={(updatedQr) => {
                      setQrCodesList((prev) => {
                        const filtered = prev.filter((q) => q.type !== "takeaway");
                        return [...filtered, updatedQr];
                      });
                      fetchTablesAndQRs();
                    }}
                  />

                  {/* CARD 3: Cổng thanh toán VietQR (Tự động chuyển khoản qua PayOS Gateway) */}
                  <VietQrPaymentSettingsCard
                    onNavigateToOrders={() => handleTabChange("orders")}
                  />

                  {/* CARD 4: Âm báo & Giọng nói thông minh (VOICE — I02) */}
                  <VoiceNotificationSettingsCard
                    facade={voiceFacade}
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
