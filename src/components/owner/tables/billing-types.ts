import type {
  OwnerTablePinView,
  TableSummary,
  QRCodeView,
} from '@contracts';
import type { TableBillView, TablePaymentMethod } from '../../customer/bill/types';
import type { ToastVariant } from '@/components/ui/Toast';
import type { StoreBankTransferSettingsView } from '@/lib/validations/bank-transfer-settings';
import type { PrintableReceiptData } from './receipt-view-model';

export interface OwnerTableBillSettlementProps {
  table: TableSummary;
  bill?: TableBillView | null;
  qrCode?: QRCodeView | null;
  isOpen: boolean;
  initialTab?: 'billing' | 'pin';
  onClose: () => void;
  isLoadingBill?: boolean;
  billErrorMessage?: string | null;
  onRefreshBill?: () => Promise<void> | void;
  // Phase 5 Checkout & Settlement actions
  onBeginCheckout?: (
    sessionId: string,
    expectedVersion: string | number,
    expectedBillVersion?: string,
    requestId?: string
  ) => Promise<TableBillView | void>;
  onCancelCheckout?: (
    sessionId: string,
    expectedVersion: string | number,
    requestId?: string
  ) => Promise<TableBillView | void>;
  onConfirmSettlement?: (
    sessionId: string,
    expectedVersion: string | number,
    paymentMethod: TablePaymentMethod,
    expectedBillVersion?: string,
    requestId?: string
  ) => Promise<TableBillView | void>;
  onCloseSession?: (
    sessionId: string,
    expectedVersion: string | number,
    requestId?: string
  ) => Promise<TableBillView | void>;
  onNavigateToOrders?: () => void;
  bankTransferSettings?: StoreBankTransferSettingsView | null;
  onNavigateToSettings?: () => void;
  onPrintReceipt?: (receipt: PrintableReceiptData) => void;
  onOpenAddOrder?: () => void;
  // Phase 2 PIN Lifecycle preserved props
  onRevealPin?: (tableId: string) => Promise<{ pin: string; isLegacy?: boolean }>;
  onRotatePin?: (tableId: string) => Promise<{ pin: string }>;
  onMigrateLegacyPin?: (tableId: string) => Promise<{ pin: string }>;
  onSessionUpdated?: (tableId: string, pinView: OwnerTablePinView) => void;
  onTableSessionClosed?: (tableId: string) => void;
  // Lifecycle Fix01: Hỗ trợ kết thúc phiên trống / hết hạn mà không cần thanh toán giả
  onEndEmptySession?: (
    tableId: string,
    sessionId: string,
    expectedVersion: number,
  ) => Promise<void>;
  onNotify?: (
    type: ToastVariant,
    message: string,
    description?: string,
  ) => void;
}
