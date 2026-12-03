"use client";

import React, { useMemo } from "react";
import {
  Search,
  X,
  List,
  LayoutGrid,
  Plus,
  FolderCog,
  Pencil,
} from "lucide-react";
import type { OwnerMenuItem } from "@contracts";
import type { CategoryItem, StatusFilter } from "./owner-menu-view-model";
import { Badge, Input } from "@/components/ui";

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
  onEditSelectedCategory?: () => void;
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
  viewMode = "table",
  setViewMode,
  handleOpenCreate,
  onOpenCategoryDialog,
  onEditSelectedCategory,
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
    <div className="w-full shrink-0">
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
            <Badge variant="neutral" size="sm" className="tabular-nums">
              {items.length} món
            </Badge>
          </div>
          {handleOpenCreate && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#35977D] hover:bg-[#2B836B] active:scale-95 text-white text-xs font-semibold shadow-none transition-all"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Thêm món</span>
            </button>
          )}
        </div>

        {/* Hàng 2: Thanh tìm kiếm gọn kèm nút X xóa nhanh */}
        <Input
          type="text"
          controlSize="sm"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm theo tên món hoặc mô tả..."
          aria-label="Tìm kiếm món ăn"
          leftIcon={<Search className="w-4 h-4" aria-hidden="true" />}
          rightIcon={
            searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all"
                title="Xóa từ khóa"
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : undefined
          }
        />

        {/* Hàng 3: Segmented Filter Trạng thái (2x2 trên màn nhỏ, 4 cột >= 380px, nút cao 36px không cắt chữ) */}
        <div className="grid grid-cols-2 min-[380px]:grid-cols-4 p-1 bg-slate-100 rounded-xl text-[11px] font-semibold gap-1 min-w-0">
          {statusTabs.map((t) => {
            const isActive = statusFilter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`h-9 px-2 rounded-lg transition-all min-w-0 text-center flex items-center justify-center gap-1 whitespace-nowrap ${
                  isActive
                    ? "bg-white text-[#35977D] shadow-none font-bold"
                    : "text-slate-500 hover:text-slate-800 font-medium"
                }`}
              >
                <span>{t.label}</span>
                <span className={`tabular-nums shrink-0 ${isActive ? "text-[#35977D]" : "text-slate-400"}`}>
                  ({t.count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Hàng 4: Lọc Danh mục tự xuống dòng gọn gàng + Nút "Danh mục" */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex overflow-x-auto items-center gap-1.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={`shrink-0 h-9 px-3 rounded-xl border text-xs font-medium transition-all ${
                selectedCategoryId === "all"
                  ? "bg-[#35977D] text-white border-[#35977D] shadow-none"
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
                      ? "bg-[#35977D] text-white border-[#35977D] shadow-none"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {selectedCategoryId !== "all" && onEditSelectedCategory && (
              <button
                type="button"
                onClick={onEditSelectedCategory}
                aria-label="Sửa danh mục đang chọn"
                title="Sửa danh mục đang chọn"
                className="shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:border-[#35977D] hover:text-[#35977D] active:scale-95 text-slate-600 shadow-none transition-all"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {onOpenCategoryDialog && (
              <button
                type="button"
                onClick={onOpenCategoryDialog}
                className="shrink-0 h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white hover:border-[#35977D] hover:text-[#35977D] active:scale-95 text-slate-700 text-xs font-semibold shadow-none transition-all"
              >
                <FolderCog className="w-4 h-4 text-[#35977D]" />
                <span>Danh mục</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================== */}
      {/* 2. DESKTOP TOOLBAR (1 DÒNG DUY NHẤT) (>= lg)               */}
      {/* ========================================================== */}
      <div className="hidden lg:flex flex-wrap items-center justify-between gap-3">
        {/* Trái: Ô tìm kiếm + Segmented Control lọc trạng thái */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          {/* Ô tìm kiếm */}
          <Input
            type="text"
            controlSize="md"
            containerClassName="w-64"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên món hoặc mô tả..."
            aria-label="Tìm kiếm món ăn"
            leftIcon={<Search className="w-4 h-4" aria-hidden="true" />}
            rightIcon={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all"
                  title="Xóa từ khóa"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : undefined
            }
          />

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
                      ? "bg-white text-[#35977D] shadow-none font-bold"
                      : "text-slate-500 hover:text-slate-800 font-medium"
                  }`}
                >
                  <span>{t.label}</span>{" "}
                  <span
                    className={`tabular-nums ${isActive ? "text-[#35977D]" : "text-slate-400"}`}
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
                    ? "bg-white text-[#35977D] shadow-none font-semibold"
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
                    ? "bg-white text-[#35977D] shadow-none font-semibold"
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
              className="h-10 inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.98] text-white text-xs font-semibold shadow-none transition-all"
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
