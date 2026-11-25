/**
 * P0-C01 v0.1 + P0-C02 v1-draft — contracts only; no implementation.
 * camelCase on the wire; see DOMAIN_MODEL.md for physical DB mapping.
 * Server MUST validate all numbers, IDs, ISO strings and state combinations.
 * IDs and tickets identify resources; neither grants access.
 * General DTOs contain no credentials. Explicitly private credential delivery
 * types and transient verification inputs are isolated below; never use in lists.
 */
export type Id = string;
export type IsoTimestamp = string; // ISO 8601 UTC, e.g. 2026-10-23T03:00:00Z
export type ServiceDate = string; // YYYY-MM-DD in the store's business timezone
export type MoneyVnd = number; // Number.isSafeInteger(value) && value >= 0; DB integer/bigint, never float
export type OrderType = 'dine_in' | 'takeaway';
export type QRType = 'table' | 'takeaway';
export type OrderStatus =
  | 'pending_payment' | 'accepted' | 'preparing' | 'ready'
  | 'completed' | 'cancelled' | 'payment_exception';
export type PaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'expired' | 'exception';
export type PaymentIntentStatus = 'pending' | 'succeeded' | 'failed' | 'expired' | 'exception';
export type TableSessionStatus = 'open' | 'checkout_pending' | 'closed';
export type FulfillmentStatus =
  | 'awaiting_preparation' | 'preparing' | 'ready' | 'served' | 'collected' | 'cancelled';
export type SettlementStatus = 'pending' | 'succeeded' | 'failed';
export type PaymentMethod = 'cash' | 'bank_transfer';
export type MenuPriceMode = 'single' | 'variants';
export type KitchenStation = 'food' | 'drink';

/** Canonical Vietnamese labels; code is authoritative, labels are presentation. */
export const ORDER_STATUS_LABELS = {
  pending_payment: 'Chờ thanh toán', accepted: 'Chờ làm', preparing: 'Đang làm',
  ready: 'Sẵn sàng', completed: 'Đã giao', cancelled: 'Đã hủy',
  payment_exception: 'Cần đối soát thanh toán',
} as const satisfies Record<OrderStatus, string>;
export const PAYMENT_STATUS_LABELS = {
  unpaid: 'Chưa thanh toán', pending: 'Đang xác nhận thanh toán', paid: 'Đã thanh toán',
  failed: 'Thanh toán thất bại', expired: 'Thanh toán hết hạn', exception: 'Cần đối soát',
} as const satisfies Record<PaymentStatus, string>;

export interface StoreView {
  id: Id;
  name: string;
  timezone: string; // IANA, default Asia/Ho_Chi_Minh
  acceptingOrders: boolean;
}
export interface TableRef { id: Id; label: string }
export interface MenuCategory { id: Id; name: string; sortOrder: number }
/** Simple additive, optional selections; no option groups or inventory in v0.1. */
export interface MenuOption {
  id: Id;
  name: string;
  priceDeltaVnd: MoneyVnd; // nonnegative in v0.1
  available: boolean; // physical menu_item_options.active
}
export interface MenuVariant {
  id: Id;
  name: string;
  priceVnd: MoneyVnd;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}
export interface MenuItemPricing {
  priceMode: MenuPriceMode;
  priceVnd: MoneyVnd;
  variants: MenuVariant[];
}
export interface MenuItem {
  id: Id;
  categoryId: Id;
  name: string;
  description: string | null;
  priceVnd: MoneyVnd;
  /** Optional in the TypeScript surface so legacy preview fixtures remain valid; live API always sends it. */
  priceMode?: MenuPriceMode;
  variants?: MenuVariant[];
  imageUrl: string | null;
  available: boolean;
  options: MenuOption[];
  updatedAt: IsoTimestamp;
}
export interface MenuView { categories: MenuCategory[]; items: MenuItem[] }
/** Local cart/request intent only. Display totals must not be trusted by the server. */
export interface CartLine {
  menuItemId: Id;
  variantId?: Id | null;
  quantity: number; // positive safe integer, bounded server-side
  optionIds: Id[]; // unique, each belongs to this item
  note: string | null;
}
export interface CreateOrderInput {
  qrCode: string; // public QR locator, not session proof
  clientRequestId: Id; // UUID; retry same payload with same ID
  items: CartLine[];
  note: string | null;
}
export interface OrderOptionSnapshot {
  menuOptionId: Id;
  name: string;
  priceDeltaVnd: MoneyVnd;
}
export interface OrderLine {
  id: Id;
  menuItemId: Id;
  name: string; // snapshot, never joined from today's menu for old orders
  baseUnitPriceVnd: MoneyVnd;
  variantId?: Id | null;
  variantName?: string | null;
  options: OrderOptionSnapshot[];
  unitPriceVnd: MoneyVnd; // baseUnitPriceVnd + sum(options.priceDeltaVnd)
  quantity: number;
  lineTotalVnd: MoneyVnd; // unitPriceVnd * quantity
  note: string | null;
  station?: KitchenStation;
  categoryName?: string | null;
  served?: boolean;
  servedAt?: IsoTimestamp | null;
}

export type OrderTicket =
  | { ticketNo: number; serviceDate: ServiceDate; acceptedAt: IsoTimestamp }
  | { ticketNo: null; serviceDate: null; acceptedAt: null };
type IssuedTicket = Extract<OrderTicket, { ticketNo: number }>;
type NoTicket = Extract<OrderTicket, { ticketNo: null }>;
type OrderBase = {
  id: Id;
  storeId: Id;
  totalVnd: MoneyVnd;
  itemCount: number; // sum(quantity), not number of lines
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  version: number; // positive, monotonic per aggregate for re-fetch/re-sync
  lines?: OrderLine[];
  note?: string | null;
  cancellation?: OwnerOrderCancellationView;
};
type State<S extends OrderStatus, F extends FulfillmentStatus> = {
  status: S;
  statusLabel: (typeof ORDER_STATUS_LABELS)[S];
  fulfillmentStatus: F;
};
type DineInContext = { type: 'dine_in'; tableSessionId: Id; table: TableRef; paymentStatus: 'unpaid' | 'paid' };
/** A paid review hold retains its historical ticket; it is ineligible for preparation/pickup. */
type TakeawayContext = { type: 'takeaway'; tableSessionId: null; table: null; paymentReviewRequired?: boolean; orderSource?: 'owner_assisted'; paymentMethod?: 'cash' | 'payos'; cashPaymentRequested?: boolean; canRequestCash?: boolean; canConfirmCash?: boolean };
type ActiveState =
  | State<'accepted', 'awaiting_preparation'>
  | State<'preparing', 'preparing'>
  | State<'ready', 'ready'>;
export type DineInOrderSummary = OrderBase & DineInContext & (
  | (IssuedTicket & ActiveState)
  | (IssuedTicket & State<'completed', 'served'>)
  | (IssuedTicket & State<'cancelled', 'cancelled'>)
);
export type TakeawayOrderSummary = OrderBase & TakeawayContext & (
  | (NoTicket & State<'pending_payment', 'awaiting_preparation'> & { paymentStatus: 'pending' | 'failed' | 'expired' })
  | (NoTicket & State<'payment_exception', 'awaiting_preparation'> & { paymentStatus: 'exception' })
  | (IssuedTicket & ActiveState & { paymentStatus: 'paid' })
  | (IssuedTicket & State<'completed', 'collected'> & { paymentStatus: 'paid' })
  | (NoTicket & State<'cancelled', 'cancelled'> & { paymentStatus: 'pending' | 'failed' | 'expired' | 'exception' })
  | (IssuedTicket & State<'cancelled', 'cancelled'> & { paymentStatus: 'paid' })
);
export type OrderSummary = DineInOrderSummary | TakeawayOrderSummary;

/** In OrderDetail amountVnd is this order's share; session bill total is TableSessionView.totalVnd. */
type PaymentBase = { amountVnd: MoneyVnd; currency: 'VND'; updatedAt: IsoTimestamp };
type PaymentLabel<S extends PaymentStatus> = { status: S; statusLabel: (typeof PAYMENT_STATUS_LABELS)[S] };
export type DineInPaymentViewState = PaymentBase & {
  kind: 'table_session'; tableSessionId: Id; intentId: null; intentStatus: null;
  reconciliationRequired: false;
} & (PaymentLabel<'unpaid'> | PaymentLabel<'paid'>);
type IntentViewBase = PaymentBase & { kind: 'takeaway'; intentId: Id; expiresAt: IsoTimestamp; paymentMethod?: 'cash' | 'payos'; cashPaymentRequested?: boolean; canRequestCash?: boolean };
/** Authenticated order scope only. checkoutUrl/qrPayload are payment instructions, never proof. */
export type TakeawayPaymentViewState = IntentViewBase & (
  | (PaymentLabel<'pending'> & {
      intentStatus: 'pending'; reconciliationRequired: false;
      checkoutUrl: string | null; qrPayload: string | null; // both null while adapter is being retried
    })
  | (PaymentLabel<'paid'> & { intentStatus: 'succeeded'; reconciliationRequired: boolean })
  | (PaymentLabel<'failed'> & { intentStatus: 'failed'; reconciliationRequired: false })
  | (PaymentLabel<'expired'> & { intentStatus: 'expired'; reconciliationRequired: false })
  | (PaymentLabel<'exception'> & { intentStatus: 'exception'; reconciliationRequired: true })
);
export type PaymentViewState = DineInPaymentViewState | TakeawayPaymentViewState;
export type OwnerCashPaymentView = PaymentBase & PaymentLabel<'paid'> & {
  kind: 'owner_cash'; method: 'cash'; attestation: 'owner_attested_cash'; receiptId: Id;
  intentId: null; intentStatus: null; reconciliationRequired: false;
};
/** Owner-only addition. Guest serializers never include cancellation audit data. */
export type OrderCancellationReason = 'CUSTOMER_REQUEST'|'ORDER_MISTAKE'|'OUT_OF_STOCK'|'UNABLE_TO_SERVE'|'OTHER';
export type OrderCancellationBlockedReason = 'TAKEAWAY_NOT_SUPPORTED'|'ORDER_ALREADY_CANCELLED'|'ORDER_NOT_CANCELLABLE'|'SESSION_NOT_ACTIVE'|'SESSION_CHECKOUT_PENDING'|'PAYMENT_REVIEW_REQUIRED';
export interface OrderCancellationRecord {
  eventId: Id; requestId: Id; reasonCode: OrderCancellationReason; note: string|null;
  cancelledBy: Id; cancelledAt: IsoTimestamp; previousStatus: 'accepted'|'preparing'|'ready';
}
export interface OwnerOrderCancellationView {
  canCancel: boolean; blockedReason: OrderCancellationBlockedReason|null;
  warning: 'PREPARATION_STARTED'|'READY_TO_SERVE'|null; record: OrderCancellationRecord|null;
}
export interface CancelOwnerOrderInput extends OrderTransitionInput {
  reasonCode: OrderCancellationReason; note?: string|null; acknowledgePreparation: boolean;
}
export interface CancelOwnerOrderResult {
  order: OrderDetail & { cancellation: OwnerOrderCancellationView };
  cancellation: OrderCancellationRecord;
  revalidate: { tableSessionId: Id; billVersion: string };
}
type DetailFields = { lines: OrderLine[]; note: string | null; cancellation?: OwnerOrderCancellationView };
/** payment must agree with paymentStatus; server validates equality at serialization. */
export type OrderDetail =
  | (DineInOrderSummary & DetailFields & { payment: DineInPaymentViewState })
  | (TakeawayOrderSummary & DetailFields & { payment: TakeawayPaymentViewState | OwnerCashPaymentView });

export interface TableSessionView {
  id: Id;
  status: TableSessionStatus;
  openedAt: IsoTimestamp;
  closedAt: IsoTimestamp | null;
  orderCount: number; // all session orders, including cancelled
  totalVnd: MoneyVnd; // payable total, excluding cancelled orders
  paymentStatus: 'unpaid' | 'paid';
  version: number;
  /** Owner presentation metadata only; contains no credential. */
  pinState?: 'legacy' | 'active' | 'expired';
}
/** Owner-only; guest session UI uses TableSessionDetail after scope checks. */
export interface TableSummary {
  id: Id;
  label: string;
  active: boolean;
  ownership?: { claimed: boolean; claimedAt: IsoTimestamp | null; claimVersion: number; recoveryRequired: boolean };
  session: TableSessionView | null;
  /** Owner-only authoritative lifecycle projection. Never used to authorize a close locally. */
  sessionLifecycle?: TableSessionLifecycleView | null;
}
export interface TableSessionLifecycleView {
  sessionStatus: TableSessionStatus;
  expiresAt: IsoTimestamp;
  isExpired: boolean;
  orderCount: number;
  outstandingOrderCount: number;
  paymentStatus: 'unpaid' | 'paid';
  hasPaymentIntent: boolean;
  hasSuccessfulSettlement: boolean;
  canCloseEmpty: boolean;
  canClosePaid: boolean;
  canOpenNew: false;
  blockedReason: 'expired' | 'has_orders' | 'payment_pending' | 'payment_review' | 'paid_checkout_pending' | 'state_changed' | null;
  version: number;
}
export interface TableSessionDetail {
  table: TableRef;
  session: TableSessionView;
  orders: DineInOrderSummary[]; // all belong to session.id
}
/** Public QR resolve cannot reveal session IDs or bypass session verification. */
export type QRResolution =
  | { type: 'table'; mode: 'dine_in'; store: StoreView; table: TableRef;
      requiresSessionCode: true; session: null; effectiveTableEntryMode?: TableEntryMode; entryAuthorized?: boolean; canAttemptFirstOrder?: boolean; canPlaceOrder?: boolean; canReadOwnOrders?: boolean; isSessionHolder?: boolean; locationRequired?: boolean; orderingAccess?: TableOrderingAccess }
  | { type: 'table'; mode: 'dine_in'; store: StoreView; table: TableRef;
      requiresSessionCode: false; session?: { id: Id; status: 'open' | 'checkout_pending' } | null; effectiveTableEntryMode?: TableEntryMode; entryAuthorized?: boolean; canAttemptFirstOrder?: boolean; canPlaceOrder?: boolean; canReadOwnOrders?: boolean; isSessionHolder?: boolean; locationRequired?: boolean; orderingAccess?: TableOrderingAccess }
  | { type: 'takeaway'; mode: 'takeaway'; store: StoreView; table: null;
      requiresSessionCode: false; session: null };
export type TableOrderingAccess = 'eligible_unclaimed' | 'claimed_by_me' | 'table_in_use' | 'checkout_pending'
  | 'session_closed' | 'grant_expired' | 'verification_required' | 'admission_disabled';
export type TableEntryMode = 'PIN_REQUIRED' | 'QR_QUICK' | 'QR_QUICK_WITH_LOCATION';
/** Authenticated owner/store only. No pending_payment/payment_exception orders. */
export interface OwnerQueueView {
  storeId: Id;
  orders: (OrderSummary & { status: 'accepted' | 'preparing' | 'ready' })[];
  nextCursor: string | null;
  updatedAt: IsoTimestamp;
}

export type ApiErrorCode =
  | 'INVALID_QR' | 'SESSION_REQUIRED' | 'SESSION_EXPIRED' | 'SESSION_CHECKOUT_PENDING' | 'SESSION_CHECKOUT_IN_PROGRESS' | 'SESSION_CLOSED' | 'GUEST_GRANT_EXPIRED' | 'INVALID_SESSION_CODE'
  | 'OUT_OF_STOCK' | 'PRICE_CHANGED' | 'ORDER_NOT_FOUND'
  | 'TABLE_IN_USE' | 'CATEGORY_NOT_EMPTY' | 'ITEM_UNAVAILABLE'
  | 'FILE_TOO_LARGE' | 'UNSUPPORTED_MEDIA_TYPE' | 'UPLOAD_FAILED'
  | 'PAYMENT_PENDING' | 'PAYMENT_MISMATCH' | 'PAYMENT_EXPIRED'
  | 'PAYMENT_PROVIDER_UNAVAILABLE' | 'PAYMENT_REVIEW_REQUIRED'
  | 'INVALID_PICKUP_CODE' | 'PICKUP_CREDENTIAL_UNAVAILABLE' | 'PICKUP_NOT_ALLOWED' | 'ORDER_ALREADY_COMPLETED'
  | 'VARIANT_REQUIRED' | 'VARIANT_NOT_FOUND' | 'VARIANT_UNAVAILABLE' | 'INVALID_VARIANT_PRICE' | 'MENU_PRICE_CHANGED'
  | 'INVALID_STATE_TRANSITION' | 'ORDER_ALREADY_CANCELLED' | 'ORDER_VERSION_CONFLICT' | 'SESSION_STATE_CHANGED' | 'SESSION_ALREADY_CLOSED' | 'SESSION_HAS_ORDERS' | 'DUPLICATE_REQUEST_CONFLICT'
  | 'BILL_CHANGED' | 'SESSION_ORDERS_OUTSTANDING'
  | 'RECEIPT_NOT_READY' | 'RECEIPT_ACCESS_DENIED' | 'RECEIPT_EXPIRED'
  | 'RATE_LIMITED' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'VALIDATION_ERROR'
  | 'STORE_NOT_ACCEPTING_ORDERS' | 'LOCATION_REQUIRED' | 'LOCATION_OUTSIDE_ALLOWED_AREA' | 'LOCATION_ACCURACY_INSUFFICIENT' | 'RESOURCE_NOT_FOUND' | 'INTERNAL_ERROR';
export interface ApiErrorDetails {
  currentTotalVnd?: MoneyVnd;
  menuRevision?: string;
  menuItemIds?: Id[];
  currentPrices?: { menuItemId: Id; priceVnd: MoneyVnd }[];
  retryAfterSeconds?: number;
  field?: string;
  count?: number;
  currentStatus?: TableSessionStatus;
  currentVersion?: number;
  tableSessionId?: Id;
}
export interface ApiError {
  code: ApiErrorCode;
  message: string;
  details?: ApiErrorDetails; // allowlist only; no arbitrary SQL/provider payloads
}
export interface ApiSuccess<T> { data: T; error: null }
export interface ApiFailure { data: null; error: ApiError }
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface DailyRevenueCategory {
  categoryId: Id | null;
  categoryName: string;
  quantity: number;
  grossItemSales: MoneyVnd;
  attributedNet: MoneyVnd;
}
export interface DailyRevenueReport {
  businessDate: ServiceDate;
  timezone: string;
  currency: 'VND';
  generatedAt: IsoTimestamp;
  sourceOfTruth: string;
  totals: {
    grossItemSales: MoneyVnd;
    netCollected: MoneyVnd;
    attributedCategoryNet: MoneyVnd;
    unallocatedAdjustments: number;
    paidOrderCount: number;
    paidSessionCount: number;
    quantitySold: number;
  };
  categories: DailyRevenueCategory[];
  channels: { channel: string; netCollected: MoneyVnd; paidOrderCount: number; grossItemSales: MoneyVnd; quantitySold: number }[];
  paymentMethods: { method: string; netCollected: MoneyVnd; paidOrderCount: number }[];
  reconciliation: { difference: number; warnings: string[]; refundSupport: false; unallocatedAdjustments: number };
}

// P0-C02 additions; BEFORE/AFTER and draft assumptions: P0_C02_REVIEW.md.
export type ContractVersion = 'v1-draft';
export interface MenuV1View extends MenuView {
  menuRevision: string; // store-scoped revision, changed atomically on menu edits
  serverTime: IsoTimestamp;
  orderingAvailability?: OrderingAvailability; // P6: effective state for this QR's order type
}
/** v1 requires a revision; the original v0.1 example/input remains available. */
export interface CreateOrderV1Input extends CreateOrderInput { menuRevision: string }
/** P2-HF01: sessionCode is the compatibility field, exactly six ASCII digits. Never log/persist. */
export interface TableSessionVerifyInput { qrCode: string; sessionCode: string }
export interface RequestCommand { requestId: Id }
export interface OrderTransitionInput extends RequestCommand { expectedVersion: number }
export interface ServeOrderItemsInput extends OrderTransitionInput {
  itemIds?: Id[];
  station?: KitchenStation;
}
export type CompleteOrderInput = OrderTransitionInput & (
  | { type: 'dine_in' }
  | { type: 'owner_cash' }
  | { type: 'takeaway'; pickupCode: string } // exactly six ASCII digits; transient, redact logs/results
);
export interface OwnerOrdersQuery {
  view?: 'queue' | 'exceptions' | 'history';
  type?: OrderType;
  status?: OrderStatus;
  orderId?: Id; // selects detail, independent of current page/filter
  cursor?: string;
  limit?: number;
}
export interface OwnerOrdersView {
  storeId: Id;
  orders: OrderSummary[];
  detail: OrderDetail | null;
  counts: { accepted: number; preparing: number; ready: number; paymentException: number };
  /** Exact number of distinct matching orders for this view/type/status filter. */
  total: number;
  /** Statement snapshot time for total and page. */
  countAsOf: IsoTimestamp;
  nextCursor: string | null;
  endCursor: string | null;
  rowRevisions: Record<string, string>;
  updatedAt: IsoTimestamp;
}
export interface OwnerOrdersSyncInput {
  view?: 'queue'|'history'|'exceptions';
  type?: OrderType;
  status?: OrderStatus;
  endCursor: string;
  known: [Id, string][];
  continuation?: string;
  orderId?: Id;
}
export interface OwnerOrdersSyncView extends Omit<OwnerOrdersView, 'endCursor'> {
  endCursor: string;
  removedIds: Id[];
  snapshotRevision: string;
  continuation: string|null;
  needsRevalidation: boolean;
}
export interface OwnerTablesView { tables: TableSummary[]; detail: TableSessionDetail | null }
export interface OpenTableSessionInput extends RequestCommand { }
export interface CloseEmptySessionInput extends RequestCommand {
  expectedVersion: number;
  reason: 'empty' | 'expired';
  confirm: true;
}
export interface SessionLifecycleResult {
  action: 'close_empty';
  alreadyClosed?: boolean;
  table: TableRef;
  session: TableSessionView & { status: 'closed'; closedAt: IsoTimestamp };
  closedAt: IsoTimestamp;
}
/** PRIVATE owner command result, no-store, no analytics/audit plaintext. Not TableSummary. */
export interface OwnerSessionOpenedView {
  table: TableRef;
  session: TableSessionView & { status: 'open'; closedAt: null };
  sessionCredential: { sessionCode: string; expiresAt: IsoTimestamp; pinFormat?: 'numeric_6'; generation?: number; issuedAt?: IsoTimestamp };
}
/** P2-HF01 private owner-only response, never part of table lists or SSR. */
export interface OwnerTablePinView {
  sessionId: Id;
  sessionVersion: number;
  pin: string;
  pinFormat: 'numeric_6';
  generation: number;
  issuedAt: IsoTimestamp;
  expiresAt: IsoTimestamp;
}
export interface RotateTablePinInput extends RequestCommand { expectedVersion: number; confirm: true }
/** PRIVATE buyer-only projection, explicitly requested; never an owner/list DTO. */
export interface PrivateOrderTrackingView {
  order: OrderDetail;
  pickup: { code: string; expiresAt: IsoTimestamp } | null; // six ASCII digits, only buyer scope
}
export type SettleSessionInput = RequestCommand & (
  | { action: 'begin_checkout'; expectedVersion: number; expectedBillVersion: string }
  | { action: 'cancel_checkout'; expectedVersion: number }
  | { action: 'confirm_received'; expectedVersion: number; expectedBillVersion: string; paymentMethod: PaymentMethod; receivedConfirmed: true; completeOutstanding?: boolean }
  | { action: 'close'; expectedVersion: number; confirm: true }
);
/** Server computed financial revision. Fulfillment-only changes do not change billVersion. */
export interface TableBillView {
  /** Present only on an immutable final receipt; ordering remains disabled. */
  kind?: 'paid_receipt';
  receiptId?: Id;
  receiptVersion?: number;
  currency?: 'VND';
  table: TableRef;
  session: TableSessionView;
  orders: Extract<OrderDetail, { type: 'dine_in' }>[];
  totalVnd: MoneyVnd;
  billVersion: string;
  outstandingOrders: number;
  canAcceptMoreOrders: boolean;
  canSettle: boolean;
  settledAt: IsoTimestamp | null;
  paymentMethod: PaymentMethod | null;
}
/** Customer-safe read model for all calls in the currently authorized table session. */
export interface CustomerSessionOrderHistoryLine {
  id: Id;
  name: string;
  variantName: string | null;
  optionNames: string[];
  quantity: number;
  note: string | null;
}
export interface CustomerSessionOrderHistoryOrder {
  id: Id;
  ticketNo: number | null;
  serviceDate: ServiceDate | null;
  acceptedAt: IsoTimestamp | null;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  status: OrderStatus;
  statusLabel: string;
  fulfillmentStatus: FulfillmentStatus;
  itemCount: number;
  note: string | null;
  lines: CustomerSessionOrderHistoryLine[];
}
export interface CustomerSessionOrderHistory {
  sessionId: Id;
  sessionStatus: TableSessionStatus;
  orders: CustomerSessionOrderHistoryOrder[];
  nextCursor: string | null;
}
/** Same bill serialization, with finality metadata. No new bearer credential. */
export interface GuestPaidReceipt extends TableBillView {
  kind: 'paid_receipt';
  receiptId: Id;
  receiptVersion: number;
  currency: 'VND';
  settledAt: IsoTimestamp;
  paymentMethod: PaymentMethod;
  canAcceptMoreOrders: false;
  canSettle: false;
}
export interface SettlementView {
  id: Id;
  tableSessionId: Id;
  totalVnd: MoneyVnd;
  paymentMethod: PaymentMethod;
  status: 'succeeded';
  settledAt: IsoTimestamp;
}
export interface SettleSessionView { detail: TableSessionDetail; settlement: SettlementView | null }
export interface SessionSettlementResult extends SettleSessionView { bill: TableBillView }
export interface OwnerMenuItem extends MenuItem { active: boolean; imagePath?: string | null; archivedAt?: IsoTimestamp | null }
export interface OwnerMenuView {
  categories: (MenuCategory & { active: boolean })[];
  items: OwnerMenuItem[];
  menuRevision: string;
  serverTime: IsoTimestamp;
}
export interface MenuOptionWrite {
  id?: Id; // absent => new option; existing ID must belong to this item
  name: string;
  priceDeltaVnd: MoneyVnd;
  available: boolean;
}
export interface MenuItemFields {
  categoryId: Id;
  name: string;
  description: string | null;
  priceVnd: MoneyVnd;
  priceMode: MenuPriceMode;
  variants: MenuVariantWrite[];
  imageUrl: string | null;
  available: boolean;
  active: boolean;
  options: MenuOptionWrite[];
}
export interface MenuVariantWrite {
  id?: Id;
  name: string;
  priceVnd: MoneyVnd;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}
export interface CreateMenuItemInput extends RequestCommand, MenuItemFields { }
export type PatchMenuItemInput = RequestCommand & Partial<MenuItemFields> & {
  expectedUpdatedAt: IsoTimestamp; // equality check under lock; at least one changed field required
};
export type QRCodeView = {
  id: Id; publicCode: string; path: string; active: boolean;
} & ({ type: 'table'; table: TableRef } | { type: 'takeaway'; table: null });
export type QRCodeWriteInput = RequestCommand & (
  | { action: 'create'; type: 'table'; tableId: Id }
  | { action: 'create'; type: 'takeaway'; tableId: null }
  | { action: 'set_active'; id: Id; active: boolean }
);
export interface PaymentProviderMetadata {
  provider: 'payos' | 'sepay' | null;
  connectionStatus: 'not_configured' | 'unverified' | 'verified';
  lastVerifiedWebhookAt: IsoTimestamp | null; // observed valid event, not a live health guarantee
}
export interface StoreSettingsView {
  store: StoreView;
  paymentProvider: PaymentProviderMetadata;
  updatedAt: IsoTimestamp;
}
export interface PatchStoreSettingsInput extends RequestCommand {
  expectedUpdatedAt: IsoTimestamp;
  name?: string;
  acceptingOrders?: boolean;
}
/** P6: manual admission only; no invented retry ETA or FIFO reservation. */
export interface OrderingAvailability {
  orderType: OrderType;
  acceptingOrders: boolean;
  reason?: 'manual_pause';
}
export interface OrderingSettingsView {
  storeId: Id;
  version: number;
  acceptingOrders: boolean; // legacy master gate
  acceptDineIn: boolean;
  acceptTakeaway: boolean;
  pausedAt: IsoTimestamp | null;
  availability: OrderingAvailability[];
  tableEntryMode: TableEntryMode;
  locationPolicy: { latitude: number; longitude: number; radiusMeters: number; maxAccuracyMeters: number } | null;
  policyAppliesTo: 'new_sessions';
}
export interface PatchOrderingSettingsInput extends RequestCommand {
  expectedVersion: number;
  acceptingOrders?: boolean;
  acceptDineIn?: boolean;
  acceptTakeaway?: boolean;
  tableEntryMode?: TableEntryMode;
  locationPolicy?: { latitude: number; longitude: number; radiusMeters: number; maxAccuracyMeters: number } | null;
  acknowledgeRemoteQrRisk?: true;
  reason?: string;
}
/** Generic application ACK. Actual provider wire ACK remains an adapter decision. */
export interface WebhookReceipt {
  received: true;
  outcome: 'accepted' | 'duplicate' | 'recorded_exception' | 'ignored';
}

// P2-C02 additive category CRUD contract; existing R03/R14/R15/R16 DTOs unchanged.
export interface OwnerMenuCategory extends MenuCategory { active: boolean; updatedAt: IsoTimestamp; archivedAt?: IsoTimestamp | null }
export interface CreateMenuCategoryInput extends RequestCommand { name: string; sortOrder: number; active: boolean }
export type PatchMenuCategoryInput = RequestCommand & Partial<Pick<CreateMenuCategoryInput, 'name' | 'sortOrder' | 'active'>> & { expectedUpdatedAt: IsoTimestamp };
export type PublicMenuResponse = MenuV1View;
export type OwnerMenuResponse = OwnerMenuView;

// DAILY REVENUE R01 Contract
export * from '@/types/contracts/daily-revenue';
