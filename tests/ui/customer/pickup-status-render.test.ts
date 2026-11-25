import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { TakeawayPickupCard } from "../../../src/components/customer/order/TakeawayPickupCard";

it("renders ticket number and counter status across preparing, ready and completed without 6-digit pickup code", () => {
  const render = (extra: Partial<React.ComponentProps<typeof TakeawayPickupCard>>) =>
    renderToStaticMarkup(React.createElement(TakeawayPickupCard, { ticketNo: 6, orderStatus: "preparing", ...extra }));

  const preparing = render({ orderStatus: "preparing" });
  expect(preparing).toContain("Số phiếu #006");
  expect(preparing).not.toContain("Mã nhận món");
  expect(preparing).not.toContain("xuất trình mã");

  const ready = render({ orderStatus: "ready" });
  expect(ready).toContain("Số phiếu #006");
  expect(ready).toContain("Món của bạn đã sẵn sàng!");
  expect(ready).toContain("Vui lòng đến quầy nhận món (#006)");
  expect(ready).not.toContain("Mã nhận món");
  expect(ready).not.toContain("xuất trình mã");

  const completed = render({ orderStatus: "completed", completedAt: "2026-11-25T10:00:00Z" });
  expect(completed).toContain("Đã nhận món tại quầy");
  expect(completed).toContain("#006");
  expect(completed).not.toContain("Mã nhận món");
});
