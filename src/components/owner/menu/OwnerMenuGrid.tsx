"use client";

import React from "react";
import Image from "next/image";
import {
  AlertCircle,
  Coffee,
  Edit2,
  Loader2,
  Plus,
  RefreshCw,
  SearchX,
  Trash2,
} from "lucide-react";
import { getMenuItemPriceDisplay } from "../../../types/contracts/menu-variants";
import { isOptimizableImageUrl } from "@/lib/format/image-url";
import type { OwnerMenuItem } from "../../../../docs/contracts/types";
import type { CategoryItem, StatusFilter } from "./owner-menu-view-model";
import { Badge } from "@/components/ui";

const OwnerMenuSkeleton: React.FC = () => (
  <div className="space-y-4 animate-pulse">
    {/* Skeleton Mobile List */}
    <div className="lg:hidden space-y-2">
      {[1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200/80 p-2.5 flex items-center gap-3 bg-white"
        >
          <div className="w-16 h-16 rounded-xl bg-slate-100 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="w-2/3 h-4 bg-slate-100 rounded" />
            <div className="w-1/3 h-3 bg-slate-100 rounded" />
            <div className="w-1/4 h-4 bg-slate-100 rounded" />
          </div>
          <div className="w-10 h-6 bg-slate-100 rounded-full shrink-0" />
        </div>
      ))}
    </div>

    {/* Skeleton Desktop Table */}
    <div className="hidden lg:block bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="flex items-center justify-between py-2.5 border-b border-slate-100">
          <div className="flex items-center gap-3 w-1/3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="w-3/4 h-4 bg-slate-100 rounded" />
              <div className="w-1/2 h-3 bg-slate-100 rounded" />
            </div>
          </div>
          <div className="w-20 h-6 bg-slate-100 rounded-full" />
          <div className="w-24 h-5 bg-slate-100 rounded" />
          <div className="w-28 h-6 bg-slate-100 rounded-full" />
          <div className="w-20 h-8 bg-slate-100 rounded-lg" />
        </div>
      ))}
    </div>
  </div>
);

export interface OwnerMenuGridProps {
  isLoading: boolean;
  errorMessage: string | null;
  loadMenu: () => Promise<void>;
  filteredItems: OwnerMenuItem[];
  setSearchQuery: (query: string) => void;
  setSelectedCategoryId: (id: string) => void;
  setStatusFilter: (filter: StatusFilter) => void;
  handleOpenCreate: () => void;
  mutatingItemId: string | null;
  categories: CategoryItem[];
  handleOpenEdit: (item: OwnerMenuItem) => void;
  handleToggleAvailable: (item: OwnerMenuItem, event: React.MouseEvent<HTMLButtonElement>) => Promise<void>;
  setDeleteItemError: (error: string | null) => void;
  setItemToDelete: (item: OwnerMenuItem) => void;
  viewMode?: "table" | "grid";
  totalCount?: number;
}

export function OwnerMenuGrid({
  isLoading,
  errorMessage,
  loadMenu,
  filteredItems,
  setSearchQuery,
  setSelectedCategoryId,
  setStatusFilter,
  handleOpenCreate,
  mutatingItemId,
  categories,
  handleOpenEdit,
  handleToggleAvailable,
  setDeleteItemError,
  setItemToDelete,
  viewMode = "table",
  totalCount,
}: OwnerMenuGridProps) {
  if (isLoading) {
    return <OwnerMenuSkeleton />;
  }

  if (errorMessage) {
    return (
      <div className="p-8 text-center bg-rose-50 rounded-2xl border border-rose-200">
        <AlertCircle
          className="w-8 h-8 text-rose-600 mx-auto mb-2"
          aria-hidden="true"
        />
        <p className="text-sm font-bold text-rose-900">{errorMessage}</p>
        <button
          type="button"
          onClick={loadMenu}
          className="mt-3 h-10 px-4 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 inline-flex items-center gap-2 transition-all shadow-none"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Thử tải lại</span>
        </button>
      </div>
    );
  }

  // Trạng thái trống: không tìm thấy món ăn nào
  if (filteredItems.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-10 sm:p-14 text-center shadow-none">
        <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3.5">
          <SearchX className="w-7 h-7" aria-hidden="true" />
        </div>
        <h3 className="text-sm font-bold text-slate-800">
          Không tìm thấy món ăn nào
        </h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
          Thử thay đổi từ khóa tìm kiếm, chọn danh mục khác hoặc thêm món mới vào thực đơn.
        </p>
        <div className="mt-4 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedCategoryId("all");
              setStatusFilter("all");
            }}
            className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
          >
            Xóa tất cả bộ lọc
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="h-10 inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#35977D] hover:bg-[#2B836B] text-white text-xs font-semibold shadow-none transition-all"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            <span>Thêm món mới</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* ========================================================== */}
      {/* 1. MOBILE COMPACT HORIZONTAL LIST VIEW (< lg)              */}
      {/* ========================================================== */}
      <div className="lg:hidden flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-x-none custom-scrollbar space-y-2 pr-0.5 pb-2">
        {filteredItems.map((item) => {
          const isItemMutating = mutatingItemId === item.id;
          const categoryName =
            categories.find((c) => c.id === item.categoryId)?.name || "Chưa phân loại";
          const priceInfo = getMenuItemPriceDisplay(item);
          const isActive = item.active && item.available;
          const isOut = item.active && !item.available;
          const isHidden = !item.active;

          const rowOpacity = isHidden ? "opacity-65 bg-slate-50/70" : "bg-white";
          const switchTrack = isActive ? "bg-[#35977D]" : "bg-slate-300";
          const switchThumb = isActive ? "translate-x-4" : "translate-x-0";
          const switchLabel = isActive ? "Còn" : isHidden ? "Ẩn" : "Hết";
          const switchLabelColor = isActive
            ? "text-[#35977D]"
            : isOut
            ? "text-rose-600"
            : "text-slate-400";

          return (
            <div
              key={item.id}
              onClick={() => handleOpenEdit(item)}
              className={`cursor-pointer rounded-xl border border-slate-200/80 p-2.5 flex items-center gap-3 shadow-none hover:border-slate-300 active:scale-[0.995] transition-all ${rowOpacity}`}
            >
              {/* Trái: Ảnh thumbnail 64x64px bo góc */}
              <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-100 flex items-center justify-center">
                {item.imageUrl ? (
                  <Image
                    src={item.imageUrl}
                    alt={item.name}
                    width={64}
                    height={64}
                    sizes="64px"
                    loading="lazy"
                    unoptimized={!isOptimizableImageUrl(item.imageUrl)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 bg-slate-50 w-full h-full">
                    <Coffee className="w-6 h-6 text-[#35977D]/50" />
                  </div>
                )}

                {/* Badge đè nếu hết hoặc ẩn */}
                {isOut && (
                  <div className="absolute inset-0 bg-slate-900/55 flex items-center justify-center">
                    <Badge variant="error" size="xs">
                      Hết
                    </Badge>
                  </div>
                )}
                {isHidden && (
                  <div className="absolute inset-0 bg-slate-900/55 flex items-center justify-center">
                    <Badge variant="neutral" size="xs">
                      Ẩn
                    </Badge>
                  </div>
                )}
              </div>

              {/* Giữa: Tên món + Danh mục + Giá bán */}
              <div className="flex-1 min-w-0 py-0.5">
                <h3 className="text-sm font-semibold text-slate-900 leading-snug truncate">
                  {item.name}
                </h3>
                <Badge variant="neutral" size="xs" className="mt-1 max-w-full">
                  <span className="truncate">{categoryName}</span>
                </Badge>
                <p className="text-sm font-bold text-[#35977D] tabular-nums leading-tight mt-1">
                  {priceInfo.displayPrice}
                </p>
              </div>

              {/* Phải: Công tắc gạt 1 chạm bật/tắt còn hàng */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex flex-col items-center justify-center pl-1.5 pr-0.5 shrink-0"
                title="Chạm để bật/tắt trạng thái còn hàng"
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={isActive}
                  disabled={isItemMutating}
                  onClick={(e) => handleToggleAvailable(item, e)}
                  className={`inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none ${switchTrack}`}
                  aria-label={`Đổi tình trạng ${item.name}`}
                >
                  {isItemMutating ? (
                    <Loader2 className="w-3 h-3 animate-spin mx-auto text-white" />
                  ) : (
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform ${switchThumb}`}
                    />
                  )}
                </button>
                <span className={`text-[11px] font-medium mt-1 leading-none ${switchLabelColor}`}>
                  {switchLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ========================================================== */}
      {/* 2. DESKTOP VIEW (DATA TABLE HOẶC GRID) (>= lg)            */}
      {/* ========================================================== */}
      <div className="hidden lg:flex lg:flex-col flex-1 min-h-0 overflow-hidden">
        {viewMode === "table" ? (
          /* DATA TABLE VIEW (Flat UI: 1 lớp bề mặt, không đổ bóng) */
          <div className="bg-white rounded-xl border border-slate-200/75 shadow-none overflow-hidden flex flex-col max-h-full">
            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50">
                  <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-5 pr-3 bg-slate-50 shadow-[inset_0_-1px_0_0_rgba(226,232,240,0.8)]">Món ăn</th>
                    <th className="py-3 px-3 bg-slate-50 shadow-[inset_0_-1px_0_0_rgba(226,232,240,0.8)]">Danh mục</th>
                    <th className="py-3 px-3 text-right bg-slate-50 shadow-[inset_0_-1px_0_0_rgba(226,232,240,0.8)]">Giá bán</th>
                    <th className="py-3 px-4 bg-slate-50 shadow-[inset_0_-1px_0_0_rgba(226,232,240,0.8)]">Trạng thái</th>
                    <th className="py-3 pl-3 pr-5 text-right bg-slate-50 shadow-[inset_0_-1px_0_0_rgba(226,232,240,0.8)]">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.map((item) => {
                    const isItemMutating = mutatingItemId === item.id;
                    const categoryName =
                      categories.find((c) => c.id === item.categoryId)?.name ||
                      "Chưa phân loại";
                    const priceInfo = getMenuItemPriceDisplay(item);
                    const isActive = item.active && item.available;
                    const isHidden = !item.active;
                    const hasDesc = Boolean(item.description && item.description.trim().length > 0);

                    const switchTrack = isActive ? "bg-[#35977D]" : "bg-slate-300";
                    const switchThumb = isActive ? "translate-x-4" : "translate-x-0";

                    const statusLabelHtml = isActive ? (
                      <span className="text-xs font-semibold text-[#35977D]">Còn hàng</span>
                    ) : isHidden ? (
                      <Badge variant="neutral" size="xs">
                        Đã ẩn
                      </Badge>
                    ) : (
                      <span className="text-xs font-semibold text-amber-700">Hết hàng</span>
                    );

                    return (
                      <tr
                        key={item.id}
                        className={`group hover:bg-slate-50/90 transition-colors ${
                          isHidden ? "bg-slate-50/40" : ""
                        }`}
                      >
                        {/* 1. Món ăn */}
                        <td className="py-3 pl-5 pr-3">
                          <div className="flex items-center gap-3.5 min-w-[220px]">
                            <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/70 shrink-0 flex items-center justify-center">
                              {item.imageUrl ? (
                                <Image
                                  src={item.imageUrl}
                                  alt={item.name}
                                  width={44}
                                  height={44}
                                  sizes="44px"
                                  loading="lazy"
                                  unoptimized={!isOptimizableImageUrl(item.imageUrl)}
                                  className={`w-full h-full object-cover ${
                                    isHidden ? "opacity-60 grayscale-[40%]" : ""
                                  }`}
                                />
                              ) : (
                                <Coffee className="w-5 h-5 text-emerald-600/40" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p
                                className={`text-sm font-bold text-slate-900 leading-snug truncate ${
                                  isHidden ? "text-slate-500" : ""
                                }`}
                              >
                                {item.name}
                              </p>
                              {hasDesc && (
                                <p className="text-xs text-slate-400 truncate max-w-[340px] mt-0.5">
                                  {item.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 2. Danh mục */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Badge variant="neutral" size="sm">
                            {categoryName}
                          </Badge>
                        </td>

                        {/* 3. Giá bán */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <span className="text-sm font-bold text-slate-900 tabular-nums">
                            {priceInfo.displayPrice}
                          </span>
                        </td>

                        {/* 4. Trạng thái (Toggle Switch) */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isActive}
                              disabled={isItemMutating}
                              onClick={(e) => handleToggleAvailable(item, e)}
                              title={
                                isActive ? "Bấm để báo hết hàng" : "Bấm để mở bán lại"
                              }
                              aria-label={`Đổi tình trạng ${item.name}`}
                              className={`inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none ${switchTrack}`}
                            >
                              {isItemMutating ? (
                                <Loader2 className="w-3 h-3 animate-spin mx-auto text-white" />
                              ) : (
                                <span
                                  className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform ${switchThumb}`}
                                />
                              )}
                            </button>
                            {statusLabelHtml}
                          </div>
                        </td>

                        {/* 5. Thao tác */}
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/70 border-0 text-slate-800 text-xs font-medium transition-all"
                              aria-label={`Chỉnh sửa ${item.name}`}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteItemError(null);
                                setItemToDelete(item);
                              }}
                              title={`Xóa món ${item.name}`}
                              aria-label={`Xóa món ${item.name}`}
                              className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Chân bảng */}
            <div className="shrink-0 px-5 py-3 bg-slate-50/60 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>
                Đang hiển thị{" "}
                <strong className="text-slate-800">{filteredItems.length}</strong>
                {totalCount !== undefined ? ` / ${totalCount}` : ""} món ăn
              </span>
              <span className="hidden sm:inline text-[11px] text-slate-400">
                Mẹo: Gạt công tắc để bật/tắt trạng thái còn hàng tức thì
              </span>
            </div>
          </div>
        ) : (
          /* GRID VIEW */
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1 pb-2">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredItems.map((item) => {
              const isItemMutating = mutatingItemId === item.id;
              const categoryName =
                categories.find((c) => c.id === item.categoryId)?.name ||
                "Chưa phân loại";
              const priceInfo = getMenuItemPriceDisplay(item);
              const isActive = item.active && item.available;
              const isHidden = !item.active;
              const hasDesc = Boolean(item.description && item.description.trim().length > 0);

              const switchTrack = isActive ? "bg-[#35977D]" : "bg-slate-300";
              const switchThumb = isActive ? "translate-x-4" : "translate-x-0";

              const badgeHtml = isActive ? (
                <span className="text-[11px] font-semibold text-[#35977D]">Còn hàng</span>
              ) : isHidden ? (
                <Badge variant="neutral" size="xs">
                  Đã ẩn
                </Badge>
              ) : (
                <span className="text-[11px] font-semibold text-amber-700">Hết hàng</span>
              );

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border border-slate-200/80 p-4 shadow-none hover:border-slate-300 transition-all flex flex-col justify-between gap-3.5 ${
                    isHidden ? "opacity-75" : ""
                  }`}
                >
                  {/* Phần trên: Ảnh + Tên + Giá */}
                  <div className="flex items-start gap-3">
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/70 shrink-0 relative flex items-center justify-center">
                      {item.imageUrl ? (
                        <Image
                          src={item.imageUrl}
                          alt={item.name}
                          width={64}
                          height={64}
                          sizes="64px"
                          loading="lazy"
                          unoptimized={!isOptimizableImageUrl(item.imageUrl)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Coffee className="w-6 h-6 text-[#35977D]/50" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 leading-snug truncate">
                        {item.name}
                      </h3>
                      <Badge variant="neutral" size="xs" className="mt-1">
                        {categoryName}
                      </Badge>
                      <p className="text-sm font-bold text-[#35977D] tabular-nums mt-1">
                        {priceInfo.displayPrice}
                      </p>
                    </div>
                  </div>

                  {hasDesc && (
                    <p className="text-xs text-slate-500 line-clamp-1">
                      {item.description}
                    </p>
                  )}

                  {/* Phần dưới: Toggle Switch + Nút Sửa / Xóa */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isActive}
                        disabled={isItemMutating}
                        onClick={(e) => handleToggleAvailable(item, e)}
                        className={`inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none ${switchTrack}`}
                        aria-label={`Đổi tình trạng ${item.name}`}
                      >
                        {isItemMutating ? (
                          <Loader2 className="w-3 h-3 animate-spin mx-auto text-white" />
                        ) : (
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform ${switchThumb}`}
                          />
                        )}
                      </button>
                      {badgeHtml}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="h-8 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white hover:border-[#35977D] hover:text-[#35977D] text-slate-700 text-xs font-medium transition-all"
                        aria-label={`Chỉnh sửa ${item.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteItemError(null);
                          setItemToDelete(item);
                        }}
                        title={`Xóa món ${item.name}`}
                        aria-label={`Xóa món ${item.name}`}
                        className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
