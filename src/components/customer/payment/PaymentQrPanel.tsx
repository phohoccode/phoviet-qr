"use client";

import React from "react";
import { VietQrCheckoutPanel } from "@/components/shared/payment/VietQrCheckoutPanel";
import type { PaymentQrPanelProps } from "./types";

/**
 * Wrapper giữ nguyên component identity `PaymentQrPanel` cho luồng takeaway
 * và ủy quyền toàn bộ giao diện Flat UI cho component dùng chung `VietQrCheckoutPanel`.
 */
export const PaymentQrPanel: React.FC<PaymentQrPanelProps> = (props) => (
  <VietQrCheckoutPanel {...props} />
);
