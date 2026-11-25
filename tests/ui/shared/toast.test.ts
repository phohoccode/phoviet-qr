import React from "react";
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Toast, IOS_TOAST_DURATION_MS } from "@/components/ui/Toast";

describe("iOS Dynamic Island & Apple HIG Toast Component", () => {
  it("1. Renders top-center safe-area pill with rounded-full for single-line microcopy and no [X] button", () => {
    const html = renderToStaticMarkup(
      React.createElement(Toast, {
        toast: { type: "success", message: "Đã lưu món" },
      }),
    );

    expect(html).toContain('data-testid="ios-toast-container"');
    expect(html).toContain("top-[calc(env(safe-area-inset-top,0px)+16px)]");
    expect(html).toContain("left-1/2 -translate-x-1/2");
    expect(html).toContain("w-fit max-w-[90vw]");
    expect(html).toContain("rounded-full");
    expect(html).not.toContain("rounded-[22px]");

    // Glassmorphism surface + Apple font + spring entrance
    expect(html).toContain("bg-white/80 dark:bg-neutral-900/85 backdrop-blur-xl");
    expect(html).toContain("border border-black/5 dark:border-white/10");
    expect(html).toContain("font-ios");
    expect(html).toContain("text-[13px] sm:text-[14px] font-semibold");
    expect(html).toContain("animate-ios-toast-in");

    // iOS Success Green (#34C759), no [X] close button
    expect(html).toContain("text-[#34C759]");
    expect(html).not.toContain("Đóng thông báo");
    expect(html).not.toContain("lucide-x");
    expect(html).toContain("Đã lưu món");
    expect(IOS_TOAST_DURATION_MS).toBe(3000);
  });

  it("2. Uses rounded-[22px] when secondary description is provided", () => {
    const html = renderToStaticMarkup(
      React.createElement(Toast, {
        toast: {
          type: "info",
          message: "Đã thêm danh mục",
          description: "Phở bò đặc biệt",
        },
      }),
    );

    expect(html).toContain("rounded-[22px]");
    expect(html).not.toContain("rounded-full");
    expect(html).toContain("text-[#007AFF]");
    expect(html).toContain("Đã thêm danh mục");
    expect(html).toContain("Phở bò đặc biệt");
  });

  it("3. Maps error (#FF3B30) and warning (#FF9500) to official iOS semantic icon colors without solid colored backgrounds", () => {
    const htmlError = renderToStaticMarkup(
      React.createElement(Toast, {
        toast: { type: "error", message: "Mất kết nối mạng" },
      }),
    );
    expect(htmlError).toContain("text-[#FF3B30]");
    expect(htmlError).not.toContain("bg-rose-600");
    expect(htmlError).toContain("bg-white/80 dark:bg-neutral-900/85");

    const htmlWarning = renderToStaticMarkup(
      React.createElement(Toast, {
        toast: { type: "warning", message: "Hàng đợi vừa đổi" },
      }),
    );
    expect(htmlWarning).toContain("text-[#FF9500]");
    expect(htmlWarning).not.toContain("bg-amber-");
    expect(htmlWarning).toContain("bg-white/80 dark:bg-neutral-900/85");
  });
});
