import type { QueueViewType, OrderTypeFilter, OrderStatusFilter } from "./OrderFilters";

/**
 * P02 ORDERS PAGINATION & COUNTS CONTRACT ADAPTER
 *
 * Tách biệt rõ ràng quyền sở hữu giữa Codex và Gemini theo P02:
 * - Codex sở hữu: Data layer, query RPC, keyset pagination, database counts, realtime snapshot window.
 * - Gemini sở hữu: UI Viewport, IntersectionObserver sentinel, count display formatting, UI tests.
 *
 * Khi Codex hoàn tất và công bố `docs/handoffs/OWNER_ORDERS_P02_API_CONTRACT.md`,
 * adapter này sẽ ánh xạ trực tiếp các trường `totalMatching`, `windowOffset`, hoặc `hasUnappliedUpdates`
 * từ hook `useOwnerOrdersQuery` sang UI mà không làm vỡ các component giao diện.
 */

export interface OwnerOrdersCountsInput {
  accepted: number;
  preparing: number;
  ready: number;
  paymentException: number;
  /** Trường mở rộng theo P02 contract khi Codex bàn giao */
  totalMatching?: number | null;
  historyTotal?: number | null;
  dineInTotal?: number | null;
  takeawayTotal?: number | null;
}

export interface PaginationCountResolutionInput {
  view: QueueViewType;
  typeFilter: OrderTypeFilter;
  statusFilter: OrderStatusFilter;
  loadedCount: number;
  counts: OwnerOrdersCountsInput;
  hasMore: boolean;
  isLoading: boolean;
  isRefreshing?: boolean;
  /** Total matching orders explicitly passed from contract/hook if available */
  explicitTotalMatching?: number | null;
}

export interface ResolvedPaginationCounts {
  /** Số lượng đơn hiện đang render trên giao diện (X) */
  loadedCount: number;
  /** Tổng số đơn thực tế khớp bộ lọc từ máy chủ (Y), hoặc null nếu chưa có xác thực từ API */
  totalCount: number | null;
  /** Tổng số lượng đã được xác thực chính xác từ backend hay chưa */
  isTotalExact: boolean;
  /** Chuỗi văn bản hiển thị thanh trạng thái: "Đang hiển thị X / Y đơn" hoặc "Đang hiển thị X đơn" */
  summaryText: string;
  /** Số lượng hiển thị trên chip "Tất cả (Y)", hoặc null nếu chưa có tổng chính xác */
  chipTotal: number | null;
  /** Nhãn nút tải thêm phù hợp với ngữ cảnh: FIFO (Hàng đợi) vs Cũ hơn (Lịch sử) */
  loadMoreLabel: string;
}

/**
 * Quyết định và chuẩn hóa số lượng đơn hiển thị theo P02:
 * 1. Tuyệt đối không dùng `orders.length` (loadedCount) để giả lập tổng số lượng đơn (totalCount).
 * 2. Chỉ hiển thị số lượng Y khi máy chủ xác nhận chính xác.
 * 3. Hàng đợi sử dụng nhãn FIFO ("Tải thêm đơn tiếp theo"), Lịch sử sử dụng ("Tải thêm đơn cũ hơn").
 */
export function resolvePaginationCounts(
  input: PaginationCountResolutionInput,
): ResolvedPaginationCounts {
  const {
    view,
    typeFilter,
    statusFilter,
    loadedCount,
    counts,
    hasMore,
    isLoading,
    explicitTotalMatching,
  } = input;

  // 1. Nhãn nút tải thêm theo ngữ cảnh nghiệp vụ
  const loadMoreLabel =
    view === "queue" ? "Tải thêm đơn tiếp theo" : "Tải thêm đơn cũ hơn";

  // 2. Nếu đang loading khởi tạo chưa có dữ liệu
  if (isLoading && loadedCount === 0) {
    return {
      loadedCount: 0,
      totalCount: null,
      isTotalExact: false,
      summaryText: "Đang tải dữ liệu...",
      chipTotal: null,
      loadMoreLabel,
    };
  }

  // 3. Ưu tiên explicit total từ Codex P02 contract nếu có
  if (
    explicitTotalMatching !== undefined &&
    explicitTotalMatching !== null &&
    explicitTotalMatching >= 0
  ) {
    return {
      loadedCount,
      totalCount: explicitTotalMatching,
      isTotalExact: true,
      summaryText: `Đang hiển thị ${loadedCount} / ${explicitTotalMatching} đơn`,
      chipTotal: explicitTotalMatching,
      loadMoreLabel,
    };
  }

  // 4. Nếu Codex cung cấp `totalMatching` trong counts DTO
  if (
    counts.totalMatching !== undefined &&
    counts.totalMatching !== null &&
    counts.totalMatching >= 0
  ) {
    return {
      loadedCount,
      totalCount: counts.totalMatching,
      isTotalExact: true,
      summaryText: `Đang hiển thị ${loadedCount} / ${counts.totalMatching} đơn`,
      chipTotal: counts.totalMatching,
      loadMoreLabel,
    };
  }

  // 5. Xác định tổng số lượng khả dụng từ contract hiện tại (v1 baseline)
  let verifiedTotal: number | null = null;

  if (typeFilter === "all") {
    if (view === "queue") {
      if (statusFilter === "all") {
        // Hàng đợi toàn quán = accepted + preparing + ready
        verifiedTotal = counts.accepted + counts.preparing + counts.ready;
      } else if (statusFilter === "accepted") {
        verifiedTotal = counts.accepted;
      } else if (statusFilter === "preparing") {
        verifiedTotal = counts.preparing;
      } else if (statusFilter === "ready") {
        verifiedTotal = counts.ready;
      }
    } else if (view === "exceptions") {
      if (statusFilter === "all" || statusFilter === "payment_exception") {
        verifiedTotal = counts.paymentException;
      }
    } else if (view === "history") {
      if (counts.historyTotal !== undefined && counts.historyTotal !== null) {
        verifiedTotal = counts.historyTotal;
      } else if (!hasMore) {
        // Nếu đã duyệt hết các trang (không còn nextCursor), tổng chính bằng số đã tải
        verifiedTotal = loadedCount;
      }
    }
  }

  const isTotalExact = verifiedTotal !== null;

  const summaryText = isTotalExact
    ? `Đang hiển thị ${loadedCount} / ${verifiedTotal} đơn`
    : `Đang hiển thị ${loadedCount} đơn`;

  return {
    loadedCount,
    totalCount: verifiedTotal,
    isTotalExact,
    summaryText,
    chipTotal: verifiedTotal,
    loadMoreLabel,
  };
}

