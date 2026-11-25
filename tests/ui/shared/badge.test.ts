import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Badge, BADGE_SURFACE_CLASS, BADGE_VARIANT_STYLES } from "@/components/ui";
import { OwnerStatusBadge } from "@/components/owner/OwnerStatusBadge";
import { CustomerModeBadge } from "@/components/customer/CustomerModeBadge";

describe("Unified Badge (Color-Matched Border & Subtle Hard-Shadow)", () => {
  it("renders shared Badge with variant-matched border and hard-shadow tokens across all variants", () => {
    const expectedBorders = {
      brand: "border-[#35977D]/65",
      success: "border-[#12B76A]/65",
      info: "border-[#2E90FA]/65",
      warning: "border-[#F79009]/65",
      error: "border-[#F04438]/65",
      neutral: "border-slate-400/80",
    } as const;

    const variants = ["brand", "success", "info", "warning", "error", "neutral"] as const;
    for (const variant of variants) {
      const html = renderToStaticMarkup(
        React.createElement(Badge, { variant }, `Label-${variant}`)
      );
      expect(html).toContain(BADGE_SURFACE_CLASS);
      expect(html).toContain(expectedBorders[variant]);
      expect(html).toContain(BADGE_VARIANT_STYLES[variant]);
      expect(html).not.toContain("border-slate-800");
      expect(html).toContain(`Label-${variant}`);
    }
  });

  it("applies color-matched Badge tokens across OwnerStatusBadge and CustomerModeBadge", () => {
    const ownerHtml = renderToStaticMarkup(
      React.createElement(OwnerStatusBadge, { status: "ready" })
    );
    const customerHtml = renderToStaticMarkup(
      React.createElement(CustomerModeBadge, {
        mode: "dine_in",
        tableLabel: "Bàn 01",
        orderingAccess: "claimed_by_me",
      })
    );

    expect(ownerHtml).toContain("Sẵn sàng");
    expect(ownerHtml).toContain(BADGE_VARIANT_STYLES.success);
    expect(customerHtml).toContain("Bàn 01");
    expect(customerHtml).toContain(BADGE_VARIANT_STYLES.brand);
  });
});
