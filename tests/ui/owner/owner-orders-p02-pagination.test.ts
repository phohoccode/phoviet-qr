import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  resolvePaginationCounts,
  type PaginationCountResolutionInput,
} from "@/components/owner/orders/orders-pagination-types";
import { OrderFilters } from "@/components/owner/orders/OrderFilters";
import { OrdersPaginationFooter } from "@/components/owner/orders/OrdersPaginationFooter";
import { OwnerOrdersView } from "@/components/owner/orders/OwnerOrdersView";
import type { OrderDetail } from "../../../docs/contracts/types";

describe("PHỞ VIỆT — OWNER ORDERS PAGINATION P02 UI & LIFECYCLE TESTS", () => {
  const mockCounts = {
    accepted: 50,
    preparing: 40,
    ready: 38,
    paymentException: 3,
  };

  const createSampleOrder = (id: string, ticketNo: number): OrderDetail => ({
    id,
    storeId: "store-01",
    type: "dine_in",
    tableSessionId: "sess-01",
    table: { id: "tbl-01", label: "Bàn 01" },
    status: "accepted",
    statusLabel: "Chờ làm",
    fulfillmentStatus: "awaiting_preparation",
    paymentStatus: "unpaid",
    ticketNo,
    serviceDate: "2026-10-31",
    acceptedAt: "2026-10-31T08:00:00Z",
    totalVnd: 50000,
    itemCount: 1,
    createdAt: "2026-10-31T08:00:00Z",
    updatedAt: "2026-10-31T08:00:00Z",
    version: 1,
    lines: [
      {
        id: "line-01",
        orderId: id,
        menuItemId: "item-01",
        name: "Phở bò đặc biệt",
        variantName: "Tô lớn",
        quantity: 1,
        unitPriceVnd: 50000,
        lineTotalVnd: 50000,
        options: [],
        note: null,
      },
    ],
  });

  describe("1. resolvePaginationCounts — Accurate count resolution & FIFO labels", () => {
    it("Queue with all filters: computes exact total from accepted + preparing + ready (128 total)", () => {
      const input: PaginationCountResolutionInput = {
        view: "queue",
        typeFilter: "all",
        statusFilter: "all",
        loadedCount: 50,
        counts: mockCounts,
        hasMore: true,
        isLoading: false,
      };

      const res = resolvePaginationCounts(input);
      expect(res.loadedCount).toBe(50);
      expect(res.totalCount).toBe(128); // 50 + 40 + 38
      expect(res.isTotalExact).toBe(true);
      expect(res.summaryText).toBe("Đang hiển thị 50 / 128 đơn");
      expect(res.chipTotal).toBe(128);
      // Hàng đợi tuân thủ FIFO: nhãn là "đơn tiếp theo", không phải "cũ hơn"
      expect(res.loadMoreLabel).toBe("Tải thêm đơn tiếp theo");
    });

    it("History with unverified backend total: does NOT claim false 50 total", () => {
      const input: PaginationCountResolutionInput = {
        view: "history",
        typeFilter: "all",
        statusFilter: "all",
        loadedCount: 50,
        counts: mockCounts,
        hasMore: true,
        isLoading: false,
      };

      const res = resolvePaginationCounts(input);
      expect(res.loadedCount).toBe(50);
      expect(res.totalCount).toBeNull();
      expect(res.isTotalExact).toBe(false);
      // Hiển thị trung thực số lượng đã tải, không bịa đặt số tổng
      expect(res.summaryText).toBe("Đang hiển thị 50 đơn");
      // Chip không được gắn nhãn Tất cả (50) khi thực tế còn các trang sau
      expect(res.chipTotal).toBeNull();
      // Lịch sử sử dụng nhãn đơn cũ hơn
      expect(res.loadMoreLabel).toBe("Tải thêm đơn cũ hơn");
    });

    it("History with explicit backend total (P02 contract): displays exact X / Y", () => {
      const input: PaginationCountResolutionInput = {
        view: "history",
        typeFilter: "all",
        statusFilter: "all",
        loadedCount: 50,
        counts: mockCounts,
        hasMore: true,
        isLoading: false,
        explicitTotalMatching: 128,
      };

      const res = resolvePaginationCounts(input);
      expect(res.totalCount).toBe(128);
      expect(res.isTotalExact).toBe(true);
      expect(res.summaryText).toBe("Đang hiển thị 50 / 128 đơn");
      expect(res.chipTotal).toBe(128);
    });

    it("Exceptions tab: uses paymentException count as exact total", () => {
      const input: PaginationCountResolutionInput = {
        view: "exceptions",
        typeFilter: "all",
        statusFilter: "all",
        loadedCount: 3,
        counts: mockCounts,
        hasMore: false,
        isLoading: false,
      };

      const res = resolvePaginationCounts(input);
      expect(res.totalCount).toBe(3);
      expect(res.isTotalExact).toBe(true);
      expect(res.summaryText).toBe("Đang hiển thị 3 / 3 đơn");
      expect(res.chipTotal).toBe(3);
    });

    it("Initial loading state: shows placeholder without flashing 0", () => {
      const input: PaginationCountResolutionInput = {
        view: "queue",
        typeFilter: "all",
        statusFilter: "all",
        loadedCount: 0,
        counts: { accepted: 0, preparing: 0, ready: 0, paymentException: 0 },
        hasMore: false,
        isLoading: true,
      };

      const res = resolvePaginationCounts(input);
      expect(res.summaryText).toBe("Đang tải dữ liệu...");
      expect(res.chipTotal).toBeNull();
    });
  });

  describe("2. OrderFilters — Chip count presentation without false numbers", () => {
    it("renders 'Tất cả (128)' when total is confirmed by backend", () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderFilters, {
          view: "queue",
          onViewChange: () => {},
          typeFilter: "all",
          onTypeChange: () => {},
          statusFilter: "all",
          onStatusChange: () => {},
          totalOrders: 128,
          isLoading: false,
        })
      );

      expect(html).toContain("Tất cả (128)");
    });

    it("renders 'Tất cả' without number when total is unverified (null)", () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderFilters, {
          view: "history",
          onViewChange: () => {},
          typeFilter: "all",
          onTypeChange: () => {},
          statusFilter: "all",
          onStatusChange: () => {},
          totalOrders: null,
          isLoading: false,
        })
      );

      // Tuyệt đối không hiển thị Tất cả (50) hay con số giả
      expect(html).toContain("<span>Tất cả</span>");
      expect(html).not.toContain("Tất cả (");
    });

    it("renders spinner on Tất cả chip when loading", () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderFilters, {
          view: "queue",
          onViewChange: () => {},
          typeFilter: "all",
          onTypeChange: () => {},
          statusFilter: "all",
          onStatusChange: () => {},
          totalOrders: null,
          isLoading: true,
        })
      );

      expect(html).toContain("animate-spin");
      expect(html).toContain("Tất cả");
    });
  });

  describe("3. OrdersPaginationFooter — Sentinel, loading indicator & fallback", () => {
    it("renders sentinel element for IntersectionObserver when hasMore is true", () => {
      const sentinelRef = { current: null };
      const html = renderToStaticMarkup(
        React.createElement(OrdersPaginationFooter, {
          sentinelRef,
          hasMore: true,
          isLoadingMore: false,
          loadedCount: 50,
          totalCount: 128,
          loadMoreLabel: "Tải thêm đơn tiếp theo",
          onLoadMore: () => {},
        })
      );

      expect(html).toContain('data-testid="orders-infinite-sentinel"');
      expect(html).toContain('data-testid="orders-load-more-fallback-button"');
      expect(html).toContain("Tải thêm đơn tiếp theo");
    });

    it("renders loading more spinner without replacing existing list", () => {
      const html = renderToStaticMarkup(
        React.createElement(OrdersPaginationFooter, {
          hasMore: true,
          isLoadingMore: true,
          loadedCount: 50,
          totalCount: 128,
          loadMoreLabel: "Tải thêm đơn tiếp theo",
          onLoadMore: () => {},
        })
      );

      expect(html).toContain('data-testid="orders-loading-more-indicator"');
      expect(html).toContain("Đang tải thêm đơn...");
      expect(html).toContain("animate-spin");
      // Khi đang tải thêm, không hiện thêm nút fallback để tránh double-click
      expect(html).not.toContain('data-testid="orders-load-more-fallback-button"');
    });

    it("renders error state with retry button without wiping list", () => {
      const html = renderToStaticMarkup(
        React.createElement(OrdersPaginationFooter, {
          hasMore: true,
          isLoadingMore: false,
          loadedCount: 50,
          totalCount: 128,
          loadMoreLabel: "Tải thêm đơn cũ hơn",
          errorMessage: "Mất kết nối mạng khi tải thêm đơn",
          onLoadMore: () => {},
          onRetry: () => {},
        })
      );

      expect(html).toContain('data-testid="orders-load-more-error"');
      expect(html).toContain("Mất kết nối mạng khi tải thêm đơn");
      expect(html).toContain("Thử lại");
    });

    it("renders end-of-list message when all orders have been loaded", () => {
      const html = renderToStaticMarkup(
        React.createElement(OrdersPaginationFooter, {
          hasMore: false,
          isLoadingMore: false,
          loadedCount: 128,
          totalCount: 128,
          loadMoreLabel: "Tải thêm đơn tiếp theo",
          onLoadMore: () => {},
        })
      );

      expect(html).toContain('data-testid="orders-end-of-list"');
      expect(html).toContain("Đã hiển thị toàn bộ 128 đơn hàng");
      expect(html).not.toContain('data-testid="orders-infinite-sentinel"');
    });
  });

  describe("4. OwnerOrdersView — Complete integration & scroll boundaries", () => {
    it("renders bounded flex scroll container with custom scrollbar and count summary", () => {
      const orders = [
        createSampleOrder("ord-01", 1),
        createSampleOrder("ord-02", 2),
      ];

      const html = renderToStaticMarkup(
        React.createElement(OwnerOrdersView, {
          initialOrders: orders,
        })
      );

      // Kiểm tra cấu trúc container cuộn độc lập (bounded scroll)
      expect(html).toContain("min-h-0");
      expect(html).toContain("overflow-y-auto");
      expect(html).toContain("custom-scrollbar");

      // Kiểm tra thanh tóm tắt số lượng đơn
      expect(html).toContain('data-testid="orders-count-summary"');
      expect(html).toContain("Đang hiển thị");

      // Đơn hàng hiển thị đầy đủ
      expect(html).toContain("#001");
      expect(html).toContain("#002");
    });

    it("renders loading skeleton gracefully when initial orders is empty", () => {
      const html = renderToStaticMarkup(
        React.createElement(OwnerOrdersView, {
          initialOrders: [],
        })
      );

      // Khi initialOrders rỗng, component hiển thị skeleton chờ API nạp dữ liệu
      expect(html).toContain("Đang tải danh sách đơn hàng...");
      expect(html).not.toContain('data-testid="orders-load-more-fallback-button"');
    });
  });
});
