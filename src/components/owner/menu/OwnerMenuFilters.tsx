import { Search, Trash2, X } from "lucide-react";
import type { OwnerMenuItem } from "../../../../docs/contracts/types";
import type { CategoryItem, StatusFilter } from "./owner-menu-view-model";

interface Props {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  setStatusFilter: (filter: StatusFilter) => void;
  statusFilter: StatusFilter;
  items: OwnerMenuItem[];
  setSelectedCategoryId: (id: string) => void;
  selectedCategoryId: string;
  categories: CategoryItem[];
  handleRequestDeleteCategory: (category: CategoryItem) => void;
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
  handleRequestDeleteCategory,
}: Props) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        {/* Thanh tìm kiếm */}
        <div className="relative flex-1 max-w-sm">
          <Search
            className="w-3.5 h-3.5 text-[#A0A8A5] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên món hoặc mô tả..."
            className="w-full h-8 pl-8 pr-7 bg-[#F7F8F7] border border-[#E9ECEA] rounded-lg text-xs text-[#1D2522] placeholder:text-[#A0A8A5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#35977D] transition-all"
            aria-label="Tìm kiếm món ăn"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="w-5 h-5 absolute right-1.5 top-1/2 -translate-y-1/2 text-[#727B77] hover:text-[#1D2522] flex items-center justify-center rounded"
              aria-label="Xóa tìm kiếm"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Bộ lọc trạng thái món */}
        <div className="flex items-center gap-0.5 bg-[#F7F8F7] p-1 rounded-lg border border-[#E9ECEA] overflow-x-auto scrollbar-none shrink-0">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-colors ${
              statusFilter === "all"
                ? "bg-white text-[#1D725E] shadow-2xs"
                : "text-[#727B77] hover:text-[#1D2522]"
            }`}
          >
            Tất cả ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("available")}
            className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-colors ${
              statusFilter === "available"
                ? "bg-white text-[#1D725E] shadow-2xs"
                : "text-[#727B77] hover:text-[#1D2522]"
            }`}
          >
            Đang bán
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("out_of_stock")}
            className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-colors ${
              statusFilter === "out_of_stock"
                ? "bg-white text-[#B42318] shadow-2xs"
                : "text-[#727B77] hover:text-[#1D2522]"
            }`}
          >
            Hết hàng
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("hidden")}
            className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-colors ${
              statusFilter === "hidden"
                ? "bg-white text-[#55605C] shadow-2xs"
                : "text-[#727B77] hover:text-[#1D2522]"
            }`}
          >
            Đã ẩn
          </button>
        </div>
      </div>

      {/* Dải pill danh mục cuộn ngang */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setSelectedCategoryId("all")}
          className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
            selectedCategoryId === "all"
              ? "bg-[#1D725E] text-white"
              : "bg-white border border-[#E9ECEA] text-[#55605C] hover:bg-[#F7F8F7]"
          }`}
        >
          Tất cả danh mục
        </button>
        {categories.map((cat) => {
          const isSelected = selectedCategoryId === cat.id;
          return (
            <div
              key={cat.id}
              className={`inline-flex items-center rounded-full text-xs font-semibold whitespace-nowrap transition-colors border ${
                isSelected
                  ? "bg-[#1D725E] text-white border-[#1D725E]"
                  : "bg-white border border-[#E9ECEA] text-[#55605C] hover:bg-[#F7F8F7]"
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className="pl-3 pr-1 py-1 flex items-center gap-1 focus:outline-none"
              >
                <span>{cat.name}</span>
                {!cat.active && (
                  <span
                    className="text-[10px] text-[#FDA29B] font-medium"
                    title="Đang ẩn"
                  >
                    (Ẩn)
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRequestDeleteCategory(cat);
                }}
                title={`Xóa danh mục ${cat.name}`}
                aria-label={`Xóa danh mục ${cat.name}`}
                className={`pr-2.5 pl-1 py-1 transition-colors flex items-center justify-center rounded-r-full focus:outline-none ${
                  isSelected
                    ? "text-white/70 hover:text-white hover:bg-black/10"
                    : "text-[#727B77] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                }`}
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          );
        })}
        {categories.length === 0 && (
          <span className="text-xs text-[#727B77] italic ml-1">
            Chưa có danh mục nào.
          </span>
        )}
      </div>
    </div>
  );
}
