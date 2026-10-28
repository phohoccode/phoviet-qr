import { useState, type Dispatch, type SetStateAction } from "react";
import type { MenuOptionWrite, MenuPriceMode, MenuVariantWrite, OwnerMenuItem } from "../../../../docs/contracts/types";
import { QUICK_PRESET_SIZES } from "../../../types/contracts/menu-variants";
import { createOwnerMenuItemDraft, parseMenuNumberInput } from "./owner-menu-item-form-model";

/** Editable presentation draft. Server validation remains authoritative. */
export function useOwnerMenuItemDraft(
  item: OwnerMenuItem | null,
  firstCategoryId: string,
  errors: Record<string, string>,
  setErrors: Dispatch<SetStateAction<Record<string, string>>>,
) {
  const initialDraft = createOwnerMenuItemDraft(item, firstCategoryId);
  const [name, setName] = useState(() => initialDraft.name);
  const [categoryId, setCategoryId] = useState(() => initialDraft.categoryId);
  const [priceMode, setPriceMode] = useState<MenuPriceMode>(() => initialDraft.priceMode);
  const [priceDisplay, setPriceDisplay] = useState(() => initialDraft.priceDisplay);
  const [variants, setVariants] = useState<MenuVariantWrite[]>(() => initialDraft.variants);
  const [showModeSwitchConfirm, setShowModeSwitchConfirm] = useState(false);
  const [description, setDescription] = useState(() => initialDraft.description);
  const [isAvailable, setIsAvailable] = useState(() => initialDraft.isAvailable);
  const [isActive, setIsActive] = useState(() => initialDraft.isActive);
  const [options, setOptions] = useState<MenuOptionWrite[]>(() => initialDraft.options);

  const [prevItem, setPrevItem] = useState(item);
  if (item !== prevItem) {
    const draft = createOwnerMenuItemDraft(item, firstCategoryId);
    setPrevItem(item);
    setShowModeSwitchConfirm(false);
    setName(draft.name);
    setCategoryId(draft.categoryId);
    setPriceMode(draft.priceMode);
    setPriceDisplay(draft.priceDisplay);
    setVariants(draft.variants);
    setDescription(draft.description);
    setIsAvailable(draft.isAvailable);
    setIsActive(draft.isActive);
    setOptions(draft.options);
  }

  const handleSelectPriceMode = (newMode: MenuPriceMode) => {
    if (newMode === priceMode) return;
    if (newMode === "single" && priceMode === "variants" && variants.some((variant) => variant.name.trim() !== "")) {
      setShowModeSwitchConfirm(true);
      return;
    }
    setPriceMode(newMode);
    if (newMode === "variants" && variants.length === 0) {
      setVariants([{ name: "Thường", priceVnd: parseMenuNumberInput(priceDisplay) || 0, isDefault: true, isActive: true, sortOrder: 1 }]);
    }
  };

  const handleConfirmSwitchToSingle = () => {
    setPriceMode("single");
    setShowModeSwitchConfirm(false);
  };

  const handleAddVariant = () => {
    setVariants((previous) => [...previous, { name: "", priceVnd: 0, isDefault: previous.length === 0, isActive: true, sortOrder: previous.length + 1 }]);
  };

  const handleRemoveVariant = (index: number) => {
    setVariants((previous) => {
      const updated = previous.filter((_, currentIndex) => currentIndex !== index);
      if (updated.length > 0 && !updated.some((variant) => variant.isDefault)) {
        updated[0] = { ...updated[0], isDefault: true };
      }
      return updated;
    });
  };

  const handleVariantChange = (index: number, field: keyof MenuVariantWrite, value: unknown) => {
    setVariants((previous) => previous.map((variant, currentIndex) => currentIndex === index ? { ...variant, [field]: value } : variant));
    if (errors[`variant_name_${index}`] && field === "name") {
      setErrors((previous) => ({ ...previous, [`variant_name_${index}`]: "", variants: "" }));
    }
    if (errors[`variant_price_${index}`] && field === "priceVnd") {
      setErrors((previous) => ({ ...previous, [`variant_price_${index}`]: "", variants: "" }));
    }
  };

  const handleSetDefaultVariant = (index: number) => {
    setVariants((previous) => previous.map((variant, currentIndex) => ({ ...variant, isDefault: currentIndex === index })));
    if (errors.variants) setErrors((previous) => ({ ...previous, variants: "" }));
  };

  const handleQuick3Sizes = () => {
    setVariants((previous) => QUICK_PRESET_SIZES.map((preset, index) => ({
      id: previous[index]?.id,
      name: preset.name,
      priceVnd: previous[index]?.priceVnd || 0,
      isDefault: index === 0,
      isActive: previous[index]?.isActive ?? true,
      sortOrder: index + 1,
    })));
    setErrors((previous) => {
      const next = { ...previous };
      delete next.variants;
      return next;
    });
  };

  const handleAddOption = () => {
    setOptions((previous) => [...previous, { name: "", priceDeltaVnd: 0, available: true }]);
  };

  const handleRemoveOption = (index: number) => {
    setOptions((previous) => previous.filter((_, currentIndex) => currentIndex !== index));
  };

  const handleOptionChange = (index: number, field: keyof MenuOptionWrite, value: unknown) => {
    setOptions((previous) => previous.map((option, currentIndex) => currentIndex === index ? { ...option, [field]: value } : option));
  };

  return {
    name, setName, categoryId, setCategoryId, priceMode, setPriceMode,
    priceDisplay, setPriceDisplay, variants, showModeSwitchConfirm,
    setShowModeSwitchConfirm, description, setDescription, isAvailable,
    setIsAvailable, isActive, setIsActive, options,
    handleSelectPriceMode, handleConfirmSwitchToSingle, handleAddVariant,
    handleRemoveVariant, handleVariantChange, handleSetDefaultVariant,
    handleQuick3Sizes, handleAddOption, handleRemoveOption, handleOptionChange,
  };
}
