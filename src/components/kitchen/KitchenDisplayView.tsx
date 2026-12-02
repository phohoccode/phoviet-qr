"use client";

import React, { useEffect, useRef, useMemo, useState, useCallback } from "react";
import { useKitchenSnapshot } from "@/features/kitchen/use-kitchen-snapshot";
import type { KitchenSnapshot } from "@/features/kitchen/schemas";
import type { ConnectionViewState } from "@/features/realtime/types";
import {
  parseKitchenStationParam,
  resolveOrderLineStation,
  type KitchenStationFilter,
} from "@/lib/orders/station";
import {
  KitchenSummaryBar,
  type AggregatedKitchenItem,
} from "./KitchenSummaryBar";
import { KitchenTicketCard } from "./KitchenTicketCard";
import { KitchenEmptyState } from "./KitchenEmptyState";
import { KitchenOfflineBanner } from "./KitchenOfflineBanner";
import { KitchenDeviceLogin } from "./KitchenDeviceLogin";
import { playNotificationChime, type KitchenOrder } from "./types";
import { soundManager } from "@/lib/audio/sound-manager";
import { soundDeduplicator } from "@/lib/audio/sound-deduplicator";
import { resolveStoreProfileConfig } from "@/lib/stores/presets";

export interface KitchenDisplayViewProps {
  overrideSnapshot?: KitchenSnapshot | null;
  overrideConnection?: Partial<ConnectionViewState>;
  initialStation?: KitchenStationFilter;
  className?: string;
}

function getAdaptiveGridClass(count: number): string {
  if (count === 1) {
    return "max-w-4xl w-full min-w-0 mx-auto my-auto flex flex-col justify-center";
  }
  if (count === 2) {
    return "grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 lg:gap-5 w-full min-w-0 items-start max-w-6xl mx-auto";
  }
  if (count <= 4) {
    return "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 w-full min-w-0 items-start";
  }
  return "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 w-full min-w-0 items-start";
}

function formatKitchenOrderTarget(order: KitchenOrder): string {
  return (
    order.tableLabel ||
    (order.type === "dine_in"
      ? `đơn số ${order.ticketNo}`
      : `đơn mang đi số ${order.ticketNo}`)
  );
}

function announceNewKitchenOrders(orders: KitchenOrder[]): void {
  if (orders.length === 0) return;

  void soundManager.playNewOrder("kitchen").then((played) => {
    if (!played && soundManager.isEnabled()) {
      playNotificationChime();
    }
    if (
      soundManager.isEnabled() &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      try {
        // Ngắt câu đọc cũ đang xếp hàng để giờ cao điểm không bị trễ nhịp
        window.speechSynthesis.cancel();

        let text: string;
        if (orders.length === 1) {
          text = `Có đơn mới ${formatKitchenOrderTarget(orders[0])}`;
        } else {
          const preview = orders
            .slice(0, 3)
            .map(formatKitchenOrderTarget)
            .join(", ");
          const remaining = orders.length - 3;
          text =
            remaining > 0
              ? `Có ${orders.length} đơn mới: ${preview}, và ${remaining} đơn khác`
              : `Có ${orders.length} đơn mới: ${preview}`;
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "vi-VN";
        utterance.rate = 1.05;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Bỏ qua nếu thiết bị TV không hỗ trợ Web Speech API
      }
    }
  });
}

/**
 * KitchenDisplayView — Màn hình Zero-Touch Kitchen Display (KDS 100% Thụ Động):
 * - Ẩn toàn bộ thanh điều hướng thừa, nút thao tác đơn và giá tiền.
 * - Thanh "Tổng hợp món đang chờ" trên đỉnh cộng dồn số lượng món trên tất cả các bàn.
 * - Bộ lọc khu vực gọn nhẹ ở góc màn hình & đồng bộ URL (?station=food | ?station=drink).
 * - Lưới thẻ bàn FIFO cỡ chữ cực lớn, ghi chú khách hàng nổi bật, tự động ẩn real-time khi lên món / thanh toán.
 * - Screen Wake Lock API giữ màn hình TV / iPad luôn sáng liên tục.
 */
export const KitchenDisplayView: React.FC<KitchenDisplayViewProps> = ({
  overrideSnapshot,
  overrideConnection,
  initialStation,
  className = "",
}) => {
  const liveConnection = useKitchenSnapshot();

  const [userStationFilter, setUserStationFilter] =
    useState<KitchenStationFilter | null>(() => {
      if (initialStation) return null;
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const raw = params.get("station");
        return raw ? parseKitchenStationParam(raw) : null;
      }
      return null;
    });

  const stationFilter: KitchenStationFilter =
    userStationFilter ?? initialStation ?? "all";

  const handleStationChange = useCallback((next: KitchenStationFilter) => {
    setUserStationFilter(next);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        if (next === "all") {
          url.searchParams.delete("station");
        } else {
          url.searchParams.set("station", next);
        }
        window.history.replaceState(null, "", url.toString());
      } catch {
        // Bỏ qua nếu môi trường test không có URL hợp lệ
      }
    }
  }, []);

  const snapshot =
    overrideSnapshot !== undefined ? overrideSnapshot : liveConnection.snapshot;
  const state: ConnectionViewState = {
    ...liveConnection.state,
    ...overrideConnection,
  };

  const snapshotStore = snapshot?.store;
  const storeProfile = useMemo(
    () =>
      snapshotStore
        ? resolveStoreProfileConfig(
            snapshotStore.storeType,
            snapshotStore.profileConfig,
          )
        : null,
    [snapshotStore],
  );

  const isStationSplitEnabled =
    storeProfile?.features.enableStationSplit ?? true;
  const effectiveStationFilter: KitchenStationFilter = isStationSplitEnabled
    ? stationFilter
    : "all";

  // Lọc đơn và dòng món theo khu vực (?station=... / all), bảo toàn thứ tự FIFO
  const filteredOrders: KitchenOrder[] = useMemo(() => {
    const rawOrders = snapshot?.orders ?? [];
    if (effectiveStationFilter === "all") return rawOrders;

    const result: KitchenOrder[] = [];
    for (const order of rawOrders) {
      const matchingLines = order.lines.filter(
        (line) =>
          resolveOrderLineStation(
            {
              station: line.station,
              categoryName: line.categoryName,
              name: line.name,
            },
            storeProfile ?? undefined,
          ) === effectiveStationFilter,
      );
      if (matchingLines.length > 0) {
        result.push(
          matchingLines.length === order.lines.length
            ? order
            : { ...order, lines: matchingLines },
        );
      }
    }
    return result;
  }, [snapshot?.orders, effectiveStationFilter, storeProfile]);

  // Cộng dồn tổng số lượng từng món trên tất cả các bàn đang chờ
  const aggregatedItems: AggregatedKitchenItem[] = useMemo(() => {
    const totals = new Map<string, AggregatedKitchenItem>();
    for (const order of filteredOrders) {
      for (const line of order.lines) {
        const displayLabel = line.variantName
          ? `${line.name} (${line.variantName})`
          : line.name;
        const key = displayLabel.toLowerCase();
        const existing = totals.get(key);
        if (existing) {
          existing.quantity += line.quantity;
        } else {
          totals.set(key, {
            key,
            label: displayLabel,
            quantity: line.quantity,
          });
        }
      }
    }
    return [...totals.values()].sort(
      (a, b) => b.quantity - a.quantity || a.label.localeCompare(b.label, "vi"),
    );
  }, [filteredOrders]);

  // Phát chuông / giọng đọc thông báo khi có đơn mới nhảy vào Kitchen (lọc theo trạm hiện tại)
  const hasInitializedKitchenBaselineRef = useRef(false);

  useEffect(() => {
    if (!snapshot) return;

    if (!hasInitializedKitchenBaselineRef.current) {
      if (snapshot.orders.length > 0) {
        soundDeduplicator.seedBaseline(
          snapshot.orders.map((o) => `kitchen-new-order:${o.id}`),
        );
      }
      hasInitializedKitchenBaselineRef.current = true;
      return;
    }

    const newlyArrivedOrders: KitchenOrder[] = [];
    for (const order of filteredOrders) {
      if (soundDeduplicator.checkAndMark(`kitchen-new-order:${order.id}`)) {
        newlyArrivedOrders.push(order);
      }
    }
    if (newlyArrivedOrders.length > 0) {
      announceNewKitchenOrders(newlyArrivedOrders);
    }
  }, [snapshot, filteredOrders]);

  // Screen Wake Lock API: giữ màn hình TV / iPad luôn sáng và tự động xin lại khi quay lại tab
  useEffect(() => {
    if (typeof window === "undefined" || !("wakeLock" in navigator)) return;

    let cancelled = false;
    let sentinel: WakeLockSentinel | null = null;

    const acquireWakeLock = async () => {
      if (cancelled || document.visibilityState !== "visible" || sentinel !== null) {
        return;
      }
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await lock.release().catch(() => {});
          return;
        }
        sentinel = lock;
        lock.addEventListener("release", () => {
          if (sentinel === lock) {
            sentinel = null;
          }
          if (!cancelled && document.visibilityState === "visible") {
            void acquireWakeLock();
          }
        });
      } catch {
        // Một số trình duyệt cần tương tác đầu tiên để cấp quyền Wake Lock
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void acquireWakeLock();
      }
    };

    const handleInteraction = () => {
      if (!sentinel) {
        void acquireWakeLock();
      }
    };

    void acquireWakeLock();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pointerdown", handleInteraction, { passive: true });
    window.addEventListener("keydown", handleInteraction);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pointerdown", handleInteraction);
      window.removeEventListener("keydown", handleInteraction);
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, []);

  // Hỗ trợ phím tắt F để bật/tắt Fullscreen trên TV/PC nếu cần
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === "f" || e.key === "F") &&
        !["input", "textarea"].includes(
          (e.target as HTMLElement)?.tagName?.toLowerCase(),
        )
      ) {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  if (state.mode === "unauthorized" && !snapshot) {
    return (
      <KitchenDeviceLogin
        onSuccess={async () => {
          await liveConnection.retry();
        }}
      />
    );
  }

  const isOfflineOrError = state.mode === "offline" || state.mode === "error";

  return (
    <div
      data-testid="kds-root-view"
      className={`h-screen h-[100dvh] max-h-[100dvh] w-full max-w-[100vw] bg-[#F5F6F5] text-slate-900 flex flex-col font-sans antialiased select-none overflow-hidden overscroll-x-none ${className}`}
    >
      {/* 1. Thanh Tổng hợp món đang chờ & Bộ lọc khu vực động theo quán */}
      <KitchenSummaryBar
        aggregatedItems={aggregatedItems}
        stationFilter={effectiveStationFilter}
        onStationChange={handleStationChange}
        connectionMode={state.mode}
        isStale={state.isStale}
        storeName={snapshot?.store?.name}
        stations={isStationSplitEnabled ? storeProfile?.kitchen.stations : []}
        showSummaryBar={storeProfile?.kitchen.showSummaryBar}
      />

      {/* 2. Cảnh báo mất kết nối mạng (chỉ hiện khi đứt kết nối) */}
      <KitchenOfflineBanner
        isStale={state.isStale}
        isOffline={isOfflineOrError}
        lastSyncedAt={state.lastSyncedAt}
        onRetry={() => void liveConnection.retry()}
      />

      {/* 3. Lưới thẻ bàn FIFO (100% Thụ động — không nút bấm, không giá tiền) */}
      <main className="flex-1 min-h-0 min-w-0 w-full overflow-y-auto overflow-x-hidden overscroll-x-none p-3 sm:p-4 lg:p-6 kds-scrollbar pb-8">
        {filteredOrders.length === 0 ? (
          <KitchenEmptyState />
        ) : (
          <div className="w-full min-w-0 flex-1 flex flex-col justify-start">
            {filteredOrders.length >= 5 && (
              <div className="w-full flex items-center justify-between text-xs font-semibold text-slate-500 pb-2.5 px-1 select-none">
                <span>
                  Hiển thị {filteredOrders.length} phiếu chế biến (Thứ tự tiếp
                  nhận FIFO)
                </span>
                <span className="hidden sm:inline">
                  Thứ tự ưu tiên từ trái sang phải
                </span>
              </div>
            )}
            <div
              data-testid="kds-tickets-grid"
              id="orders-grid"
              className={`w-full ${getAdaptiveGridClass(filteredOrders.length)}`}
            >
              {filteredOrders.map((order) => (
                <KitchenTicketCard
                  key={order.id}
                  order={order}
                  isSingleTicket={filteredOrders.length === 1}
                  layoutMode={storeProfile?.kitchen.layoutMode}
                />
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
