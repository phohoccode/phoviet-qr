import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminConsoleShell } from "@/components/admin/AdminConsoleShell";
import { AdminLoginSection } from "@/components/admin/AdminLoginSection";
import type { AdminOverviewPayload } from "@/types/contracts/admin";

const emptyOverview: AdminOverviewPayload = {
  stores: [],
  auditLogs: [],
  storeTypes: [],
};

describe("Super Admin PWA branding UI", () => {
  it("renders the new Super Admin logo in AdminConsoleShell header", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminConsoleShell, {
        initialData: emptyOverview,
        adminLabel: "admin@example.com",
        logoutAction: async () => {},
      }),
    );

    expect(html).toContain('alt="Logo Super Admin"');
    expect(html).toContain("super-admin-192.png");
    expect(html).toContain("sm:flex-row");
    expect(html).toContain("sm:h-16");
    expect(html).toContain("whitespace-nowrap");
    expect(html).not.toContain("shadow-sm");
  });

  it("renders the new Super Admin logo in AdminLoginSection", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminLoginSection, {
        nextPath: "/admin",
      }),
    );

    expect(html).toContain('alt="Logo Super Admin"');
    expect(html).toContain("super-admin-192.png");
  });
});
