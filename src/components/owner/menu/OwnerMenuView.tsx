"use client";

import React, { useState, useMemo, useDeferredValue } from "react";
import {
  Trash2,
  AlertCircle,
  Loader2,
  FolderOpen,
  Plus,
  Layers,
  Pencil,
} from "lucide-react";
import type { OwnerMenuItem } from "@contracts";
import { Toast, useToastState } from "@/components/ui";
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
import { useAnimatedDialogClose } from "../use-animated-dialog-close";
import type { StoreProfileConfig } from "@/types/contracts/store-profile";

export interface OwnerMenuViewProps {
  storeProfile?: StoreProfileConfig;
  onDeleteCategory?: (categoryId: string) => Promise<boolean | void>;
  onDeleteMenuItem?: (itemId: string) => Promise<boolean | void>;
  onUploadImage?: (file: File) => Promise<{ url: string }>;
}

/**
 * OwnerMenuView — Giao diện chính tab Thực đơn trong Dashboard Chủ quán (P2-G02).
 * Hỗ trợ bố cục 2 cột (Sidebar 250px + Main area) trên Desktop và thanh điều khiển tối ưu trên Mobile.
 */
export const OwnerMenuView: React.FC<OwnerMenuViewProps> = ({
  storeProfile,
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
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");

  // Editor states
  const [selectedItemForEdit, setSelectedItemForEdit] =
    useState<OwnerMenuItem | null>(null);
  const [selectedCategoryForEdit, setSelectedCategoryForEdit] =
    useState<CategoryItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] =
    useState<boolean>(false);

  const {
    toast: notification,
    setToast: setNotification,
    dismissToast: dismissNotification,
  } = useToastState();

  // Bộ lọc dữ liệu món ăn (sử dụng deferredSearchQuery để phản hồi gõ phím mượt 60fps)
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const filteredItems = useMemo(
    () =>
      filterOwnerMenuItems(
        items,
        selectedCategoryId,
        statusFilter,
        deferredSearchQuery,
      ),
    [items, selectedCategoryId, statusFilter, deferredSearchQuery],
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

  const {
    isClosing: isDeleteCategoryClosing,
    handleAnimatedClose: handleCloseDeleteCategory,
  } = useAnimatedDialogClose(() => setCategoryToDelete(null));

  const {
    isClosing: isDeleteItemClosing,
    handleAnimatedClose: handleCloseDeleteItem,
  } = useAnimatedDialogClose(() => setItemToDelete(null));

  const handleOpenCreate = () => {
    setSelectedItemForEdit(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (item: OwnerMenuItem) => {
    setSelectedItemForEdit(item);
    setIsFormOpen(true);
  };

  const handleItemSaved = (savedItem: OwnerMenuItem) => {
    void loadMenu();
    setSelectedItemForEdit(null);
    setIsFormOpen(false);
    setNotification({
      type: "success",
      message: "Đã lưu món",
      description: savedItem.name,
    });
  };

  const handleOpenCreateCategory = () => {
    setSelectedCategoryForEdit(null);
    setIsCategoryDialogOpen(true);
  };

  const handleOpenEditCategory = (cat: CategoryItem) => {
    setSelectedCategoryForEdit(cat);
    setIsCategoryDialogOpen(true);
  };

  const handleCategoryCreated = (newCat: CategoryItem) => {
    setCategories((prev) => [...prev, newCat]);
    setSelectedCategoryId(newCat.id);
    setNotification({
      type: "success",
      message: "Đã thêm danh mục",
      description: newCat.name,
    });
  };

  const handleCategoryUpdated = (updatedCat: CategoryItem) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === updatedCat.id ? updatedCat : c)),
    );
    void loadMenu();
    setNotification({
      type: "success",
      message: "Đã cập nhật danh mục",
      description: updatedCat.name,
    });
  };

  const stationLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of storeProfile?.kitchen.stations ?? []) {
      map.set(st.key, st.shortLabel || st.label);
    }
    return map;
  }, [storeProfile?.kitchen.stations]);

  return (
    <div className="flex-1 h-full min-h-0 w-full max-w-[1440px] mx-auto flex flex-col gap-3.5 overflow-hidden">
      {/* Thông báo toast nhanh chuẩn iOS Dynamic Island */}
      <Toast toast={notification} onDismiss={dismissNotification} />

      {/* THANH CÔNG CỤ (FILTERS & CONTROLS) */}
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
        viewMode={viewMode}
        setViewMode={setViewMode}
        handleOpenCreate={handleOpenCreate}
        onOpenCategoryDialog={handleOpenCreateCategory}
        onEditSelectedCategory={() => {
          const activeCat = categories.find((c) => c.id === selectedCategoryId);
          if (activeCat) handleOpenEditCategory(activeCat);
        }}
      />

      {/* KHỐI NỘI DUNG 2 CỘT: CỘT TRÁI (DANH MỤC) & CỘT PHẢI (MÓN ĂN) BẮT ĐẦU NGANG BẰNG NHAU */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row items-stretch gap-5 overflow-hidden">
        {/* ========================================================== */}
        {/* 1. CỘT TRÁI: SIDEBAR DANH MỤC (250PX TRÊN DESKTOP) (>= lg)  */}
        {/* ========================================================== */}
        <aside className="hidden lg:flex lg:flex-col w-[250px] shrink-0 bg-white rounded-xl border border-slate-200/75 p-3.5 self-start max-h-full shadow-none overflow-hidden">
          {/* Header Sidebar */}
          <div className="shrink-0 flex items-center justify-between pb-3 mb-2 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#35977D]" />
              <span>Danh mục</span>
            </h2>
            <button
              type="button"
              onClick={handleOpenCreateCategory}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-slate-800 text-xs font-semibold transition-all border-0"
              title="Thêm danh mục"
              aria-label="Thêm danh mục"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm</span>
              <span className="sr-only">danh mục</span>
            </button>
          </div>

          {/* Danh sách danh mục dọc */}
          <ul className="space-y-1 overflow-y-auto custom-scrollbar min-h-0 pr-0.5">
            {/* Tất cả món */}
            <li>
              <button
                type="button"
                onClick={() => setSelectedCategoryId("all")}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  selectedCategoryId === "all"
                    ? "bg-[#35977D] text-white shadow-xs"
                    : "text-slate-700 hover:bg-slate-100/80"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Layers
                    className={`w-3.5 h-3.5 shrink-0 ${
                      selectedCategoryId === "all"
                        ? "text-emerald-200"
                        : "text-slate-400"
                    }`}
                  />
                  <span className="truncate">Tất cả món</span>
                  <span className="sr-only">Tất cả danh mục</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                    selectedCategoryId === "all"
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {items.length}
                </span>
              </button>
            </li>

            {/* Danh mục chi tiết */}
            {categories.map((cat) => {
              const count = items.filter((i) => i.categoryId === cat.id).length;
              const isSelected = selectedCategoryId === cat.id;
              const stationLabel = cat.station
                ? (stationLabelMap.get(cat.station) ?? cat.station)
                : null;

              return (
                <li key={cat.id} className="group relative flex items-center">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      isSelected
                        ? "bg-[#35977D] text-white shadow-none"
                        : "text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
                    }`}
                  >
                    <div className="min-w-0 pr-12 text-left">
                      <span className="truncate block">{cat.name}</span>
                      {stationLabel && (
                        <span
                          className={`text-[10px] font-medium truncate block mt-0.5 ${
                            isSelected ? "text-emerald-100" : "text-slate-400"
                          }`}
                        >
                          {stationLabel}
                        </span>
                      )}
                    </div>
                    <span
                      className={`group-hover:opacity-0 transition-opacity px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {count}
                    </span>
                  </button>

                  {/* Nút Sửa / Xóa CHỈ hiện khi rê chuột (hover) */}
                  <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute right-1.5 flex items-center gap-0.5 bg-white/95 rounded-lg p-0.5 shadow-xs border border-slate-200/80">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEditCategory(cat);
                      }}
                      title={`Chỉnh sửa danh mục ${cat.name}`}
                      aria-label={`Chỉnh sửa danh mục ${cat.name}`}
                      className="p-1 rounded-md text-slate-400 hover:text-[#35977D] hover:bg-emerald-50 transition-all"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRequestDeleteCategory(cat);
                      }}
                      title={`Xóa danh mục ${cat.name}`}
                      aria-label={`Xóa danh mục ${cat.name}`}
                      className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* ========================================================== */}
        {/* 2. CỘT PHẢI: KHU VỰC CHÍNH QUẢN LÝ MÓN ĂN                  */}
        {/* ========================================================== */}
        <main className="flex-1 min-w-0 min-h-0 w-full flex flex-col overflow-hidden">
          {/* NỘI DUNG HIỂN THỊ MÓN ĂN (TABLE / GRID / MOBILE LIST) */}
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
            viewMode={viewMode}
            totalCount={items.length}
          />
        </main>
      </div>

      {/* ========================================================== */}
      {/* 3. DIALOGS & MODALS                                        */}
      {/* ========================================================== */}
      {/* Dialog Thêm / Chỉnh sửa món ăn */}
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

      {/* Dialog Quản lý danh mục */}
      {isCategoryDialogOpen && (
        <OwnerCategoryDialog
          isOpen={isCategoryDialogOpen}
          onClose={() => {
            setIsCategoryDialogOpen(false);
            setSelectedCategoryForEdit(null);
          }}
          categoryToEdit={selectedCategoryForEdit}
          onCategoryCreated={handleCategoryCreated}
          onCategoryUpdated={handleCategoryUpdated}
          existingCategoriesCount={categories.length}
          stations={storeProfile?.kitchen.stations}
          defaultStationKey={storeProfile?.kitchen.defaultStationKey}
        />
      )}

      {/* AlertDialog: Xác nhận Xóa danh mục */}
      {categoryToDelete && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1.5px] p-3 sm:p-4 overflow-y-auto ${
            isDeleteCategoryClosing
              ? "animate-dialog-backdrop-out"
              : "animate-dialog-backdrop-in"
          }`}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-category-title"
          aria-describedby="delete-category-desc"
        >
          <div
            className="fixed inset-0 -z-10"
            onClick={() => !isDeletingCategory && handleCloseDeleteCategory()}
            aria-hidden="true"
          />
          <div
            className={`w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4 my-auto ${
              isDeleteCategoryClosing
                ? "animate-dialog-card-out"
                : "animate-dialog-card-in"
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  categoryToDelete.itemCount > 0
                    ? "bg-amber-50 text-amber-600"
                    : "bg-rose-50 text-rose-600"
                }`}
              >
                {categoryToDelete.itemCount > 0 ? (
                  <AlertCircle className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Trash2 className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div>
                <h3
                  id="delete-category-title"
                  className="text-base font-bold text-slate-900"
                >
                  {categoryToDelete.itemCount > 0
                    ? `Không thể xóa danh mục "${categoryToDelete.category.name}"`
                    : `Xóa danh mục "${categoryToDelete.category.name}"?`}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Quản lý cấu trúc thực đơn
                </p>
              </div>
            </div>

            <div
              id="delete-category-desc"
              className="space-y-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100"
            >
              {categoryToDelete.itemCount > 0 ? (
                <p className="text-amber-800 font-medium">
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
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-800">
                <AlertCircle
                  className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{deleteCategoryError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              {categoryToDelete.itemCount > 0 ? (
                <button
                  type="button"
                  onClick={handleCloseDeleteCategory}
                  className="h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-[#35977D] text-white hover:bg-[#2B836B] transition-colors"
                >
                  Đã hiểu
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isDeletingCategory}
                    onClick={handleCloseDeleteCategory}
                    className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingCategory}
                    onClick={handleConfirmDeleteCategory}
                    className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold shadow-none flex items-center gap-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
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

      {/* AlertDialog: Xác nhận Xóa món ăn */}
      {itemToDelete && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1.5px] p-3 sm:p-4 overflow-y-auto ${
            isDeleteItemClosing
              ? "animate-dialog-backdrop-out"
              : "animate-dialog-backdrop-in"
          }`}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-item-title"
          aria-describedby="delete-item-desc"
        >
          <div
            className="fixed inset-0 -z-10"
            onClick={() => !isDeletingItem && handleCloseDeleteItem()}
            aria-hidden="true"
          />
          <div
            className={`w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4 my-auto ${
              isDeleteItemClosing
                ? "animate-dialog-card-out"
                : "animate-dialog-card-in"
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-600" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="delete-item-title"
                  className="text-base font-bold text-slate-900"
                >
                  Xóa món “{itemToDelete.name}”?
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Gỡ món khỏi thực đơn của quán
                </p>
              </div>
            </div>

            <div
              id="delete-item-desc"
              className="space-y-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100"
            >
              <p>
                Món ăn sẽ bị xóa khỏi thực đơn và khách hàng không thể đặt món
                này nữa.
              </p>
              <p className="text-[11px] text-slate-500">
                Lịch sử đơn hàng và báo cáo doanh thu vẫn được giữ nguyên.
              </p>
              <p className="text-[11px] text-[#35977D] font-medium pt-1 border-t border-slate-200/60">
                Nếu chỉ muốn tạm ngưng bán, hãy chuyển trạng thái sang &quot;Hết
                hàng&quot; hoặc &quot;Đã ẩn&quot; thay vì xóa món.
              </p>
            </div>

            {deleteItemError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-800">
                <AlertCircle
                  className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{deleteItemError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isDeletingItem}
                onClick={handleCloseDeleteItem}
                className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isDeletingItem}
                onClick={handleConfirmDeleteItem}
                className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold shadow-none flex items-center gap-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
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
