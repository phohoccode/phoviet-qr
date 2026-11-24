"use client";

import React, { useMemo } from "react";
import {
  Search,
  X,
  List,
  LayoutGrid,
  Plus,
  FolderCog,
} from "lucide-react";
import type { OwnerMenuItem } from "../../../../docs/contracts/types";
import type { CategoryItem, StatusFilter } from "./owner-menu-view-model";

export interface OwnerMenuFiltersProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  setStatusFilter: (filter: StatusFilter) => void;
  statusFilter: StatusFilter;
  items: OwnerMenuItem[];
  setSelectedCategoryId: (id: string) => void;
  selectedCategoryId: string;
  categories: CategoryItem[];
  handleRequestDeleteCategory: (category: CategoryItem) => void;
  viewMode?: "table" | "grid";
  setViewMode?: (mode: "table" | "grid") => void;
  handleOpenCreate?: () => void;
  onOpenCategoryDialog?: () => void;
}

export function OwnerMenuFilters({
  searchQuery,
  setSearchQuery,
  setStatusFilter,
  statusFilter,
  items,
  setSelectedCategoryId,
  selectedCategoryId,
  categories,
  handleRequestDeleteCategory: _handleRequestDeleteCategory,
  viewMode = "table",
  setViewMode,
  handleOpenCreate,
  onOpenCategoryDialog,
}: OwnerMenuFiltersProps) {
  // 1. Tính toán danh sách đã lọc theo Category & Search để hiển thị số lượng chính xác trên từng tab trạng thái
  const baseFiltered = useMemo(() => {
    return items.filter((item) => {
      // Lọc danh mục
      if (selectedCategoryId !== "all" && item.categoryId !== selectedCategoryId) {
        return false;
      }
      // Lọc từ khóa
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchName = item.name.toLowerCase().includes(q);
        const matchDesc = item.description?.toLowerCase().includes(q);
        const catName = categories.find((c) => c.id === item.categoryId)?.name.toLowerCase();
        const matchCat = catName ? catName.includes(q) : false;
        if (!matchName && !matchDesc && !matchCat) return false;
      }
      return true;
    });
  }, [items, selectedCategoryId, searchQuery, categories]);

  const counts = useMemo(
    () => ({
      all: baseFiltered.length,
      available: baseFiltered.filter((i) => i.active && i.available).length,
      out_of_stock: baseFiltered.filter((i) => i.active && !i.available).length,
      hidden: baseFiltered.filter((i) => !i.active).length,
    }),
    [baseFiltered]
  );

  const statusTabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "Tất cả", count: counts.all },
    { key: "available", label: "Đang bán", count: counts.available },
    { key: "out_of_stock", label: "Hết hàng", count: counts.out_of_stock },
    { key: "hidden", label: "Đã ẩn", count: counts.hidden },
  ];

  return (
    <div className="w-full">
      {/* ========================================================== */}
      {/* 1. MOBILE TOP STICKY BLOCK (< lg)                          */}
      {/* ========================================================== */}
      <div className="lg:hidden bg-white pt-3 pb-2.5 border-b border-slate-200/80 shadow-none space-y-2.5 shrink-0">
        {/* Hàng 1: Tiêu đề gọn + Badge số món + Nút "+ Thêm món" */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight text-slate-900 leading-none">
              Thực đơn
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium leading-none tabular-nums">
              {items.length} món
            </span>
          </div>
          {handleOpenCreate && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#1B6B56] hover:bg-[#145343] active:scale-95 text-white text-xs font-semibold shadow-none transition-all"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Thêm món</span>
            </button>
          )}
        </div>

        {/* Hàng 2: Thanh tìm kiếm gọn kèm nút X xóa nhanh */}
        <div className="relative h-9">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên món hoặc mô tả..."
            className="w-full h-full pl-9 pr-8 rounded-xl bg-slate-100/90 border border-transparent focus:border-[#1B6B56] focus:bg-white text-base md:text-sm font-normal text-slate-900 placeholder:text-slate-400 outline-none transition-all shadow-none"
            aria-label="Tìm kiếm món ăn"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-all"
              title="Xóa từ khóa"
              aria-label="Xóa tìm kiếm"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Hàng 3: Segmented Filter Trạng thái (4 cột đều 100% kèm số lượng) */}
        <div className="grid grid-cols-4 p-1 bg-slate-100 rounded-xl text-[11px] font-semibold gap-0.5 h-9 items-center">
          {statusTabs.map((t) => {
            const isActive = statusFilter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`h-7 px-1 rounded-lg transition-all truncate text-center flex items-center justify-center gap-0.5 ${
                  isActive
                    ? "bg-white text-[#1B6B56] shadow-none font-bold"
                    : "text-slate-500 hover:text-slate-800 font-medium"
                }`}
              >
                <span>{t.label}</span>{" "}
                <span className={`tabular-nums ${isActive ? "text-[#1B6B56]" : "text-slate-400"}`}>
                  ({t.count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Hàng 4: Lọc Danh mục cuộn ngang + Nút "Danh mục" cố định bên phải */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none flex-1 min-w-0 py-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={`shrink-0 h-9 px-3 rounded-xl border text-xs font-medium transition-all ${
                selectedCategoryId === "all"
                  ? "bg-[#1B6B56] text-white border-[#1B6B56] shadow-none"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
              }`}
            >
              Tất cả
              <span className="sr-only">Tất cả danh mục</span>
            </button>
            {categories.map((cat) => {
              const isSelected = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`shrink-0 h-9 px-3 rounded-xl border text-xs font-medium transition-all ${
                    isSelected
                      ? "bg-[#1B6B56] text-white border-[#1B6B56] shadow-none"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          {onOpenCategoryDialog && (
            <button
              type="button"
              onClick={onOpenCategoryDialog}
              className="shrink-0 h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white hover:border-[#1B6B56] hover:text-[#1B6B56] active:scale-95 text-slate-700 text-xs font-semibold shadow-none transition-all"
            >
              <FolderCog className="w-4 h-4 text-[#1B6B56]" />
              <span>Danh mục</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================== */}
      {/* 2. DESKTOP TOOLBAR (1 DÒNG DUY NHẤT) (>= lg)               */}
      {/* ========================================================== */}
      <div className="hidden lg:flex flex-wrap items-center justify-between gap-3">
        {/* Trái: Ô tìm kiếm + Segmented Control lọc trạng thái */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          {/* Ô tìm kiếm */}
          <div className="relative w-64 h-10">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên món hoặc mô tả..."
              className="w-full h-full pl-9 pr-8 rounded-xl bg-slate-50 border border-slate-200/80 focus:border-[#1B6B56] focus:bg-white text-base md:text-sm font-normal text-slate-900 placeholder:text-slate-400 outline-none transition-all shadow-none"
              aria-label="Tìm kiếm món ăn"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-all"
                title="Xóa từ khóa"
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Segmented Control Trạng thái */}
          <div className="h-10 flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/60 text-xs font-semibold overflow-x-auto max-w-full">
            {statusTabs.map((t) => {
              const isActive = statusFilter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusFilter(t.key)}
                  className={`h-full px-3 rounded-lg whitespace-nowrap transition-all flex items-center gap-1 ${
                    isActive
                      ? "bg-white text-[#1B6B56] shadow-none font-bold"
                      : "text-slate-500 hover:text-slate-800 font-medium"
                  }`}
                >
                  <span>{t.label}</span>{" "}
                  <span
                    className={`tabular-nums ${isActive ? "text-[#1B6B56]" : "text-slate-400"}`}
                  >
                    ({t.count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Phải: Chuyển đổi Bảng / Lưới + Nút chính "+ Thêm món" */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Nút chuyển chế độ xem */}
          {setViewMode && (
            <div
              className="h-10 flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/60"
              title="Chuyển chế độ hiển thị"
            >
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`h-full px-2.5 rounded-lg transition-all flex items-center justify-center ${
                  viewMode === "table"
                    ? "bg-white text-[#1B6B56] shadow-none font-semibold"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                title="Chế độ Bảng (Data Table)"
                aria-label="Chế độ Bảng"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`h-full px-2.5 rounded-lg transition-all flex items-center justify-center ${
                  viewMode === "grid"
                    ? "bg-white text-[#1B6B56] shadow-none font-semibold"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                title="Chế độ Lưới (Grid View)"
                aria-label="Chế độ Lưới"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Nút Thêm món chính */}
          {handleOpenCreate && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="h-10 inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#1B6B56] hover:bg-[#145343] active:scale-[0.98] text-white text-xs font-semibold shadow-none transition-all"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Thêm món</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
