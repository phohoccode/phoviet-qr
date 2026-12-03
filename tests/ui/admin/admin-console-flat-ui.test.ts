import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminOverviewSkeleton } from "@/components/admin/AdminOverviewSkeleton";
import { AdminConsoleShell } from "@/components/admin/AdminConsoleShell";
import { AdminLoginSection } from "@/components/admin/AdminLoginSection";
import { CreateStoreDialog } from "@/components/admin/CreateStoreDialog";
import { ManageStoreDialog } from "@/components/admin/ManageStoreDialog";
import { listStoreTypePresets } from "@/lib/stores/presets";
import type { AdminOverviewPayload } from "@/types/contracts/admin";

const sampleOverview: AdminOverviewPayload = {
  storeTypes: listStoreTypePresets().map((preset) => ({
    type: preset.type,
    label: preset.label,
    description: preset.description,
    defaultProfile: preset.defaultProfile,
  })),
  stores: [
    {
      id: "store-1",
      name: "Tiệm Trà Sữa May",
      slug: "may-cafe",
      storeType: "cafe_tea",
      status: "active",
      acceptingOrders: true,
      payosConfigured: true,
      timezone: "Asia/Ho_Chi_Minh",
      profileConfig: listStoreTypePresets()[1].defaultProfile,
      owner: { authUserId: "own-1", email: "may@example.com" },
      kdsDevices: [
        {
          authUserId: "kds-1",
          email: "kds@example.com",
          expiresAt: "2026-12-31T00:00:00.000Z",
          active: true,
        },
      ],
      stats: {
        tablesCount: 4,
        menuItemsCount: 5,
        ordersCount: 12,
        activeKdsCount: 1,
      },
      createdAt: "2026-12-01T00:00:00.000Z",
    },
  ],
  auditLogs: [],
};

describe("Super Admin Flat UI, Skeleton & Standardized Animated Dialogs", () => {
  it("renders AdminOverviewSkeleton with loading semantics", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminOverviewSkeleton, { includeHeader: true }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("animate-pulse");
    expect(html).toContain("shadow-none");
  });

  it("renders AdminConsoleShell using Flat UI and embedded Search icon", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminConsoleShell, {
        initialData: sampleOverview,
        adminLabel: "Super Admin",
        logoutAction: async () => {},
      }),
    );
    expect(html).toContain("lucide-search");
    expect(html).toContain("z-10");
    expect(html).toContain("shadow-none");
    expect(html).toContain("bg-white");
    expect(html).not.toContain("bg-[#F7F8F7]");
    expect(html).not.toContain("shadow-sm");
    expect(html).toContain("Tiệm Trà Sữa May");
    expect(html).toContain("PayOS sẵn sàng");

    const loginHtml = renderToStaticMarkup(
      React.createElement(AdminLoginSection, { systemMessage: null }),
    );
    expect(loginHtml).toContain("Đăng nhập Super Admin");
    expect(loginHtml).toContain("rounded-[24px]");
    expect(loginHtml).toContain("border-slate-200/80");
  });

  it("renders CreateStoreDialog & ManageStoreDialog with common animations, sheet handles, and flat zero-nested-box sections", () => {
    const createHtml = renderToStaticMarkup(
      React.createElement(CreateStoreDialog, {
        isOpen: true,
        storeTypes: sampleOverview.storeTypes,
        onClose: () => {},
        onCreated: () => {},
      }),
    );
    expect(createHtml).toContain('role="dialog"');
    expect(createHtml).toContain("animate-dialog-backdrop-in");
    expect(createHtml).toContain("animate-sheet-slide-up sm:animate-dialog-card-in");
    expect(createHtml).toContain("rounded-full bg-slate-300");
    expect(createHtml).toContain("lucide-eye");
    expect(createHtml).not.toContain("sm:shadow-2xl");

    const manageHtml = renderToStaticMarkup(
      React.createElement(ManageStoreDialog, {
        store: sampleOverview.stores[0],
        storeTypes: sampleOverview.storeTypes,
        onClose: () => {},
        onUpdated: () => {},
      }),
    );
    expect(manageHtml).toContain('role="dialog"');
    expect(manageHtml).toContain("animate-dialog-backdrop-in");
    expect(manageHtml).toContain("animate-sheet-slide-up sm:animate-dialog-card-in");
    expect(manageHtml).toContain('role="tablist"');
    expect(manageHtml).toContain("Thanh toán PayOS");
    expect(manageHtml).not.toContain("sm:shadow-2xl");
    expect(manageHtml).not.toContain("bg-slate-50/70 border");

    const unconfiguredHtml = renderToStaticMarkup(
      React.createElement(ManageStoreDialog, {
        store: {
          ...sampleOverview.stores[0],
          payosConfigured: false,
          payosConfig: {
            configured: false,
            source: "none",
            enabled: false,
            clientIdMasked: null,
            accountNumberMasked: null,
            returnOrigin: null,
            updatedAt: null,
            hasDbRecord: false,
          },
        },
        storeTypes: sampleOverview.storeTypes,
        onClose: () => {},
        onUpdated: () => {},
      }),
    );
    expect(unconfiguredHtml).toContain("Cấu hình PayOS ngay");

    const suspendedHtml = renderToStaticMarkup(
      React.createElement(ManageStoreDialog, {
        store: {
          ...sampleOverview.stores[0],
          status: "suspended",
          acceptingOrders: false,
        },
        storeTypes: sampleOverview.storeTypes,
        onClose: () => {},
        onUpdated: () => {},
      }),
    );
    expect(suspendedHtml).toContain("Cho phép nhận đơn (tự tắt khi tạm khóa)");
  });
});
