import { AlertCircle, Coffee, Edit2, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import Image from "next/image";
import { getMenuItemPriceDisplay } from "../../../types/contracts/menu-variants";
import type React from "react";
import type { OwnerMenuItem } from "../../../../docs/contracts/types";
import type { CategoryItem, StatusFilter } from "./owner-menu-view-model";

const OwnerMenuSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 animate-pulse">
    {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
      <div
        key={i}
        className="bg-white rounded-2xl border border-[#E9ECEA] overflow-hidden flex flex-col"
      >
        <div className="h-36 sm:h-40 bg-[#F7F8F7] w-full" />
        <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="w-2/3 h-4 bg-[#E9ECEA] rounded" />
            <div className="w-full h-3 bg-[#F7F8F7] rounded" />
            <div className="w-1/2 h-3 bg-[#F7F8F7] rounded" />
            <div className="w-1/3 h-5 bg-[#E9ECEA] rounded mt-2" />
          </div>
          <div className="pt-2.5 border-t border-[#F2F4F2] flex items-center justify-between">
            <div className="w-20 h-8 bg-[#F7F8F7] rounded-xl" />
            <div className="w-16 h-8 bg-[#F7F8F7] rounded-xl" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

interface Props {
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
}: Props) {
  return (
    <div className="flex-1 flex flex-col gap-4">
      {isLoading && <OwnerMenuSkeleton />}

      {errorMessage && (
        <div className="p-8 text-center bg-[#FEF3F2] rounded-2xl border border-[#FECDCA]">
          <AlertCircle
            className="w-8 h-8 text-[#B42318] mx-auto mb-2"
            aria-hidden="true"
          />
          <p className="text-sm font-bold text-[#912018]">{errorMessage}</p>
          <button
            type="button"
            onClick={loadMenu}
            className="mt-3 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#B42318] text-white hover:bg-[#912018] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Thử tải lại</span>
          </button>
        </div>
      )}

      {!isLoading && !errorMessage && filteredItems.length === 0 && (
        <div className="p-10 text-center bg-white rounded-2xl border border-[#E9ECEA]">
          <Coffee
            className="w-8 h-8 text-[#A0A8A5] mx-auto mb-2"
            aria-hidden="true"
          />
          <p className="text-sm font-bold text-[#1D2522]">
            Không tìm thấy món ăn phù hợp
          </p>
          <p className="text-xs text-[#727B77] mt-1 max-w-sm mx-auto">
            Không có món nào khớp với danh mục hoặc từ khóa lọc hiện tại.
          </p>
          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategoryId("all");
                setStatusFilter("all");
              }}
              className="px-3 py-1.5 rounded-xl border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-xs font-semibold text-[#55605C] transition-colors"
            >
              Xóa tất cả bộ lọc
            </button>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-3.5 py-1.5 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thêm món mới</span>
            </button>
          </div>
        </div>
      )}

      {!isLoading && !errorMessage && filteredItems.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
          {filteredItems.map((item) => {
            const isItemMutating = mutatingItemId === item.id;
            const categoryName =
              categories.find((c) => c.id === item.categoryId)?.name ||
              "Chung";

            return (
              <div
                key={item.id}
                onClick={() => handleOpenEdit(item)}
                className="group bg-white rounded-2xl border border-[#E9ECEA] hover:border-[#35977D] hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col cursor-pointer relative"
              >
                {/* Ảnh món ăn & Badges */}
                <div className="relative w-full h-36 sm:h-40 bg-[#F7F8F7] overflow-hidden flex items-center justify-center shrink-0">
                  {item.imageUrl ? (
                    <Image
                      src={item.imageUrl}
                      alt={item.name}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                      unoptimized
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-[#A0A8A5] gap-1">
                      <Coffee
                        className="w-8 h-8 text-[#35977D]/60"
                        aria-hidden="true"
                      />
                      <span className="text-[10px] font-medium text-[#727B77]">
                        Chưa có ảnh
                      </span>
                    </div>
                  )}

                  {/* Huy hiệu danh mục & Trạng thái ẩn/hiện */}
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/95 backdrop-blur-xs text-[#55605C] border border-[#E9ECEA] shadow-2xs">
                      {categoryName}
                    </span>
                    {!item.active && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#1D2522]/85 text-white shadow-2xs">
                        Đã ẩn
                      </span>
                    )}
                  </div>
                </div>

                {/* Thông tin món ăn */}
                <div className="p-3.5 sm:p-4 flex flex-col flex-1 justify-between gap-3">
                  <div>
                    <h4
                      className="text-sm sm:text-base font-bold text-[#1D2522] group-hover:text-[#1D725E] transition-colors line-clamp-1"
                      title={item.name}
                    >
                      {item.name}
                    </h4>

                    <p className="text-xs text-[#727B77] line-clamp-2 mt-1 min-h-[32px]">
                      {item.description || "Chưa có mô tả cho món này."}
                    </p>

                    {(() => {
                      const priceInfo = getMenuItemPriceDisplay(item);
                      return (
                        <div className="flex items-center flex-wrap gap-2 mt-2">
                          <span
                            className={`text-sm sm:text-base font-bold ${
                              priceInfo.hasActiveVariants
                                ? "text-[#1D725E]"
                                : "text-[#B42318]"
                            }`}
                          >
                            {priceInfo.displayPrice}
                          </span>
                          {priceInfo.isVariants &&
                            priceInfo.hasActiveVariants && (
                              <span className="text-[10px] font-semibold text-[#1D725E] bg-[#E8F4F0] border border-[#C6E7DC] px-1.5 py-0.5 rounded">
                                {priceInfo.countActiveVariants} size
                              </span>
                            )}
                          {item.options && item.options.length > 0 && (
                            <span className="text-[10px] text-[#727B77] bg-[#F7F8F7] px-1.5 py-0.5 rounded border border-[#E9ECEA]">
                              +{item.options.length} tùy chọn
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Bộ điều khiển nhanh: Toggle còn hàng & Nút chỉnh sửa */}
                  <div className="pt-2.5 border-t border-[#F2F4F2] flex items-center justify-between gap-2">
                    {/* Nút toggle tình trạng còn hàng */}
                    <button
                      type="button"
                      disabled={isItemMutating}
                      onClick={(e) => handleToggleAvailable(item, e)}
                      className={`h-8 px-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
                        item.available
                          ? "bg-[#E8F4F0] text-[#1D725E] border-[#C6E7DC] hover:bg-[#D5EFE7]"
                          : "bg-[#FEF3F2] text-[#912018] border-[#FECDCA] hover:bg-[#FEE4E2]"
                      }`}
                      title="Bấm để đổi nhanh tình trạng còn / hết hàng"
                      aria-label={`Đổi tình trạng ${item.name}`}
                    >
                      {isItemMutating ? (
                        <Loader2 className="w-3 h-3 animate-spin text-[#1D725E]" />
                      ) : (
                        <span
                          className={`w-2 h-2 rounded-full ${
                            item.available ? "bg-[#1D725E]" : "bg-[#B42318]"
                          }`}
                        />
                      )}
                      <span>
                        {isItemMutating
                          ? "Đang lưu..."
                          : item.available
                            ? "Còn hàng"
                            : "Hết hàng"}
                      </span>
                    </button>

                    {/* Nhóm thao tác Sửa / Xóa */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(item);
                        }}
                        className="h-8 px-2.5 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] hover:text-[#1D725E] text-[#55605C] border border-[#E9ECEA] hover:border-[#C6E7DC] flex items-center gap-1 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                        aria-label={`Chỉnh sửa ${item.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sửa</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteItemError(null);
                          setItemToDelete(item);
                        }}
                        className="h-8 w-8 rounded-xl bg-[#F7F8F7] hover:bg-[#FEF3F2] text-[#727B77] hover:text-[#B42318] border border-[#E9ECEA] hover:border-[#FECDCA] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B42318]"
                        title={`Xóa món ${item.name}`}
                        aria-label={`Xóa món ${item.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
