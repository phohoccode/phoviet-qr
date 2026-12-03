import type {
  CreateMenuItemInput,
  MenuOptionWrite,
  MenuPriceMode,
  MenuVariantWrite,
  OwnerMenuItem,
  PatchMenuItemInput,
} from "@contracts";

export interface OwnerMenuItemDraft {
  name: string;
  categoryId: string;
  priceMode: MenuPriceMode;
  priceDisplay: string;
  variants: MenuVariantWrite[];
  description: string;
  imageUrl: string;
  isAvailable: boolean;
  isActive: boolean;
  options: MenuOptionWrite[];
}

export type OwnerMenuItemFormErrors = Record<string, string>;

export function formatMenuNumberInput(value: number | string): string {
  const digits = String(value).replace(/\D/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat("vi-VN").format(Number(digits));
}

function mapVariants(item: OwnerMenuItem | null): MenuVariantWrite[] {
  return (
    item?.variants?.map((variant, index) => ({
      id: variant.id,
      name: variant.name,
      priceVnd: variant.priceVnd,
      isDefault: variant.isDefault,
      isActive: variant.isActive !== false,
      sortOrder: variant.sortOrder ?? index + 1,
    })) ?? []
  );
}

function mapOptions(item: OwnerMenuItem | null): MenuOptionWrite[] {
  return (
    item?.options?.map((option) => ({
      id: option.id,
      name: option.name,
      priceDeltaVnd: option.priceDeltaVnd,
      available: option.available,
    })) ?? []
  );
}

export function createOwnerMenuItemDraft(
  item: OwnerMenuItem | null,
  firstCategoryId: string,
): OwnerMenuItemDraft {
  return {
    name: item?.name || "",
    categoryId: item?.categoryId || firstCategoryId,
    priceMode: item?.priceMode || "single",
    priceDisplay:
      item && item.priceVnd !== null ? formatMenuNumberInput(item.priceVnd) : "",
    variants: mapVariants(item),
    description: item?.description || "",
    imageUrl: item?.imageUrl || "",
    isAvailable: item?.available ?? true,
    isActive: item?.active ?? true,
    options: mapOptions(item),
  };
}

export function normalizeMenuVariants(
  variants: readonly MenuVariantWrite[],
): MenuVariantWrite[] {
  return variants.map((variant, index) => ({
    ...(variant.id ? { id: variant.id } : {}),
    name: variant.name.trim(),
    priceVnd: Number(variant.priceVnd) || 0,
    isDefault: variant.isDefault,
    isActive: variant.isActive !== false,
    sortOrder: variant.sortOrder ?? index + 1,
  }));
}

export function normalizeMenuOptions(
  options: readonly MenuOptionWrite[],
): MenuOptionWrite[] {
  return options.map((option) => ({
    ...(option.id ? { id: option.id } : {}),
    name: option.name.trim(),
    priceDeltaVnd: Number(option.priceDeltaVnd) || 0,
    available: option.available !== false,
  }));
}

export function parseMenuNumberInput(formatted: string): number {
  const digits = formatted.replace(/\D/g, "");
  return digits ? parseInt(digits, 10) : 0;
}

export function validateOwnerMenuItemDraft(
  draft: Pick<
    OwnerMenuItemDraft,
    | "name"
    | "categoryId"
    | "priceMode"
    | "priceDisplay"
    | "variants"
    | "description"
    | "imageUrl"
    | "options"
  >,
  uploadStatus: "idle" | "processing" | "validating" | "uploading" | "uploaded" | "failed",
): OwnerMenuItemFormErrors {
  const errors: OwnerMenuItemFormErrors = {};
  const trimmedName = draft.name.trim();
  if (!trimmedName || trimmedName.length > 120) {
    errors.name = "Tên món ăn bắt buộc từ 1 đến 120 ký tự.";
  }
  if (!draft.categoryId) {
    errors.categoryId = "Vui lòng chọn danh mục cho món ăn.";
  }

  if (draft.priceMode === "single") {
    const parsedPrice = parseMenuNumberInput(draft.priceDisplay);
    if (
      draft.priceDisplay.trim() === "" ||
      parsedPrice < 0 ||
      !Number.isSafeInteger(parsedPrice)
    ) {
      errors.price = "Giá món phải lớn hơn hoặc bằng 0.";
    }
  } else if (draft.variants.length === 0) {
    errors.variants = "Vui lòng thêm ít nhất một size cho món ăn.";
  } else {
    const names = new Set<string>();
    let duplicate = false;
    let hasDefault = false;
    let hasActive = false;

    draft.variants.forEach((variant, index) => {
      const variantName = variant.name.trim();
      if (!variantName) {
        errors[`variant_name_${index}`] = "Tên size không được để trống.";
      } else if (variantName.length > 120) {
        errors[`variant_name_${index}`] = "Tên size không quá 120 ký tự.";
      } else {
        const lowerName = variantName.toLowerCase();
        if (names.has(lowerName)) {
          errors[`variant_name_${index}`] = "Tên size bị trùng lặp với size khác.";
          duplicate = true;
        } else {
          names.add(lowerName);
        }
      }

      const price = Number(variant.priceVnd);
      if (price < 0 || !Number.isSafeInteger(price)) {
        errors[`variant_price_${index}`] = "Giá bán không hợp lệ (tối thiểu 0 đ).";
      }
      if (variant.isDefault) hasDefault = true;
      if (variant.isActive) hasActive = true;
    });

    if (duplicate) {
      errors.variants = "Các size không được trùng tên nhau.";
    } else if (!hasDefault) {
      errors.variants = "Vui lòng chọn một size làm mặc định.";
    } else if (!hasActive) {
      errors.variants = "Món cần ít nhất một size đang bán (còn hàng).";
    }
  }

  if (draft.description.trim().length > 1000) {
    errors.description = "Mô tả không được vượt quá 1000 ký tự.";
  }
  if (draft.imageUrl.trim() && draft.imageUrl.trim().length > 2048) {
    errors.imageUrl = "Đường dẫn ảnh không được vượt quá 2048 ký tự.";
  }
  if (uploadStatus === "processing" || uploadStatus === "uploading" || uploadStatus === "validating") {
    errors.upload = "Ảnh đang được xử lý hoặc tải lên. Vui lòng đợi hoàn tất trước khi lưu.";
  }
  draft.options.forEach((option, index) => {
    if (!option.name.trim()) {
      errors[`option_${index}`] = "Tên tùy chọn không được để trống.";
    }
  });
  return errors;
}

export function getSubmittedMenuPrice(
  priceMode: MenuPriceMode,
  priceDisplay: string,
  variants: readonly MenuVariantWrite[],
): number {
  if (priceMode === "variants") {
    const defaultVariant = variants.find((variant) => variant.isDefault) ?? variants[0];
    return defaultVariant ? defaultVariant.priceVnd : 0;
  }
  return parseMenuNumberInput(priceDisplay);
}

export function createMenuItemWriteInput(
  draft: OwnerMenuItemDraft,
  requestId: string,
): CreateMenuItemInput {
  const variants = normalizeMenuVariants(draft.variants);
  return {
    requestId,
    name: draft.name.trim(),
    categoryId: draft.categoryId,
    priceMode: draft.priceMode,
    priceVnd: getSubmittedMenuPrice(draft.priceMode, draft.priceDisplay, variants),
    variants: draft.priceMode === "variants" ? variants : [],
    description: draft.description.trim() || null,
    imageUrl: draft.imageUrl.trim() || null,
    available: draft.isAvailable,
    active: draft.isActive,
    options: normalizeMenuOptions(draft.options),
  };
}

export function patchMenuItemWriteInput(
  draft: OwnerMenuItemDraft,
  requestId: string,
  expectedUpdatedAt: string,
): PatchMenuItemInput {
  return {
    ...createMenuItemWriteInput(draft, requestId),
    expectedUpdatedAt,
  };
}

