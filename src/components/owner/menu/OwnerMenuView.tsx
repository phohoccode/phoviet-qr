"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Trash2,
  FolderPlus,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import type { OwnerMenuItem } from "../../../../docs/contracts/types";
import { OwnerMenuItemForm } from "./OwnerMenuItemForm";
import { OwnerCategoryDialog } from "./OwnerCategoryDialog";

import {
  filterOwnerMenuItems,
  type CategoryItem,
  type StatusFilter,
} from "./owner-menu-view-model";
import { useOwnerMenuData } from "./use-owner-menu-data";
import { useOwnerMenuCommands } from "./use-owner-menu-commands";
import { OwnerMenuFilters } from "./OwnerMenuFilters";
import { OwnerMenuGrid } from "./OwnerMenuGrid";
import { useScrollLock } from "@/hooks/use-scroll-lock";

export interface OwnerMenuViewProps {
  onDeleteCategory?: (categoryId: string) => Promise<boolean | void>;
  onDeleteMenuItem?: (itemId: string) => Promise<boolean | void>;
  onUploadImage?: (file: File) => Promise<{ url: string }>;
}

/**
 * Skeleton nạp danh sách món dạng grid
 */

/**
 * OwnerMenuView — Giao diện chính tab Thực đơn trong Dashboard Chủ quán (P2-G02).
 * Hỗ trợ bố cục 65/35 trên Desktop và 1 cột trên Mobile/Tablet.
 */
export const OwnerMenuView: React.FC<OwnerMenuViewProps> = ({
  onDeleteCategory,
  onDeleteMenuItem,
  onUploadImage,
}) => {
  // Menu data states
  const {
    categories,
    setCategories,
    items,
    setItems,
    isLoading,
    errorMessage,
    loadMenu,
  } = useOwnerMenuData();

  // Filter states
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // Editor states
  const [selectedItemForEdit, setSelectedItemForEdit] =
    useState<OwnerMenuItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] =
    useState<boolean>(false);

  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // Bộ lọc dữ liệu món ăn

  // Thao tác Bật / Tắt nhanh tình trạng còn hàng (available) — chỉ đổi switch sau khi server xác nhận thành công
  // Mở form thêm món mới
  const filteredItems = useMemo(
    () =>
      filterOwnerMenuItems(
        items,
        selectedCategoryId,
        statusFilter,
        searchQuery,
      ),
    [items, selectedCategoryId, statusFilter, searchQuery],
  );
  const {
    mutatingItemId,
    categoryToDelete,
    setCategoryToDelete,
    isDeletingCategory,
    deleteCategoryError,
    itemToDelete,
    setItemToDelete,
    isDeletingItem,
    deleteItemError,
    setDeleteItemError,
    handleRequestDeleteCategory,
    handleConfirmDeleteCategory,
    handleConfirmDeleteItem,
    handleToggleAvailable,
  } = useOwnerMenuCommands({
    items,
    setItems,
    setCategories,
    selectedCategoryId,
    setSelectedCategoryId,
    setNotification,
    loadMenu,
    onDeleteCategory,
    onDeleteMenuItem,
  });

  useScrollLock(Boolean(categoryToDelete || itemToDelete));

  const handleOpenCreate = () => {
    setSelectedItemForEdit(null);
    setIsFormOpen(true);
  };

  // Mở form chỉnh sửa món
  const handleOpenEdit = (item: OwnerMenuItem) => {
    setSelectedItemForEdit(item);
    setIsFormOpen(true);
  };

  // Callback sau khi lưu món thành công
  const handleItemSaved = (savedItem: OwnerMenuItem) => {
    // A replay can return an older committed response. Reopen from the latest read.
    void loadMenu();
    setSelectedItemForEdit(null);
    setIsFormOpen(false);
    setNotification({
      type: "success",
      message: `Đã lưu món "${savedItem.name}" thành công!`,
    });
  };

  // Callback sau khi thêm danh mục mới
  const handleCategoryCreated = (newCat: CategoryItem) => {
    setCategories((prev) => [...prev, newCat]);
    setSelectedCategoryId(newCat.id);
    setNotification({
      type: "success",
      message: `Đã thêm danh mục "${newCat.name}"!`,
    });
  };

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* 1. Header Thực đơn & Nút hành động */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#E9ECEA]">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-[#1D2522]">
              Quản lý Thực đơn
            </h2>
          </div>
          <p className="text-xs text-[#727B77] mt-0.5">
            Cập nhật món ăn, điều chỉnh giá và bật/tắt nhanh tình trạng còn
            hàng.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setIsCategoryDialogOpen(true)}
            className="flex-1 sm:flex-initial h-9 px-3 rounded-lg border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-[#1D2522] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
          >
            <FolderPlus
              className="w-3.5 h-3.5 text-[#35977D]"
              aria-hidden="true"
            />
            <span>Thêm danh mục</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="flex-1 sm:flex-initial h-9 px-3.5 rounded-lg bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm món</span>
          </button>
        </div>
      </div>

      {/* Thông báo thao tác nhanh */}
      {notification && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 animate-in fade-in duration-200 ${
            notification.type === "success"
              ? "bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC]"
              : "bg-[#FEF3F2] text-[#912018] border border-[#FECDCA]"
          }`}
          role="status"
        >
          {notification.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* 2. Thanh tìm kiếm & Bộ lọc danh mục / trạng thái */}
      <OwnerMenuFilters
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        setStatusFilter={setStatusFilter}
        statusFilter={statusFilter}
        items={items}
        setSelectedCategoryId={setSelectedCategoryId}
        selectedCategoryId={selectedCategoryId}
        categories={categories}
        handleRequestDeleteCategory={handleRequestDeleteCategory}
      />

      {/* 3. Bố cục chính: Danh sách món dạng Grid đáp ứng */}
      <OwnerMenuGrid
        isLoading={isLoading}
        errorMessage={errorMessage}
        loadMenu={loadMenu}
        filteredItems={filteredItems}
        setSearchQuery={setSearchQuery}
        setSelectedCategoryId={setSelectedCategoryId}
        setStatusFilter={setStatusFilter}
        handleOpenCreate={handleOpenCreate}
        mutatingItemId={mutatingItemId}
        categories={categories}
        handleOpenEdit={handleOpenEdit}
        handleToggleAvailable={handleToggleAvailable}
        setDeleteItemError={setDeleteItemError}
        setItemToDelete={setItemToDelete}
      />

      {/* Dialog Thêm / Chỉnh sửa món ăn (Dùng chung cho toàn bộ thiết bị) */}
      {isFormOpen && (
        <OwnerMenuItemForm
          key={selectedItemForEdit ? selectedItemForEdit.id : "create-new"}
          item={selectedItemForEdit}
          categories={categories}
          isOpen={isFormOpen}
          isSidePanel={false}
          onClose={() => {
            setIsFormOpen(false);
            setSelectedItemForEdit(null);
          }}
          onSaved={handleItemSaved}
          onUploadImage={onUploadImage}
        />
      )}

      {/* Dialog Thêm danh mục */}
      <OwnerCategoryDialog
        isOpen={isCategoryDialogOpen}
        onClose={() => setIsCategoryDialogOpen(false)}
        onCategoryCreated={handleCategoryCreated}
        existingCategoriesCount={categories.length}
      />

      {/* AlertDialog: Xác nhận Xóa danh mục (Giao diện B - HF01) */}
      {categoryToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-dialog-backdrop-in overflow-y-auto"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-category-title"
          aria-describedby="delete-category-desc"
        >
          <div
            className="fixed inset-0 -z-10"
            onClick={() => !isDeletingCategory && setCategoryToDelete(null)}
            aria-hidden="true"
          />
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E9ECEA] shadow-xl p-5 sm:p-6 space-y-4 animate-dialog-card-in my-auto max-h-[calc(100dvh-1.5rem)]">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  categoryToDelete.itemCount > 0
                    ? "bg-[#FEF6EE] border border-[#F9DBAF]"
                    : "bg-[#FEF3F2] border border-[#FECDCA]"
                }`}
              >
                {categoryToDelete.itemCount > 0 ? (
                  <AlertCircle
                    className="w-5 h-5 text-[#B54708]"
                    aria-hidden="true"
                  />
                ) : (
                  <Trash2
                    className="w-5 h-5 text-[#B42318]"
                    aria-hidden="true"
                  />
                )}
              </div>
              <div>
                <h3
                  id="delete-category-title"
                  className="text-base font-bold text-[#1D2522]"
                >
                  {categoryToDelete.itemCount > 0
                    ? `Không thể xóa danh mục "${categoryToDelete.category.name}"`
                    : `Xóa danh mục "${categoryToDelete.category.name}"?`}
                </h3>
                <p className="text-xs text-[#727B77]">
                  Quản lý cấu trúc thực đơn
                </p>
              </div>
            </div>

            <div
              id="delete-category-desc"
              className="space-y-2 text-xs text-[#55605C] bg-[#F7F8F7] p-3 rounded-xl border border-[#E9ECEA]"
            >
              {categoryToDelete.itemCount > 0 ? (
                <p className="text-[#B54708] font-medium">
                  Danh mục vẫn chứa {categoryToDelete.itemCount} món. Hãy chuyển
                  hoặc xóa các món trước.
                </p>
              ) : (
                <p>
                  Danh mục này hiện không chứa món ăn nào. Khi xóa, danh mục sẽ
                  biến mất khỏi bộ lọc và thực đơn của khách hàng.
                </p>
              )}
            </div>

            {deleteCategoryError && (
              <div className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2 text-xs text-[#912018]">
                <AlertCircle
                  className="w-4 h-4 text-[#B42318] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{deleteCategoryError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              {categoryToDelete.itemCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setCategoryToDelete(null)}
                  className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#1D725E] text-white hover:bg-[#165B4B] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1D725E]"
                >
                  Đã hiểu
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isDeletingCategory}
                    onClick={() => setCategoryToDelete(null)}
                    className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#F1F3F2] hover:bg-[#E9ECEA] text-[#55605C] transition-colors focus:outline-none focus:ring-2 focus:ring-[#35977D]"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingCategory}
                    onClick={handleConfirmDeleteCategory}
                    className="h-9 px-4 rounded-lg text-xs font-semibold bg-[#B42318] hover:bg-[#912018] text-white flex items-center gap-1.5 transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#B42318] disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isDeletingCategory ? (
                      <>
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        <span>Đang xóa...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Xóa danh mục</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AlertDialog: Xác nhận Xóa món ăn (Giao diện C - HF01) */}
      {itemToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-dialog-backdrop-in overflow-y-auto"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-item-title"
          aria-describedby="delete-item-desc"
        >
          <div
            className="fixed inset-0 -z-10"
            onClick={() => !isDeletingItem && setItemToDelete(null)}
            aria-hidden="true"
          />
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E9ECEA] shadow-xl p-5 sm:p-6 space-y-4 animate-dialog-card-in my-auto max-h-[calc(100dvh-1.5rem)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-[#B42318]" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="delete-item-title"
                  className="text-base font-bold text-[#1D2522]"
                >
                  Xóa món “{itemToDelete.name}”?
                </h3>
                <p className="text-xs text-[#727B77]">
                  Gỡ món khỏi thực đơn của quán
                </p>
              </div>
            </div>

            <div
              id="delete-item-desc"
              className="space-y-2 text-xs text-[#55605C] bg-[#F7F8F7] p-3 rounded-xl border border-[#E9ECEA]"
            >
              <p>
                Món ăn này sẽ biến mất khỏi thực đơn dành cho khách hàng. Khách
                quét mã QR sẽ không thể nhìn thấy hoặc gọi món này nữa.
              </p>
              <p className="text-[11px] text-[#727B77]">
                Lịch sử các đơn hàng cũ đã đặt và báo cáo doanh thu vẫn được lưu
                trữ nguyên vẹn để đối soát.
              </p>
              <p className="text-[11px] text-[#1D725E] font-medium pt-1 border-t border-[#E9ECEA]">
                Mẹo: Nếu quán chỉ tạm hết hàng hoặc muốn tạm ẩn món, bạn có thể
                bấm &quot;Còn hàng&quot; để đổi sang &quot;Hết hàng&quot; hoặc
                chọn &quot;Đã ẩn&quot; thay vì xóa món.
              </p>
            </div>

            {deleteItemError && (
              <div className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-start gap-2 text-xs text-[#912018]">
                <AlertCircle
                  className="w-4 h-4 text-[#B42318] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{deleteItemError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeletingItem}
                onClick={() => setItemToDelete(null)}
                className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#F1F3F2] hover:bg-[#E9ECEA] text-[#55605C] transition-colors focus:outline-none focus:ring-2 focus:ring-[#35977D]"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isDeletingItem}
                onClick={handleConfirmDeleteItem}
                className="h-9 px-4 rounded-lg text-xs font-semibold bg-[#B42318] hover:bg-[#912018] text-white flex items-center gap-1.5 transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#B42318] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isDeletingItem ? (
                  <>
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xóa món</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
