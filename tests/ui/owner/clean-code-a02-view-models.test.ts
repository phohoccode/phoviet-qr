import { describe, expect, it } from "vitest";
import type { OwnerMenuItem } from "@contracts";
import type { OwnerQrCode, OwnerTable } from "@/types/contracts/table-qr";
import {
  filterOwnerTables,
  getActiveTableQr,
  getOwnerTableCounts,
} from "@/components/owner/tables/table-management-view-model";
import {
  createMenuItemWriteInput,
  createOwnerMenuItemDraft,
  patchMenuItemWriteInput,
  validateOwnerMenuItemDraft,
} from "@/components/owner/menu/owner-menu-item-form-model";

const table = (id: string, active: boolean, occupied: boolean): OwnerTable => ({
  id,
  label: id,
  active,
  status: occupied ? "occupied" : "empty",
  isActive: active,
  session: occupied
    ? {
        id: `${id}-session`,
        status: "open",
        orderCount: 0,
        totalVnd: 0,
        paymentStatus: "unpaid",
        version: 1,
        openedAt: "2026-10-26T00:00:00Z",
        closedAt: null,
      }
    : null,
  updatedAt: "2026-10-26T00:00:00Z",
  qr: null,
});

const qr = (id: string, tableId: string, active: boolean, retiredAt: string | null): OwnerQrCode => ({
  id,
  publicCode: id,
  path: `/q/${id}`,
  publicUrl: `http://localhost/q/${id}`,
  type: "table",
  active,
  retiredAt,
  createdAt: "2026-10-26T00:00:00Z",
  updatedAt: "2026-10-26T00:00:00Z",
  table: { id: tableId, label: tableId, active: true },
});

describe("CLEAN CODE A02 UI view models", () => {
  it("preserves QR rotation ordering and table-projection fallback", () => {
    const oldQr = qr("old", "t1", false, "2026-10-26T01:00:00Z");
    const newQr = qr("new", "t1", true, null);
    const projected = { ...table("t1", true, false), qr: newQr };

    expect(getActiveTableQr("t1", [oldQr, newQr], [projected])?.id).toBe("new");
    expect(getActiveTableQr("t1", [oldQr], [projected])?.id).toBe("new");
  });

  it("keeps owner table filters and counts deterministic", () => {
    const tables = [table("A", true, false), table("B", true, true), table("C", false, false)];
    expect(filterOwnerTables(tables, " a ", "all").map((item) => item.id)).toEqual(["A"]);
    expect(filterOwnerTables(tables, "", "occupied").map((item) => item.id)).toEqual(["B"]);
    expect(filterOwnerTables(tables, "", "empty").map((item) => item.id)).toEqual(["A"]);
    expect(filterOwnerTables(tables, "", "inactive").map((item) => item.id)).toEqual(["C"]);
    expect(getOwnerTableCounts(tables)).toEqual({ occupied: 1, empty: 1, inactive: 1 });
  });

  it("maps create and patch drafts without changing wire fields", () => {
    const draft = {
      name: "  Pho  ",
      categoryId: "cat-1",
      priceMode: "variants" as const,
      priceDisplay: "35.000",
      variants: [
        { name: "Regular", priceVnd: 35000, isDefault: true, isActive: true, sortOrder: 1 },
      ],
      description: "  ngon  ",
      imageUrl: "  https://example.test/p.jpg ",
      isAvailable: true,
      isActive: false,
      options: [{ name: "Trứng", priceDeltaVnd: 5000, available: true }],
    };

    expect(createMenuItemWriteInput(draft, "req-1")).toEqual({
      requestId: "req-1",
      name: "Pho",
      categoryId: "cat-1",
      priceMode: "variants",
      priceVnd: 35000,
      variants: [{ name: "Regular", priceVnd: 35000, isDefault: true, isActive: true, sortOrder: 1 }],
      description: "ngon",
      imageUrl: "https://example.test/p.jpg",
      available: true,
      active: false,
      options: [{ name: "Trứng", priceDeltaVnd: 5000, available: true }],
    });
    expect(patchMenuItemWriteInput(draft, "req-2", "v1").expectedUpdatedAt).toBe("v1");
  });

  it("retains edit initialization and validation rules", () => {
    const item: OwnerMenuItem = {
      id: "item-1",
      name: "Pho",
      categoryId: "cat-2",
      description: null,
      priceVnd: 25000,
      priceMode: "single",
      variants: [],
      imageUrl: null,
      available: false,
      active: true,
      options: [],
      updatedAt: "2026-10-26T00:00:00Z",
    };
    expect(createOwnerMenuItemDraft(item, "cat-1")).toMatchObject({
      categoryId: "cat-2",
      priceDisplay: "25.000",
      isAvailable: false,
    });

    const errors = validateOwnerMenuItemDraft(
      {
        name: "",
        categoryId: "",
        priceMode: "variants",
        priceDisplay: "",
        variants: [
          { name: "A", priceVnd: 1, isDefault: true, isActive: false, sortOrder: 1 },
          { name: "a", priceVnd: 2, isDefault: false, isActive: false, sortOrder: 2 },
        ],
        description: "",
        imageUrl: "",
        options: [{ name: "", priceDeltaVnd: 0, available: true }],
      },
      "idle",
    );
    expect(errors.name).toBeDefined();
    expect(errors.categoryId).toBeDefined();
    expect(errors.variants).toBeDefined();
    expect(errors.option_0).toBeDefined();
  });
});

