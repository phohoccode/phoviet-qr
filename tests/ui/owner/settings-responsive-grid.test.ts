import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { OwnerShell } from "@/components/owner/OwnerShell";
import { SettingsTabSkeleton } from "@/components/owner/OwnerTabSkeletons";
import { StoreAdmissionControlCard } from "@/components/owner/settings/StoreAdmissionControlCard";
import { VietQrPaymentSettingsCard } from "@/components/owner/settings/VietQrPaymentSettingsCard";
import { OwnerWebPushCard } from "@/components/owner/settings/OwnerWebPushCard";
import { StoreProfileSettingsCard } from "@/components/owner/settings/StoreProfileSettingsCard";

describe("Owner Settings Tab — Responsive Desktop Grid, Semantic Borders & Logo Upload", () => {
  it("uses layered flat canvas and 2-column grid on xl desktop while preserving stacked divide-y layout on smaller screens", () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerShell, {
        storeName: "Quán Demo P1-C02",
        orders: [],
        initialTab: "settings",
      }),
    );

    expect(html).toContain('data-testid="owner-settings-grid"');
    expect(html).toContain("xl:bg-slate-50/70");
    expect(html).toContain("divide-y divide-slate-200/80");
    expect(html).toContain("xl:divide-y-0");
    expect(html).toContain("xl:grid");
    expect(html).toContain("xl:grid-cols-2");
    expect(html).toContain("xl:max-w-none");
  });

  it("matches responsive 2-column desktop grid in SettingsTabSkeleton", () => {
    const html = renderToStaticMarkup(
      React.createElement(SettingsTabSkeleton, {}),
    );

    expect(html).toContain("divide-y divide-slate-200/80");
    expect(html).toContain("xl:grid");
    expect(html).toContain("xl:grid-cols-2");
  });

  it("applies semantic desktop borders when settings blocks require operator attention", () => {
    const pausedMasterHtml = renderToStaticMarkup(
      React.createElement(StoreAdmissionControlCard, {
        masterAccepting: false,
      }),
    );
    expect(pausedMasterHtml).toContain("xl:!border-rose-300");

    const pausedChannelHtml = renderToStaticMarkup(
      React.createElement(StoreAdmissionControlCard, {
        masterAccepting: true,
        dineInAccepting: false,
      }),
    );
    expect(pausedChannelHtml).toContain("xl:!border-amber-300");

    const unconfiguredPayosHtml = renderToStaticMarkup(
      React.createElement(VietQrPaymentSettingsCard, {
        initialStatus: {
          configured: false,
          source: "none",
          enabled: false,
          clientIdMasked: null,
          accountNumberMasked: null,
          returnOrigin: null,
          updatedAt: null,
          hasDbRecord: false,
        },
      }),
    );
    expect(unconfiguredPayosHtml).toContain("xl:!border-amber-300");

    const deniedPushHtml = renderToStaticMarkup(
      React.createElement(OwnerWebPushCard, {
        mockStatus: "denied",
      }),
    );
    expect(deniedPushHtml).toContain("xl:!border-rose-300");
  });

  it("renders store logo file uploader instead of manual URL text input", () => {
    const html = renderToStaticMarkup(
      React.createElement(StoreProfileSettingsCard, {
        storeName: "Quán Demo P1-C02",
      }),
    );

    expect(html).toContain('id="owner-store-logo-file"');
    expect(html).toContain('type="file"');
    expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(html).toContain("Tải ảnh lên");
    expect(html).not.toContain('id="owner-store-logo-url"');
  });
});
