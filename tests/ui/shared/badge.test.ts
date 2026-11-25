import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Badge, BADGE_SURFACE_CLASS } from "@/components/ui";
import { OwnerStatusBadge } from "@/components/owner/OwnerStatusBadge";
import { CustomerModeBadge } from "@/components/customer/CustomerModeBadge";

describe("Unified Badge (Neo-Brutalism / Hard-Shadow nhẹ)", () => {
  it("renders shared Badge with subtle hard-shadow and border tokens across all variants", () => {
    const variants = ["brand", "success", "info", "warning", "error", "neutral"] as const;
    for (const variant of variants) {
      const html = renderToStaticMarkup(
        React.createElement(Badge, { variant }, `Label-${variant}`)
      );
      expect(html).toContain(BADGE_SURFACE_CLASS);
      expect(html).toContain("shadow-[2px_2px_0px_rgba(30,41,59,0.55)]");
      expect(html).toContain(`Label-${variant}`);
    }
  });

  it("shares the exact same Badge style across OwnerStatusBadge and CustomerModeBadge", () => {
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
    expect(ownerHtml).toContain("shadow-[2px_2px_0px_rgba(30,41,59,0.55)]");
    expect(customerHtml).toContain("Bàn 01");
    expect(customerHtml).toContain("shadow-[2px_2px_0px_rgba(30,41,59,0.55)]");
  });
});
