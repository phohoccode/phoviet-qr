"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type { OwnerMenuItem, OwnerMenuView } from "@contracts";
import type { OwnerTable } from "@/types/contracts/table-qr";
import type {
  OwnerAddTableOrderResult,
  OwnerTableOrderFulfillmentMode,
} from "@/lib/validations/owner-table-orders";
import {
  createOwnerTableSessionOrder,
  fetchOwnerMenu,
  MenuApiError,
} from "@/features/owner/api-client";
import { Drawer, Input } from "@/components/ui";
import { useScrollLock } from "@/hooks/use-scroll-lock";

interface DraftOrderLine {
  key: string;
  menuItemId: string;
  name: string;
  variantId: string | null;
  variantName: string | null;
  optionIds: string[];
  optionNames: string[];
  unitPriceVnd: number;
  quantity: number;
  note: string;
}

type DrawerCategory = OwnerMenuView["categories"][number];

export interface OwnerAddTableOrderDrawerProps {
  isOpen: boolean;
  table: OwnerTable;
  sessionId: string;
  initialMenuItems?: OwnerMenuItem[];
  initialCategories?: DrawerCategory[];
  onClose: () => void;
  onOrderAdded: (result: OwnerAddTableOrderResult) => void;
}

function buildLineKey(
  menuItemId: string,
  variantId: string | null,
  optionIds: string[],
  note: string,
): string {
  const sortedOpts = [...optionIds].sort().join(",");
  return `${menuItemId}::${variantId ?? ""}::${sortedOpts}::${note.trim()}`;
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(amount)} đ`;
}

/**
 * OwnerAddTableOrderDrawer — Drawer thêm món hộ vào phiên bàn đang mở (Flat UI).
 * - Hỗ trợ 2 chế độ: "Gửi bếp KDS" (preparing) và "Đã mang ra · Chỉ ghi bill" (completed/served).
 * - Hỗ trợ món giá cố định (1 chạm +) và món có Size/Variant hoặc Topping/Options.
 * - Giữ nguyên requestId qua retry để chống gửi trùng khi mạng chập chờn.
 */
export const OwnerAddTableOrderDrawer: React.FC<
  OwnerAddTableOrderDrawerProps
> = ({
  isOpen,
  table,
  sessionId,
  initialMenuItems,
  initialCategories,
  onClose,
  onOrderAdded,
}) => {
  useScrollLock(isOpen);

  const [isClosing, setIsClosing] = useState(false);
  const [menuItems, setMenuItems] = useState<OwnerMenuItem[]>(
    () => initialMenuItems ?? [],
  );
  const [categories, setCategories] = useState<DrawerCategory[]>(
    () => initialCategories ?? [],
  );
  const [isLoadingMenu, setIsLoadingMenu] = useState(
    () => !initialMenuItems && isOpen,
  );
  const [menuError, setMenuError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [fulfillmentMode, setFulfillmentMode] =
    useState<OwnerTableOrderFulfillmentMode>("kitchen");
  const [orderNote, setOrderNote] = useState("");
  const [lines, setLines] = useState<DraftOrderLine[]>([]);

  // Inline config state for items that have variants or options
  const [configuringItemId, setConfiguringItemId] = useState<string | null>(
    null,
  );
  const [draftVariantId, setDraftVariantId] = useState<string | null>(null);
  const [draftOptionIds, setDraftOptionIds] = useState<string[]>([]);
  const [draftLineNote, setDraftLineNote] = useState("");
  const [draftQty, setDraftQty] = useState(1);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const pendingRequestIdRef = useRef<string | null>(null);
  const closeTimerRef = useRef<NodeJS.Timeout | null>(null);

  const loadMenu = useCallback(async () => {
    setIsLoadingMenu(true);
    setMenuError(null);
    try {
      const view = await fetchOwnerMenu(false);
      setCategories(view.categories.filter((c) => c.active !== false));
      setMenuItems(view.items.filter((i) => i.available !== false));
    } catch (err: unknown) {
      setMenuError(
        err instanceof MenuApiError
          ? err.error.message
          : "Không thể tải thực đơn của quán. Vui lòng thử lại.",
      );
    } finally {
      setIsLoadingMenu(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || initialMenuItems) return;
    let cancelled = false;
    fetchOwnerMenu(false)
      .then((view) => {
        if (cancelled) return;
        setCategories(view.categories.filter((c) => c.active !== false));
        setMenuItems(view.items.filter((i) => i.available !== false));
        setMenuError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setMenuError(
          err instanceof MenuApiError
            ? err.error.message
            : "Không thể tải thực đơn của quán. Vui lòng thử lại.",
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMenu(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialMenuItems]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleAnimatedClose = useCallback(() => {
    if (isClosing || isSubmitting) return;
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setIsClosing(false);
      closeTimerRef.current = null;
      onClose();
    }, 160);
  }, [isClosing, isSubmitting, onClose]);

  const invalidateRequestId = () => {
    pendingRequestIdRef.current = null;
    if (submitError) setSubmitError(null);
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (
        selectedCategoryId !== "all" &&
        item.categoryId !== selectedCategoryId
      ) {
        return false;
      }
      if (q && !item.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [menuItems, selectedCategoryId, searchQuery]);

  const activeItemsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of lines) {
      map.set(line.menuItemId, (map.get(line.menuItemId) ?? 0) + line.quantity);
    }
    return map;
  }, [lines]);

  const upsertLine = (next: DraftOrderLine) => {
    invalidateRequestId();
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.key === next.key);
      if (idx === -1) return [...prev, next];
      const mergedQty = Math.min(99, prev[idx].quantity + next.quantity);
      const clone = [...prev];
      clone[idx] = { ...clone[idx], quantity: mergedQty };
      return clone;
    });
  };

  const updateLineQuantity = (key: string, delta: number) => {
    invalidateRequestId();
    setLines((prev) =>
      prev
        .map((l) =>
          l.key === key
            ? { ...l, quantity: Math.min(99, l.quantity + delta) }
            : l,
        )
        .filter((l) => l.quantity > 0),
    );
  };

  const removeLine = (key: string) => {
    invalidateRequestId();
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const openInlineConfig = (item: OwnerMenuItem) => {
    const activeVariants = (item.variants ?? []).filter(
      (v) => v.isActive !== false,
    );
    setConfiguringItemId(item.id);
    setDraftVariantId(activeVariants[0]?.id ?? null);
    setDraftOptionIds([]);
    setDraftLineNote("");
    setDraftQty(1);
  };

  const handleQuickAddItem = (item: OwnerMenuItem) => {
    const activeVariants = (item.variants ?? []).filter(
      (v) => v.isActive !== false,
    );
    const activeOptions = (item.options ?? []).filter(
      (o) => o.available !== false,
    );
    const needsConfig =
      item.priceMode === "variants" ||
      activeVariants.length > 0 ||
      activeOptions.length > 0;

    if (needsConfig) {
      if (configuringItemId === item.id) {
        setConfiguringItemId(null);
      } else {
        openInlineConfig(item);
      }
      return;
    }

    const key = buildLineKey(item.id, null, [], "");
    upsertLine({
      key,
      menuItemId: item.id,
      name: item.name,
      variantId: null,
      variantName: null,
      optionIds: [],
      optionNames: [],
      unitPriceVnd: item.priceVnd,
      quantity: 1,
      note: "",
    });
  };

  const handleConfirmConfiguredItem = (item: OwnerMenuItem) => {
    const activeVariants = (item.variants ?? []).filter(
      (v) => v.isActive !== false,
    );
    const activeOptions = (item.options ?? []).filter(
      (o) => o.available !== false,
    );
    const selectedVariant =
      item.priceMode === "variants"
        ? activeVariants.find((v) => v.id === draftVariantId) ?? null
        : null;

    if (item.priceMode === "variants" && !selectedVariant) {
      setSubmitError("Vui lòng chọn kích thước món trước khi thêm.");
      return;
    }

    const selectedOptions = activeOptions.filter((o) =>
      draftOptionIds.includes(o.id),
    );
    const basePrice = selectedVariant ? selectedVariant.priceVnd : item.priceVnd;
    const optionsDelta = selectedOptions.reduce(
      (sum, o) => sum + o.priceDeltaVnd,
      0,
    );
    const sortedOptionIds = selectedOptions.map((o) => o.id).sort();
    const trimmedNote = draftLineNote.trim();
    const key = buildLineKey(
      item.id,
      selectedVariant?.id ?? null,
      sortedOptionIds,
      trimmedNote,
    );

    upsertLine({
      key,
      menuItemId: item.id,
      name: item.name,
      variantId: selectedVariant?.id ?? null,
      variantName: selectedVariant?.name ?? null,
      optionIds: sortedOptionIds,
      optionNames: selectedOptions.map((o) => o.name),
      unitPriceVnd: basePrice + optionsDelta,
      quantity: draftQty,
      note: trimmedNote,
    });
    setConfiguringItemId(null);
  };

  const totalItemCount = useMemo(
    () => lines.reduce((sum, l) => sum + l.quantity, 0),
    [lines],
  );
  const totalVnd = useMemo(
    () => lines.reduce((sum, l) => sum + l.unitPriceVnd * l.quantity, 0),
    [lines],
  );

  const handleSubmitOrder = async () => {
    if (isSubmitting || lines.length === 0) return;
    setIsSubmitting(true);
    setSubmitError(null);

    if (!pendingRequestIdRef.current) {
      pendingRequestIdRef.current = crypto.randomUUID();
    }
    const requestId = pendingRequestIdRef.current;

    try {
      const result = await createOwnerTableSessionOrder(sessionId, {
        requestId,
        fulfillmentMode,
        items: lines.map((l) => ({
          menuItemId: l.menuItemId,
          variantId: l.variantId,
          quantity: l.quantity,
          optionIds: l.optionIds,
          note: l.note || null,
        })),
        note: orderNote.trim() || null,
      });
      pendingRequestIdRef.current = null;
      onOrderAdded(result);
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        if (err.error.code === "SESSION_CHECKOUT_PENDING") {
          setSubmitError(
            "Bàn đang ở trạng thái chờ thanh toán. Hãy hủy chờ thanh toán trước khi thêm món.",
          );
        } else if (err.error.code === "SESSION_EXPIRED") {
          setSubmitError(
            "Phiên bàn đã đóng hoặc hết hạn. Vui lòng tải lại danh sách bàn.",
          );
        } else {
          setSubmitError(
            err.error.message || "Không thể thêm món lúc này. Vui lòng thử lại.",
          );
        }
      } else {
        setSubmitError(
          "Lỗi kết nối khi gửi món. Bạn có thể bấm thử lại an toàn mà không bị nhân đôi món.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Drawer
      isClosing={isClosing}
      onClose={handleAnimatedClose}
      maxWidthClass="sm:max-w-xl"
      surfaceClass="bg-white"
      aria-labelledby="owner-add-table-order-title"
    >
      {/* 1. Header */}
      <div className="p-4 sm:p-5 border-b border-slate-200/80 space-y-3 shrink-0 bg-white">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#1D725E] flex items-center justify-center shrink-0">
              <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="owner-add-table-order-title"
                className="text-base font-semibold text-slate-900 truncate"
              >
                Thêm món · {table.label}
              </h2>
              <p className="text-xs text-slate-500">
                Bổ sung món khách gọi trực tiếp vào hóa đơn bàn đang mở
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAnimatedClose}
            disabled={isSubmitting}
            aria-label="Đóng khung thêm món"
            className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* 2. Mode selector: Gửi bếp KDS vs Đã mang ra (chỉ ghi bill) */}
        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200/70"
          role="radiogroup"
          aria-label="Chế độ xử lý món thêm hộ"
        >
          <button
            type="button"
            role="radio"
            aria-checked={fulfillmentMode === "kitchen"}
            disabled={isSubmitting}
            onClick={() => {
              invalidateRequestId();
              setFulfillmentMode("kitchen");
            }}
            className={`h-9 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              fulfillmentMode === "kitchen"
                ? "bg-white text-[#1D725E]"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ChefHat className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Gửi bếp KDS</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={fulfillmentMode === "served"}
            disabled={isSubmitting}
            onClick={() => {
              invalidateRequestId();
              setFulfillmentMode("served");
            }}
            className={`h-9 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              fulfillmentMode === "served"
                ? "bg-white text-[#1D725E]"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Đã mang ra (Ghi bill)</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          {fulfillmentMode === "kitchen"
            ? "Đơn sẽ hiện ngay trên màn hình bếp KDS và hàng đợi xử lý."
            : "Phù hợp cho trà đá, quẩy, nước đóng chai hoặc món đã phục vụ — cộng thẳng vào hóa đơn bàn, không gửi xuống bếp."}
        </p>

        {/* 3. Search & Category filter */}
        <div className="space-y-2">
          <Input
            controlSize="sm"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm nhanh tên món..."
            leftIcon={<Search className="w-4 h-4 text-slate-400" aria-hidden="true" />}
            aria-label="Tìm món trong thực đơn"
          />

          {categories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategoryId("all")}
                className={`h-7 px-2.5 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                  selectedCategoryId === "all"
                    ? "bg-[#1D725E] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                }`}
              >
                Tất cả
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`h-7 px-2.5 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                    selectedCategoryId === cat.id
                      ? "bg-[#1D725E] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. Scrollable Menu List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3 divide-y divide-slate-100 overscroll-contain">
        {isLoadingMenu ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-[#35977D]" />
            <span className="text-xs">Đang tải thực đơn quán...</span>
          </div>
        ) : menuError ? (
          <div className="py-10 text-center space-y-2.5">
            <p className="text-xs font-medium text-rose-600">{menuError}</p>
            <button
              type="button"
              onClick={() => void loadMenu()}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Không tìm thấy món đang bán phù hợp.
          </div>
        ) : (
          filteredItems.map((item) => {
            const activeVariants = (item.variants ?? []).filter(
              (v) => v.isActive !== false,
            );
            const activeOptions = (item.options ?? []).filter(
              (o) => o.available !== false,
            );
            const hasConfig =
              item.priceMode === "variants" ||
              activeVariants.length > 0 ||
              activeOptions.length > 0;
            const isExpanded = configuringItemId === item.id;
            const itemCountInDraft = activeItemsMap.get(item.id) ?? 0;

            const displayPrice =
              item.priceMode === "variants" && activeVariants.length > 0
                ? `Từ ${formatVnd(
                    Math.min(...activeVariants.map((v) => v.priceVnd)),
                  )}`
                : formatVnd(item.priceVnd);

            return (
              <div key={item.id} className="py-2.5 first:pt-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {item.name}
                      </span>
                      {itemCountInDraft > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#1D725E] text-[11px] font-bold tabular-nums">
                          ×{itemCountInDraft}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {displayPrice}
                      {hasConfig ? " · Có tùy chọn" : ""}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleQuickAddItem(item)}
                    aria-label={`Thêm ${item.name}`}
                    className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                      isExpanded
                        ? "bg-slate-200 text-slate-800"
                        : "bg-emerald-50 hover:bg-emerald-100 text-[#1D725E]"
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{hasConfig ? (isExpanded ? "Đóng" : "Chọn") : "Thêm"}</span>
                  </button>
                </div>

                {/* Inline flat variant/option picker */}
                {isExpanded && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-100 pl-3 border-l-2 border-l-[#35977D]/60 space-y-3">
                    {item.priceMode === "variants" &&
                      activeVariants.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold text-slate-700 block">
                            Kích thước <span className="text-rose-500">*</span>
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {activeVariants.map((variant) => {
                              const selected = draftVariantId === variant.id;
                              return (
                                <button
                                  key={variant.id}
                                  type="button"
                                  onClick={() => setDraftVariantId(variant.id)}
                                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                    selected
                                      ? "border-[#1D725E] bg-emerald-50 text-[#1D725E]"
                                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                  }`}
                                >
                                  {variant.name} · {formatVnd(variant.priceVnd)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                    {activeOptions.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-slate-700 block">
                          Tùy chọn thêm
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {activeOptions.map((opt) => {
                            const checked = draftOptionIds.includes(opt.id);
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setDraftOptionIds((prev) =>
                                    prev.includes(opt.id)
                                      ? prev.filter((id) => id !== opt.id)
                                      : [...prev, opt.id],
                                  )
                                }
                                className={`h-8 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                  checked
                                    ? "border-[#1D725E] bg-emerald-50 text-[#1D725E] font-semibold"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                }`}
                              >
                                {opt.name}
                                {opt.priceDeltaVnd > 0
                                  ? ` (+${formatVnd(opt.priceDeltaVnd)})`
                                  : ""}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2 flex-wrap">
                      <Input
                        controlSize="sm"
                        value={draftLineNote}
                        onChange={(e) => setDraftLineNote(e.target.value)}
                        placeholder="Ghi chú món (vd: ít hành, ít đá)"
                        maxLength={200}
                        containerClassName="flex-1 min-w-[160px]"
                      />
                      <div className="h-9 inline-flex items-center gap-1 border border-slate-200 rounded-xl px-1 bg-white shrink-0">
                        <button
                          type="button"
                          onClick={() => setDraftQty((q) => Math.max(1, q - 1))}
                          aria-label="Giảm số lượng"
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-bold tabular-nums">
                          {draftQty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftQty((q) => Math.min(99, q + 1))
                          }
                          aria-label="Tăng số lượng"
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleConfirmConfiguredItem(item)}
                        className="h-9 px-3.5 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-semibold inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        Thêm vào phiếu
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 3. Sticky Footer: Draft lines & Submit */}
      <div className="p-4 sm:p-5 border-t border-slate-200/80 bg-slate-50/70 space-y-3 shrink-0">
        {lines.length > 0 && (
          <div className="max-h-36 overflow-y-auto divide-y divide-slate-200/70 pr-1">
            {lines.map((line) => (
              <div
                key={line.key}
                className="py-1.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 truncate">
                    {line.name}
                    {line.variantName ? ` (${line.variantName})` : ""}
                  </p>
                  {(line.optionNames.length > 0 || line.note) && (
                    <p className="text-[11px] text-slate-500 truncate">
                      {[line.optionNames.join(", "), line.note]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-semibold text-slate-700 tabular-nums mr-1">
                    {formatVnd(line.unitPriceVnd * line.quantity)}
                  </span>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => updateLineQuantity(line.key, -1)}
                    aria-label={`Giảm ${line.name}`}
                    className="w-6 h-6 rounded-md border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-5 text-center font-bold tabular-nums">
                    {line.quantity}
                  </span>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => updateLineQuantity(line.key, 1)}
                    aria-label={`Tăng ${line.name}`}
                    className="w-6 h-6 rounded-md border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => removeLine(line.key)}
                    aria-label={`Xóa ${line.name}`}
                    className="w-6 h-6 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {lines.length > 0 && (
          <Input
            controlSize="sm"
            value={orderNote}
            onChange={(e) => {
              invalidateRequestId();
              setOrderNote(e.target.value);
            }}
            disabled={isSubmitting}
            maxLength={500}
            placeholder="Ghi chú chung cho lượt gọi món (tùy chọn)"
            className="bg-white"
          />
        )}

        {submitError && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {submitError}
          </p>
        )}

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 block">
              Cộng thêm vào {table.label}
            </span>
            <span className="text-base font-bold text-slate-900 tabular-nums">
              {formatVnd(totalVnd)}
            </span>
          </div>

          <button
            type="button"
            disabled={lines.length === 0 || isSubmitting}
            onClick={() => void handleSubmitOrder()}
            className="h-11 px-4 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {isSubmitting
                ? "Đang gửi..."
                : totalItemCount > 0
                  ? fulfillmentMode === "kitchen"
                    ? `Gửi bếp (${totalItemCount} món)`
                    : `Ghi bill (${totalItemCount} món)`
                  : "Chọn món để thêm"}
            </span>
          </button>
        </div>
      </div>
    </Drawer>
  );
};
