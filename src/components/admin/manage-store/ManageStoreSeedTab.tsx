"use client";

import React, { useState } from "react";
import { ShieldAlert, Sparkles } from "lucide-react";
import { seedStorePresetApi } from "@/features/admin/api-client";
import type { AdminStoreSummary } from "@/types/contracts/admin";
import { Button, Checkbox } from "@/components/ui";

export interface ManageStoreSeedTabProps {
  store: AdminStoreSummary;
  isBusy: boolean;
  onBusyChange: (busy: boolean) => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
  onUpdated: (store: AdminStoreSummary) => void;
}

export const ManageStoreSeedTab: React.FC<ManageStoreSeedTabProps> = ({
  store,
  isBusy,
  onBusyChange,
  onError,
  onNotice,
  onUpdated,
}) => {
  const [seedSampleTables, setSeedSampleTables] = useState(true);
  const [seedSampleMenu, setSeedSampleMenu] = useState(true);

  const handleSeedPreset = async () => {
    onError(null);
    onNotice(null);
    onBusyChange(true);
    try {
      const result = await seedStorePresetApi(store.id, {
        storeType: store.storeType,
        seedSampleTables,
        seedSampleMenu,
      });
      onUpdated(result.store);
      onNotice(
        `Đã tạo dữ liệu mẫu: +${result.summary.tablesCreated} bàn, +${result.summary.categoriesCreated} danh mục, +${result.summary.itemsCreated} món.`,
      );
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Không thể tạo dữ liệu mẫu.",
      );
    } finally {
      onBusyChange(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5">
        <Sparkles className="w-4 h-4 text-[#1D725E] shrink-0 mt-0.5" />
        <div>
          <h3 className="text-xs font-bold text-slate-900">
            Khởi tạo dữ liệu mẫu cho quán
          </h3>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Chỉ bổ sung bàn, mã QR, danh mục hoặc món chưa có; không ghi đè dữ
            liệu hiện tại.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 py-4 border-y border-slate-200/80">
        <Checkbox
          size="sm"
          checked={seedSampleTables}
          disabled={isBusy}
          onCheckedChange={setSeedSampleTables}
          label="Tạo bàn & QR mẫu"
        />
        <Checkbox
          size="sm"
          checked={seedSampleMenu}
          disabled={isBusy}
          onCheckedChange={setSeedSampleMenu}
          label="Tạo danh mục & món mẫu"
        />
      </div>

      <div className="py-2 px-3 border-l-2 border-amber-500 bg-amber-50/50 text-[11px] text-amber-900 flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          Các danh mục trùng tên đã có sẽ được giữ nguyên.
        </span>
      </div>

      <div>
        <Button
          type="button"
          variant="primary"
          size="md"
          isLoading={isBusy}
          disabled={!seedSampleTables && !seedSampleMenu}
          onClick={handleSeedPreset}
          leftIcon={<Sparkles className="w-4 h-4" />}
        >
          Tạo dữ liệu mẫu
        </Button>
      </div>
    </div>
  );
};
