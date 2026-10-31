import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Radio,
  RadioIndicator,
  RadioCard,
} from "@/components/ui/Radio";
import { TableOrderingModeCard } from "@/components/owner/settings/TableOrderingModeCard";

describe("Unified Radio UI System — Minimal Emerald POS", () => {
  describe("1. RadioIndicator component", () => {
    it("renders unchecked state with 1.5px border and white background", () => {
      const html = renderToStaticMarkup(
        React.createElement(RadioIndicator, { checked: false })
      );

      expect(html).toContain('data-state="unchecked"');
      expect(html).toContain("border-[#CBD5E1]");
      expect(html).toContain("bg-white");
      expect(html).toContain("rounded-full");
      expect(html).not.toContain("bg-white animate-scale-check");
    });

    it("renders checked state with brand emerald #1D725E background and center white dot", () => {
      const html = renderToStaticMarkup(
        React.createElement(RadioIndicator, { checked: true })
      );

      expect(html).toContain('data-state="checked"');
      expect(html).toContain("bg-[#1D725E]");
      expect(html).toContain("border-[#1D725E]");
      expect(html).toContain("rounded-full");
      expect(html).toContain("animate-scale-check");
    });

    it("renders disabled state with muted background and opacity", () => {
      const html = renderToStaticMarkup(
        React.createElement(RadioIndicator, { checked: false, disabled: true })
      );

      expect(html).toContain('data-disabled="true"');
      expect(html).toContain("opacity-50");
      expect(html).toContain("cursor-not-allowed");
    });

    it("supports different sizes (sm, md, lg)", () => {
      const htmlSm = renderToStaticMarkup(
        React.createElement(RadioIndicator, { checked: true, size: "sm" })
      );
      const htmlMd = renderToStaticMarkup(
        React.createElement(RadioIndicator, { checked: true, size: "md" })
      );
      const htmlLg = renderToStaticMarkup(
        React.createElement(RadioIndicator, { checked: true, size: "lg" })
      );

      expect(htmlSm).toContain("w-4 h-4");
      expect(htmlSm).toContain("w-1.5 h-1.5");

      expect(htmlMd).toContain("w-5 h-5");
      expect(htmlMd).toContain("w-2 h-2");

      expect(htmlLg).toContain("w-6 h-6");
      expect(htmlLg).toContain("w-2.5 h-2.5");
    });
  });

  describe("2. Radio component (Accessible Form Control)", () => {
    it("renders standalone radio with accessible hidden input", () => {
      const html = renderToStaticMarkup(
        React.createElement(Radio, {
          id: "test-radio",
          name: "mode",
          checked: true,
          "aria-label": "Chọn chế độ",
        })
      );

      expect(html).toContain('type="radio"');
      expect(html).toContain('id="test-radio"');
      expect(html).toContain('name="mode"');
      expect(html).toContain('aria-label="Chọn chế độ"');
      expect(html).toContain("peer sr-only");
      expect(html).toContain("bg-[#1D725E]");
    });

    it("renders label, description, and trailing content", () => {
      const html = renderToStaticMarkup(
        React.createElement(Radio, {
          checked: false,
          label: "1. Yêu cầu mã PIN 6 số",
          description: "Khuyên dùng ngày thường",
          trailing: React.createElement("span", null, "An toàn cao"),
        })
      );

      expect(html).toContain("1. Yêu cầu mã PIN 6 số");
      expect(html).toContain("Khuyên dùng ngày thường");
      expect(html).toContain("An toàn cao");
    });
  });

  describe("3. RadioCard component", () => {
    it("renders active card with emerald border #1D725E and soft bg #E8F4F0", () => {
      const html = renderToStaticMarkup(
        React.createElement(RadioCard, {
          checked: true,
          onSelect: () => {},
          label: "Khách yêu cầu hủy",
          trailing: React.createElement("span", null, "Ưu tiên"),
        })
      );

      expect(html).toContain('role="radio"');
      expect(html).toContain('aria-checked="true"');
      expect(html).toContain("border-[#1D725E]");
      expect(html).toContain("bg-[#E8F4F0]/60");
      expect(html).toContain("Khách yêu cầu hủy");
    });

    it("renders inactive card with neutral border and hover state", () => {
      const html = renderToStaticMarkup(
        React.createElement(RadioCard, {
          checked: false,
          onSelect: () => {},
          label: "Nhân viên / Khách đặt nhầm",
        })
      );

      expect(html).toContain('aria-checked="false"');
      expect(html).toContain("border-[#E9ECEA]");
      expect(html).toContain("bg-white");
      expect(html).toContain("Nhân viên / Khách đặt nhầm");
    });
  });

  describe("4. Integration with TableOrderingModeCard (.qr-radio)", () => {
    it("renders table ordering mode options using unified .qr-radio inputs", () => {
      const html = renderToStaticMarkup(
        React.createElement(TableOrderingModeCard, {
          initialMode: "PIN_REQUIRED",
        })
      );

      expect(html).toContain('class="qr-radio"');
      expect(html).toContain('id="mode-pin-required"');
      expect(html).toContain('id="mode-qr-quick"');
      expect(html).not.toContain("text-[#1D725E] focus:ring-[#1D725E]");
    });
  });
});

