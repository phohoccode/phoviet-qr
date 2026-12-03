import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { OwnerMenuCategory, OwnerMenuItem } from "@contracts";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { OwnerAddTableOrderDrawer } from "@/components/owner/tables/OwnerAddTableOrderDrawer";
import { OwnerTableGrid } from "@/components/owner/tables/OwnerTableGrid";
import { TableBillSettlementSheet } from "@/components/owner/tables/TableBillSettlementSheet";

const openTable: OwnerTable = {
  id: "11111111-1111-4000-8000-111111111111",
  label: "Bàn 05",
  active: true,
  updatedAt: "2026-12-03T00:00:00.000Z",
  qr: null,
  session: {
    id: "22222222-2222-4000-8000-222222222222",
    status: "open",
    openedAt: "2026-12-03T00:00:00.000Z",
    closedAt: null,
    orderCount: 1,
    totalVnd: 55000,
    paymentStatus: "unpaid",
    version: 1,
  },
};

const sampleCategories: OwnerMenuCategory[] = [
  {
    id: "cat-1",
    name: "Đồ uống",
    sortOrder: 1,
    active: true,
    updatedAt: "2026-12-03T00:00:00.000Z",
  },
];

const sampleItems: OwnerMenuItem[] = [
  {
    id: "item-1",
    categoryId: "cat-1",
    categoryName: "Đồ uống",
    name: "Trà đá",
    description: null,
    priceVnd: 5000,
    priceMode: "single",
    variants: [],
    imageUrl: null,
    available: true,
    sortOrder: 1,
    updatedAt: "2026-12-03T00:00:00.000Z",
    options: [],
  },
  {
    id: "item-2",
    categoryId: "cat-1",
    categoryName: "Đồ uống",
    name: "Cà phê sữa đá",
    description: null,
    priceVnd: 0,
    priceMode: "variants",
    variants: [
      {
        id: "var-m",
        name: "Size M",
        priceVnd: 29000,
        isActive: true,
        isDefault: true,
        sortOrder: 1,
      },
    ],
    imageUrl: null,
    available: true,
    sortOrder: 2,
    updatedAt: "2026-12-03T00:00:00.000Z",
    options: [],
  },
];

describe("Owner Assisted Dine-In Order UI", () => {
  it("renders OwnerAddTableOrderDrawer with kitchen/served modes and menu items", () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerAddTableOrderDrawer, {
        isOpen: true,
        table: openTable,
        sessionId: openTable.session!.id,
        initialCategories: sampleCategories,
        initialMenuItems: sampleItems,
        onClose: () => {},
        onOrderAdded: () => {},
      }),
    );

    expect(html).toContain("Thêm món · Bàn 05");
    expect(html).toContain("Gửi bếp KDS");
    expect(html).toContain("Đã mang ra (Ghi bill)");
    expect(html).toContain("Trà đá");
    expect(html).toContain("Cà phê sữa đá");
    expect(html).toContain("Có tùy chọn");
    expect(html).toContain("Chọn món để thêm");
  });

  it("shows + Thêm món button on open tables in OwnerTableGrid and TableBillSettlementSheet", () => {
    const gridHtml = renderToStaticMarkup(
      React.createElement(OwnerTableGrid, {
        tables: [openTable],
        hasActiveQr: () => true,
        openingTableId: null,
        togglingTableId: null,
        openMenuTableId: null,
        onMenuChange: () => {},
        onEdit: () => {},
        onViewQr: () => {},
        onToggleActive: () => {},
        onEndEmptySession: () => {},
        onDelete: () => {},
        onOpenDetail: () => {},
        onOpenSession: () => {},
        onAddOrder: () => {},
      }),
    );
    expect(gridHtml).toContain("Thêm món");

    const openBillHtml = renderToStaticMarkup(
      React.createElement(TableBillSettlementSheet, {
        table: openTable,
        isOpen: true,
        onClose: () => {},
        onOpenAddOrder: () => {},
      }),
    );
    expect(openBillHtml).toContain("Thêm món");

    const checkoutPendingTable: OwnerTable = {
      ...openTable,
      session: {
        ...openTable.session!,
        status: "checkout_pending",
      },
    };
    const pendingBillHtml = renderToStaticMarkup(
      React.createElement(TableBillSettlementSheet, {
        table: checkoutPendingTable,
        isOpen: true,
        onClose: () => {},
        onOpenAddOrder: () => {},
      }),
    );
    expect(pendingBillHtml).not.toContain(">Thêm món<");
  });
});
