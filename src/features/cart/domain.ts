import type { MenuItem, MenuV1View, QRResolution } from "@contracts";
import { formatVndCurrency } from "@/lib/format/currency";
import { publicMenuResponse } from "@/lib/validations/menu";
import {
  addCartLineSchema,
  cartContextSchema,
  cartNote,
  cartOptionIds,
  cartQuantity,
  cartResolutionSchema,
  CART_LIMITS,
} from "@/lib/validations/cart";
import type {
  CartAction,
  CartContext,
  CartIssue,
  CartIssueCode,
  CartLineView,
  CartResult,
  CartState,
  CartView,
  CheckoutReadiness,
  DraftCartLine,
  OrderDraft,
  PriceSnapshot,
} from "./types";

const messages: Record<CartIssueCode, string> = {
  ITEM_NOT_FOUND: "Không tìm thấy món này. Vui lòng chọn lại từ thực đơn.",
  ITEM_UNAVAILABLE: "Món này hiện chưa phục vụ. Vui lòng chọn món khác.",
  INVALID_OPTION: "Vui lòng kiểm tra và chọn lại phần thêm cho món.",
  QUANTITY_INVALID: `Vui lòng chọn số phần từ 1 đến ${CART_LIMITS.maxQuantity}.`,
  NOTE_TOO_LONG: `Ghi chú tối đa ${CART_LIMITS.maxNoteLength} ký tự.`,
  INVALID_INPUT: "Không thể cập nhật giỏ hàng. Vui lòng kiểm tra món đã chọn rồi thử lại.",
  CART_LIMIT_EXCEEDED:
    "Giỏ hàng đã đạt giới hạn. Vui lòng giảm số lượng hoặc bớt món.",
  CART_TOTAL_OVERFLOW:
    "Không thể tính tổng tiền giỏ hàng. Vui lòng bớt món hoặc nhờ nhân viên hỗ trợ.",
  MENU_CHANGED: "Thực đơn vừa được cập nhật. Vui lòng kiểm tra lại giỏ hàng.",
  PRICE_CHANGED: "Giá món hoặc phần thêm đã thay đổi. Vui lòng kiểm tra lại giỏ hàng.",
  MENU_REFRESH_NEEDED:
    "Vui lòng tải lại thực đơn để kiểm tra giỏ hàng với thông tin mới nhất.",
  MENU_INVALID: "Không thể mở trang gọi món. Vui lòng thử lại.",
  CART_CONTEXT_CHANGED:
    "Thông tin đặt món đã thay đổi. Vui lòng kiểm tra lại giỏ hàng.",
  STORAGE_UNAVAILABLE:
    "Không thể lưu giỏ hàng trên thiết bị này. Bạn có thể mất giỏ hàng khi tải lại trang.",
  STORAGE_CORRUPT:
    "Không thể mở lại giỏ hàng đã lưu. Vui lòng chọn lại món.",
  STORAGE_SCOPE_MISMATCH:
    "Giỏ hàng đã lưu thuộc mã QR khác. Vui lòng chọn món cho đơn này.",
  NOTE_REVIEW_REQUIRED:
    "Ghi chú món bị mất khi tải lại trang. Bạn có thể nhập lại hoặc chọn bỏ qua.",
  SESSION_NOT_VERIFIED: "Vui lòng xác nhận bàn trước khi gọi món.",
  SESSION_CHECKOUT_PENDING: "Bàn đang thanh toán nên chưa thể gọi thêm món.",
  STORE_NOT_ACCEPTING_ORDERS: "Quán đang tạm ngừng nhận đơn mới.",
  OFFLINE: "Bạn đang mất kết nối mạng. Món đã chọn vẫn còn trong giỏ. Hãy kết nối lại để tiếp tục.",
  EMPTY_CART: "Giỏ hàng đang trống. Hãy thêm món trước khi tiếp tục.",
  RATE_LIMITED: "Bạn thao tác quá nhanh. Vui lòng chờ một chút rồi thử lại.",
};
export const cartIssue = (
  code: CartIssueCode,
  lineKey?: string,
): CartIssue => ({
  code,
  message: messages[code],
  ...(lineKey ? { lineKey } : {}),
});
export function initialCartState(): CartState {
  return {
    context: null,
    lines: [],
    menu: null,
    resolution: null,
    reviewedRevision: null,
    boundSessionId: null,
    contextNeedsReview: false,
    menuFresh: false,
    resolutionFresh: false,
    online: true,
    hydrated: false,
    notices: [],
    lastIssue: null,
    refreshing: false,
    loadError: null,
  };
}
export function contextFromResolution(
  qrCode: string,
  resolution: QRResolution,
): CartContext {
  return resolution.type === "table"
    ? {
        storeId: resolution.store.id,
        qrCode,
        orderType: "dine_in",
        tableId: resolution.table.id,
      }
    : {
        storeId: resolution.store.id,
        qrCode,
        orderType: "takeaway",
        tableId: null,
      };
}
export const cartScopeKey = (context: CartContext) =>
  `qr-cart:v1:${encodeURIComponent(JSON.stringify([context.storeId, context.qrCode, context.orderType, context.tableId]))}`;
export const lineKeyFor = (
  line: Pick<DraftCartLine, "menuItemId" | "variantId" | "optionIds" | "note">,
) =>
  JSON.stringify([
    line.menuItemId,
    line.variantId,
    [...line.optionIds].sort(),
    line.note,
  ]);
const sessionId = (resolution: QRResolution | null) =>
  resolution?.type === "table" ? (resolution.session?.id ?? null) : null;
const sum = (numbers: number[]): number | null => {
  let total = 0;
  for (const n of numbers) {
    if (!Number.isSafeInteger(n) || n < 0 || !Number.isSafeInteger(total + n))
      return null;
    total += n;
  }
  return total;
};
export const snapshotUnitPrice = (snapshot: PriceSnapshot) =>
  sum([
    snapshot.basePriceVnd,
    ...snapshot.options.map((option) => option.priceDeltaVnd),
  ]);
interface MenuLookupIndex {
  itemById: Map<string, MenuItem>;
  categoryIds: Set<string>;
}
const menuIndexCache = new WeakMap<MenuV1View, MenuLookupIndex>();
function getMenuLookup(menu: MenuV1View): MenuLookupIndex {
  let cached = menuIndexCache.get(menu);
  if (!cached) {
    cached = {
      itemById: new Map(menu.items.map((row) => [row.id, row])),
      categoryIds: new Set(menu.categories.map((cat) => cat.id)),
    };
    menuIndexCache.set(menu, cached);
  }
  return cached;
}

function isSamePriceSnapshot(a: PriceSnapshot, b: PriceSnapshot): boolean {
  if (
    a.basePriceVnd !== b.basePriceVnd ||
    a.variantId !== b.variantId ||
    a.variantName !== b.variantName ||
    a.options.length !== b.options.length
  ) {
    return false;
  }
  for (let i = 0; i < a.options.length; i++) {
    if (
      a.options[i].id !== b.options[i].id ||
      a.options[i].priceDeltaVnd !== b.options[i].priceDeltaVnd
    ) {
      return false;
    }
  }
  return true;
}

function currentSnapshot(
  line: Pick<DraftCartLine, "menuItemId" | "variantId" | "optionIds">,
  menu: MenuV1View | null,
): CartResult<PriceSnapshot> {
  const lookup = menu ? getMenuLookup(menu) : null;
  const item = lookup?.itemById.get(line.menuItemId);
  if (!item) return { ok: false, issue: cartIssue("ITEM_NOT_FOUND") };
  if (!item.available || !lookup?.categoryIds.has(item.categoryId))
    return { ok: false, issue: cartIssue("ITEM_UNAVAILABLE") };
  const activeVariants = (item.variants ?? []).filter(
    (variant) => variant.isActive,
  );
  const variantId = line.variantId ?? null;
  const variant =
    variantId === null
      ? null
      : activeVariants.find((row) => row.id === variantId);
  if ((item.priceMode ?? "single") === "variants" && !variant)
    return { ok: false, issue: cartIssue("INVALID_INPUT") };
  if ((item.priceMode ?? "single") === "single" && variantId !== null)
    return { ok: false, issue: cartIssue("INVALID_INPUT") };
  const options = line.optionIds.map((id) =>
    item.options.find((option) => option.id === id && option.available),
  );
  if (options.some((option) => !option))
    return { ok: false, issue: cartIssue("INVALID_OPTION") };
  const basePriceVnd = variant?.priceVnd ?? item.priceVnd;
  if (basePriceVnd === null)
    return { ok: false, issue: cartIssue("INVALID_INPUT") };
  const snapshot = {
    basePriceVnd,
    variantId: variant?.id ?? null,
    variantName: variant?.name ?? null,
    options: options.map((option) => ({
      id: option!.id,
      priceDeltaVnd: option!.priceDeltaVnd,
    })),
  };
  if (snapshotUnitPrice(snapshot) === null)
    return { ok: false, issue: cartIssue("CART_TOTAL_OVERFLOW") };
  return { ok: true, value: snapshot };
}
function viewLine(line: DraftCartLine, menu: MenuV1View | null): CartLineView {
  const item = menu ? getMenuLookup(menu).itemById.get(line.menuItemId) : undefined,
    current = currentSnapshot(line, menu),
    issues: CartIssue[] = [];
  if (menu && !current.ok)
    issues.push({ ...current.issue, lineKey: line.lineKey });
  if (line.noteNeedsReview)
    issues.push(cartIssue("NOTE_REVIEW_REQUIRED", line.lineKey));
  if (current.ok && !isSamePriceSnapshot(current.value, line.snapshot))
    issues.push(cartIssue("PRICE_CHANGED", line.lineKey));
  const unit = snapshotUnitPrice(line.snapshot),
    total = unit === null ? null : unit * line.quantity;
  const validTotal =
    total !== null && Number.isSafeInteger(total) ? total : null;
  if (validTotal === null)
    issues.push(cartIssue("CART_TOTAL_OVERFLOW", line.lineKey));
  return {
    ...line,
    name: item?.name ?? null,
    optionNames: line.optionIds.map(
      (id) =>
        item?.options.find((option) => option.id === id)?.name ??
        "Tùy chọn không còn bán",
    ),
    estimatedLineTotalVnd: validTotal,
    proposedUnitPriceVnd: current.ok ? snapshotUnitPrice(current.value) : null,
    issues,
  };
}

const cartViewCache = new WeakMap<CartState, CartView>();
export function getCartView(state: CartState): CartView {
  const cached = cartViewCache.get(state);
  if (cached) return cached;
  const lines = state.lines.map((line) => viewLine(line, state.menu));
  const subtotal = lines.some((line) => line.estimatedLineTotalVnd === null)
    ? null
    : sum(lines.map((line) => line.estimatedLineTotalVnd!));
  const issues = lines.flatMap((line) => line.issues);
  if (
    state.lines.length &&
    state.menu &&
    state.reviewedRevision !== state.menu.menuRevision
  )
    issues.push(cartIssue("MENU_CHANGED"));
  if (state.contextNeedsReview) issues.push(cartIssue("CART_CONTEXT_CHANGED"));
  if (
    subtotal === null &&
    !issues.some((issue) => issue.code === "CART_TOTAL_OVERFLOW")
  )
    issues.push(cartIssue("CART_TOTAL_OVERFLOW"));
  const view: CartView = {
    context: state.context,
    lines,
    itemCount: lines.reduce((count, line) => count + line.quantity, 0),
    estimatedSubtotalVnd: subtotal,
    currency: "VND",
    isEmpty: lines.length === 0,
    requiresReview: issues.length > 0,
    issues: [...issues, ...state.notices],
    hydrated: state.hydrated,
  };
  cartViewCache.set(state, view);
  return view;
}

const readinessCache = new WeakMap<CartState, CheckoutReadiness>();
export function getCheckoutReadiness(state: CartState): CheckoutReadiness {
  const cached = readinessCache.get(state);
  if (cached) return cached;
  let result: CheckoutReadiness;
  if (!state.lines.length) {
    result = { status: "empty", issues: [cartIssue("EMPTY_CART")] };
  } else if (
    !state.online ||
    !state.hydrated ||
    !state.context ||
    !state.menuFresh ||
    !state.resolutionFresh
  ) {
    result = {
      status: "menu_refresh_needed",
      issues: [cartIssue(state.online ? "MENU_REFRESH_NEEDED" : "OFFLINE")],
    };
  } else {
    const view = getCartView(state);
    if (view.requiresReview) {
      result = { status: "cart_invalid", issues: view.issues };
    } else if (!state.resolution?.store.acceptingOrders) {
      result = {
        status: "cart_invalid",
        issues: [cartIssue("STORE_NOT_ACCEPTING_ORDERS")],
      };
    } else if (state.context.orderType === "dine_in") {
      const resolution = state.resolution;
      if (resolution.type !== "table" || resolution.requiresSessionCode) {
        result = {
          status: "verify_table_session",
          issues: [cartIssue("SESSION_NOT_VERIFIED")],
        };
      } else if (resolution.session && resolution.session.status !== "open") {
        result = {
          status: "cart_invalid",
          issues: [cartIssue("SESSION_CHECKOUT_PENDING")],
        };
      } else {
        result = { status: "ready_to_review", issues: [] };
      }
    } else {
      result = { status: "ready_to_review", issues: [] };
    }
  }
  readinessCache.set(state, result);
  return result;
}
export function prepareOrderDraft(state: CartState): CartResult<OrderDraft> {
  const readiness = getCheckoutReadiness(state);
  if (readiness.status !== "ready_to_review")
    return { ok: false, issue: readiness.issues[0] };
  return {
    ok: true,
    value: {
      qrCode: state.context!.qrCode,
      menuRevision: state.menu!.menuRevision,
      note: null,
      items: state.lines.map(
        ({ menuItemId, variantId, quantity, optionIds, note }) => ({
          menuItemId,
          variantId,
          quantity,
          optionIds: [...optionIds],
          note,
        }),
      ),
    },
  };
}
const failed = (state: CartState, issue: CartIssue): CartState => ({
  ...state,
  lastIssue: issue,
});
function replaceLine(
  state: CartState,
  previousKey: string | null,
  line: DraftCartLine,
): CartState {
  const previousIndex =
    previousKey !== null
      ? state.lines.findIndex((row) => row.lineKey === previousKey)
      : -1;
  const lines = state.lines.map((row) => ({ ...row }));
  const existing = !line.noteNeedsReview
    ? lines.find(
        (row, idx) =>
          idx !== previousIndex &&
          !row.noteNeedsReview &&
          row.lineKey === line.lineKey,
      )
    : undefined;
  if (existing) {
    if (existing.quantity + line.quantity > CART_LIMITS.maxQuantity)
      return failed(state, cartIssue("QUANTITY_INVALID", existing.lineKey));
    existing.quantity += line.quantity;
    if (previousIndex !== -1) {
      lines.splice(previousIndex, 1);
    }
  } else if (previousIndex !== -1) {
    lines[previousIndex] = line;
  } else lines.push(line);
  if (
    lines.length > CART_LIMITS.maxLines ||
    lines.reduce((count, row) => count + row.quantity, 0) >
      CART_LIMITS.maxTotalQuantity
  )
    return failed(state, cartIssue("CART_LIMIT_EXCEEDED"));
  const candidate = { ...state, lines, lastIssue: null };
  if (getCartView(candidate).estimatedSubtotalVnd === null)
    return failed(state, cartIssue("CART_TOTAL_OVERFLOW"));
  return candidate;
}
export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "resolution": {
      const parsed = cartResolutionSchema.safeParse(action.resolution);
      if (!parsed.success)
        return {
          ...failed(state, cartIssue("MENU_INVALID")),
          resolutionFresh: false,
        };
      const context = contextFromResolution(action.qrCode, parsed.data);
      if (!cartContextSchema.safeParse(context).success)
        return {
          ...failed(state, cartIssue("MENU_INVALID")),
          resolutionFresh: false,
        };
      const changed =
        state.context && cartScopeKey(state.context) !== cartScopeKey(context);
      const base = changed
        ? {
            ...initialCartState(),
            hydrated: state.hydrated,
            online: state.online,
            notices: [cartIssue("CART_CONTEXT_CHANGED")],
          }
        : state;
      const currentSession = sessionId(parsed.data);
      const sessionChanged = !!(
        base.lines.length &&
        base.boundSessionId &&
        currentSession &&
        base.boundSessionId !== currentSession
      );
      return {
        ...base,
        context,
        resolution: parsed.data,
        resolutionFresh: true,
        contextNeedsReview: base.contextNeedsReview || sessionChanged,
        boundSessionId: sessionChanged
          ? base.boundSessionId
          : (currentSession ?? base.boundSessionId),
        lastIssue: null,
      };
    }
    case "menu": {
      const parsed = publicMenuResponse.safeParse(action.menu);
      if (!parsed.success)
        return {
          ...failed(state, cartIssue("MENU_INVALID")),
          menuFresh: false,
        };
      const menu = parsed.data,
        ids = menu.items.map((item) => item.id),
        categories = menu.categories.map((category) => category.id);
      if (
        new Set(ids).size !== ids.length ||
        new Set(categories).size !== categories.length ||
        menu.items.some(
          (item) =>
            !categories.includes(item.categoryId) ||
            new Set(item.options.map((option) => option.id)).size !==
              item.options.length,
        )
      )
        return {
          ...failed(state, cartIssue("MENU_INVALID")),
          menuFresh: false,
        };
      return {
        ...state,
        menu,
        menuFresh: true,
        reviewedRevision: state.lines.length
          ? state.reviewedRevision
          : menu.menuRevision,
        lastIssue: null,
      };
    }
    case "add":
    case "edit": {
      const previous =
        action.type === "edit"
          ? state.lines.find((line) => line.lineKey === action.lineKey)
          : undefined;
      if (action.type === "edit" && !previous)
        return failed(state, cartIssue("ITEM_NOT_FOUND"));
      const input =
        action.type === "edit" && previous
          ? {
              menuItemId: previous.menuItemId,
              variantId:
                action.input.variantId === undefined
                  ? (previous.variantId ?? previous.snapshot.variantId ?? null)
                  : action.input.variantId,
              quantity:
                action.input.quantity === undefined
                  ? previous.quantity
                  : action.input.quantity,
              optionIds: action.input.optionIds,
              note:
                action.input.note === undefined
                  ? previous.note
                  : action.input.note,
            }
          : action.input;
      const parsed = addCartLineSchema.safeParse(input);
      if (!parsed.success) {
        const field = parsed.error.issues[0]?.path[0];
        return failed(
          state,
          cartIssue(
            field === "quantity"
              ? "QUANTITY_INVALID"
              : field === "note"
                ? "NOTE_TOO_LONG"
                : field === "optionIds"
                  ? "INVALID_OPTION"
                  : "INVALID_INPUT",
          ),
        );
      }
      if (!state.context || !state.menuFresh)
        return failed(state, cartIssue("MENU_REFRESH_NEEDED"));
      const snapshot = currentSnapshot(parsed.data, state.menu);
      if (!snapshot.ok) return failed(state, snapshot.issue);
      // Validate and merge against the original cart. Failure retains every old
      // line; subscribers/storage only see the final replacement, never a removal.
      return replaceLine(state, previous?.lineKey ?? null, {
        ...parsed.data,
        snapshot: snapshot.value,
        lineKey: lineKeyFor(parsed.data),
        noteNeedsReview: false,
      });
    }
    case "quantity":
    case "note":
    case "options": {
      const line = state.lines.find((row) => row.lineKey === action.lineKey);
      if (!line) return failed(state, cartIssue("ITEM_NOT_FOUND"));
      let next = { ...line };
      if (action.type === "quantity") {
        const parsed = cartQuantity.safeParse(action.quantity);
        if (!parsed.success)
          return failed(state, cartIssue("QUANTITY_INVALID", line.lineKey));
        next.quantity = parsed.data;
      } else if (action.type === "note") {
        const parsed = cartNote.safeParse(action.note);
        if (!parsed.success)
          return failed(state, cartIssue("NOTE_TOO_LONG", line.lineKey));
        next = { ...next, note: parsed.data, noteNeedsReview: false };
      } else {
        if (!state.menuFresh)
          return failed(state, cartIssue("MENU_REFRESH_NEEDED"));
        const parsed = cartOptionIds.safeParse(action.optionIds);
        if (!parsed.success)
          return failed(state, cartIssue("INVALID_OPTION", line.lineKey));
        const snapshot = currentSnapshot(
          { ...line, optionIds: parsed.data },
          state.menu,
        );
        if (!snapshot.ok) return failed(state, snapshot.issue);
        next = { ...next, optionIds: parsed.data, snapshot: snapshot.value };
      }
      next.lineKey = next.noteNeedsReview ? line.lineKey : lineKeyFor(next);
      return replaceLine(state, line.lineKey, next);
    }
    case "remove":
      return {
        ...state,
        lines: state.lines.filter((line) => line.lineKey !== action.lineKey),
        lastIssue: null,
      };
    case "clear":
      return {
        ...state,
        lines: [],
        reviewedRevision: state.menu?.menuRevision ?? null,
        boundSessionId: sessionId(state.resolution),
        contextNeedsReview: false,
        lastIssue: null,
      };
    case "confirm_context": {
      const current = sessionId(state.resolution);
      if (!state.resolutionFresh || !current)
        return failed(state, cartIssue("SESSION_NOT_VERIFIED"));
      return {
        ...state,
        boundSessionId: current,
        contextNeedsReview: false,
        lastIssue: null,
      };
    }
    case "confirm_review": {
      if (!state.menuFresh || !state.resolutionFresh || !state.online)
        return failed(state, cartIssue("MENU_REFRESH_NEEDED"));
      // Notices describe recoverable storage/scope events. Only current line and
      // context issues block review; a previous scope-reset notice must not lock
      // a new, valid cart forever. Actual contextNeedsReview still blocks here.
      const blocking = getCartView({ ...state, notices: [] }).issues.find(
        (issue) => !["PRICE_CHANGED", "MENU_CHANGED"].includes(issue.code),
      );
      if (blocking) return failed(state, blocking);
      const reviewed = {
        ...state,
        reviewedRevision: state.menu!.menuRevision,
        lines: state.lines.map((line) => ({
          ...line,
          snapshot: (
            currentSnapshot(line, state.menu) as {
              ok: true;
              value: PriceSnapshot;
            }
          ).value,
        })),
        lastIssue: null,
      };
      if (getCartView(reviewed).estimatedSubtotalVnd === null)
        return failed(state, cartIssue("CART_TOTAL_OVERFLOW"));
      return reviewed;
    }
    case "stale":
      return {
        ...state,
        menuFresh: false,
        resolutionFresh: false,
        lastIssue: action.issue ?? null,
      };
    case "online":
      return {
        ...state,
        online: action.online,
        ...(action.online ? {} : { menuFresh: false, resolutionFresh: false }),
      };
  }
}
export function formatVnd(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new RangeError("Invalid integer VND");
  return formatVndCurrency(value);
}
