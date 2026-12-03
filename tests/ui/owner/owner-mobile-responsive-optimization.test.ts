import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OwnerHeader } from "@/components/owner/OwnerHeader";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { QueueHeader } from "@/components/owner/orders/QueueHeader";
import { OrderFilters } from "@/components/owner/orders/OrderFilters";
import { DailyRevenueReportView } from "@/components/owner/reports/DailyRevenueReportView";

describe("Owner Dashboard Mobile UI Optimization (< md)", () => {
  describe("1. OwnerHeader Mobile Layout", () => {
    it("renders compact mobile quick action icons row (Tv, Sound, Refresh, Logout)", () => {
      const html = renderToStaticMarkup(
        React.createElement(OwnerHeader, {
          storeName: "Phở Việt",
          activeTab: "orders",
          onTabChange: () => {},
        })
      );

      // Sticky header cố định vị trí khi cuộn trên mobile
      expect(html).toContain("sticky top-0 z-30");

      // Cụm icon mobile md:hidden
      expect(html).toContain("md:hidden");
      expect(html).toContain("/kitchen/display");
      expect(html).toContain("Màn hình bếp");
      expect(html).toContain("Làm mới dữ liệu");
      expect(html).toContain("lucide-tv");
      expect(html).toContain("lucide-refresh-cw");

      // Desktop pills được ẩn trên mobile (hidden md:flex)
      expect(html).toContain("hidden md:flex");
    });
  });

  describe("2. OwnerShell Mobile Bottom Navigation Bar", () => {
    it("renders fixed bottom navigation bar on mobile with all 5 tabs (including Cài đặt)", () => {
      const html = renderToStaticMarkup(
        React.createElement(OwnerShell, {
          storeName: "Phở Việt",
          orders: [],
          initialTab: "orders",
        })
      );

      // Shell cố định viewport để header không bị cuộn trôi
      expect(html).toContain("h-[100dvh]");
      expect(html).toContain("max-h-[100dvh]");
      expect(html).toContain("overflow-hidden");

      // Bottom nav exists with mobile visibility
      expect(html).toContain("aria-label=\"Thanh điều hướng chính trên di động\"");
      expect(html).toContain("fixed bottom-0");
      expect(html).toContain("grid-cols-5");

      // Đầy đủ 5 tabs: Đơn hàng, Bàn, Thực đơn, Báo cáo, Cài đặt
      expect(html).toContain("Đơn hàng");
      expect(html).toContain("Bàn");
      expect(html).toContain("Thực đơn");
      expect(html).toContain("Báo cáo");
      expect(html).toContain("Cài đặt");

      // Active tab (orders) has green pill styling
      expect(html).toContain("bg-[#35977D] text-white shadow-xs");
    });
  });

  describe("3. QueueHeader Visibility", () => {
    it("is hidden on mobile (hidden md:flex) to avoid redundant controls", () => {
      const html = renderToStaticMarkup(
        React.createElement(QueueHeader, {
          counts: { accepted: 0, preparing: 2, ready: 1, paymentException: 0 },
          lastUpdated: new Date(),
          isLoading: false,
          onRefresh: () => {},
        })
      );

      expect(html).toContain("hidden md:flex");
      expect(html).toContain("Đơn hàng");
      expect(html).toContain("data-testid=\"open-kitchen-display-link\"");
    });
  });

  describe("4. OrderFilters Mobile 2-Tier Controls", () => {
    it("renders Tier 1 segmented tabs (Hàng đợi, Lịch sử, Thanh toán) and Tier 2 status chips on mobile", () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderFilters, {
          view: "queue",
          onViewChange: () => {},
          typeFilter: "all",
          onTypeChange: () => {},
          statusFilter: "all",
          onStatusChange: () => {},
          counts: { accepted: 0, preparing: 2, ready: 1, paymentException: 0 },
          totalOrders: 3,
        })
      );

      // Mobile controls wrapper
      expect(html).toContain("md:hidden");
      expect(html).toContain("Hàng đợi");
      expect(html).toContain("Lịch sử");
      expect(html).toContain("Thanh toán");

      // Tier 2 status chips: hidden "Chờ xác nhận" when accepted count is 0
      expect(html).toContain("Tất cả (3)");
      expect(html).not.toContain("Chờ xác nhận (0)");
      expect(html).toContain("Đang làm (2)");
      expect(html).toContain("Sẵn sàng (1)");

      // Channel filter button (SlidersHorizontal icon)
      expect(html).toContain("lucide-sliders-horizontal");
      expect(html).toContain("Lọc hình thức phục vụ");

      // Desktop layout is preserved
      expect(html).toContain("hidden md:block");
      expect(html).toContain("Tất cả trạng thái");
    });
  });

  describe("5. DailyRevenueReportView Mobile Optimization", () => {
    it("renders compact mobile header and preserves desktop layout", () => {
      const html = renderToStaticMarkup(
        React.createElement(DailyRevenueReportView, {
          initialDate: "2026-10-26",
        })
      );

      // Mobile compact card
      expect(html).toContain("md:hidden");
      expect(html).toContain("Báo cáo doanh thu");
      expect(html).toContain("Xuất file");
      expect(html).toContain("Hôm nay");
      expect(html).toContain("Hôm qua");
      expect(html).toContain("26/10");
      expect(html).toContain("Tất cả");
      expect(html).toContain("Tại bàn");
      expect(html).toContain("Mang đi");

      // Desktop layout is preserved
      expect(html).toContain("hidden md:block");
      expect(html).toContain("Báo cáo doanh thu cuối ngày");
      expect(html).toContain("Ngày:");

      // Ngăn chặn tràn ngang (horizontal drag/scroll) do input[type="date"] trên iOS Safari
      expect(html).toContain("overflow-x-hidden");
      expect(html).toContain("relative shrink-0 overflow-hidden rounded-xl");
    });

    it("locks horizontal overflow on OwnerShell main container for scrollable tabs (reports & settings)", () => {
      const htmlReports = renderToStaticMarkup(
        React.createElement(OwnerShell, {
          storeName: "Phở Việt",
          orders: [],
          initialTab: "reports",
        })
      );

      expect(htmlReports).toContain("overflow-y-auto overflow-x-hidden overscroll-x-none");
    });
  });
});
