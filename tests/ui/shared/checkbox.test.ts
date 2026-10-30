import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Checkbox,
  CheckboxIndicator,
  CheckboxCard,
} from "@/components/ui/Checkbox";
import { ItemDetailSheet } from "@/components/customer/ItemDetailSheet";
import type { MenuItem } from "../../../docs/contracts/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe("Unified Checkbox UI System — Minimal Emerald POS", () => {
  describe("1. CheckboxIndicator component", () => {
    it("renders unchecked state with 1.5px border and white background", () => {
      const html = renderToStaticMarkup(
        React.createElement(CheckboxIndicator, { checked: false })
      );

      expect(html).toContain('data-state="unchecked"');
      expect(html).toContain("border-[#CBD5E1]");
      expect(html).toContain("bg-white");
      expect(html).not.toContain("lucide-check");
    });

    it("renders checked state with brand emerald #1D725E background and check icon", () => {
      const html = renderToStaticMarkup(
        React.createElement(CheckboxIndicator, { checked: true })
      );

      expect(html).toContain('data-state="checked"');
      expect(html).toContain("bg-[#1D725E]");
      expect(html).toContain("border-[#1D725E]");
      expect(html).toContain("text-white");
      expect(html).toContain("lucide-check");
    });

    it("renders disabled state with muted background and opacity", () => {
      const html = renderToStaticMarkup(
        React.createElement(CheckboxIndicator, { checked: false, disabled: true })
      );

      expect(html).toContain('data-disabled="true"');
      expect(html).toContain("opacity-50");
      expect(html).toContain("cursor-not-allowed");
    });

    it("supports different sizes (sm, md, lg)", () => {
      const htmlSm = renderToStaticMarkup(
        React.createElement(CheckboxIndicator, { checked: true, size: "sm" })
      );
      const htmlMd = renderToStaticMarkup(
        React.createElement(CheckboxIndicator, { checked: true, size: "md" })
      );
      const htmlLg = renderToStaticMarkup(
        React.createElement(CheckboxIndicator, { checked: true, size: "lg" })
      );

      expect(htmlSm).toContain("w-4 h-4");
      expect(htmlMd).toContain("w-5 h-5");
      expect(htmlLg).toContain("w-6 h-6");
    });
  });

  describe("2. Checkbox component (Accessible Form Control)", () => {
    it("renders standalone checkbox with accessible hidden input", () => {
      const html = renderToStaticMarkup(
        React.createElement(Checkbox, {
          id: "test-checkbox",
          name: "terms",
          checked: true,
          "aria-label": "Đồng ý điều khoản",
        })
      );

      expect(html).toContain('type="checkbox"');
      expect(html).toContain('id="test-checkbox"');
      expect(html).toContain('name="terms"');
      expect(html).toContain('aria-label="Đồng ý điều khoản"');
      expect(html).toContain("peer sr-only");
      expect(html).toContain("bg-[#1D725E]");
    });

    it("renders label, description, and trailing content", () => {
      const html = renderToStaticMarkup(
        React.createElement(Checkbox, {
          checked: false,
          label: "Thêm sữa đặc",
          description: "Ngọt béo đậm đà",
          trailing: React.createElement("span", null, "+5.000 đ"),
        })
      );

      expect(html).toContain("Thêm sữa đặc");
      expect(html).toContain("Ngọt béo đậm đà");
      expect(html).toContain("+5.000 đ");
    });
  });

  describe("3. CheckboxCard component", () => {
    it("renders active card with emerald border #35977D and soft bg #E8F4F0", () => {
      const html = renderToStaticMarkup(
        React.createElement(CheckboxCard, {
          checked: true,
          onToggle: () => {},
          label: "Thêm cà phê",
          trailing: React.createElement("span", { className: "text-[#1D725E]" }, "+6.000 đ"),
        })
      );

      expect(html).toContain('role="checkbox"');
      expect(html).toContain('aria-checked="true"');
      expect(html).toContain("border-[#35977D]");
      expect(html).toContain("bg-[#E8F4F0]/60");
      expect(html).toContain("Thêm cà phê");
      expect(html).toContain("+6.000 đ");
    });

    it("renders inactive card with neutral border and hover state", () => {
      const html = renderToStaticMarkup(
        React.createElement(CheckboxCard, {
          checked: false,
          onToggle: () => {},
          label: "Thêm sữa",
          trailing: React.createElement("span", null, "+3.000 đ"),
        })
      );

      expect(html).toContain('aria-checked="false"');
      expect(html).toContain("border-[#E9ECEA]");
      expect(html).toContain("bg-white");
      expect(html).toContain("Thêm sữa");
      expect(html).toContain("+3.000 đ");
    });
  });

  describe("4. Integration with ItemDetailSheet (Exact reference match)", () => {
    const itemWithOption: MenuItem = {
      id: "item-cafe-sua",
      categoryId: "cat-01",
      name: "Cà phê sữa",
      description: "Cà phê pha phin",
      priceVnd: 29000,
      priceMode: "single",
      variants: [],
      imageUrl: null,
      available: true,
      options: [
        { id: "opt-cafe", name: "Thêm cà phê", priceDeltaVnd: 6000, available: true },
        { id: "opt-sua", name: "Thêm sữa", priceDeltaVnd: 3000, available: true },
      ],
      updatedAt: "2026-10-30T10:00:00Z",
    };

    it("renders customer item detail options matching reference screenshot", () => {
      const html = renderToStaticMarkup(
        React.createElement(ItemDetailSheet, {
          item: itemWithOption,
          isOpen: true,
          onClose: () => {},
          canAddToCart: true,
        })
      );

      expect(html).toContain("Cà phê sữa");
      expect(html).toContain("29.000 đ");
      expect(html).toContain("Cà phê pha phin");
      expect(html).toContain("Tùy chọn thêm");
      expect(html).toContain("Thêm cà phê");
      expect(html).toContain("+6.000 đ");
      expect(html).toContain("Thêm sữa");
      expect(html).toContain("+3.000 đ");
      // Checkbox indicator rendered
      expect(html).toContain('data-state="unchecked"');
    });
  });
});
