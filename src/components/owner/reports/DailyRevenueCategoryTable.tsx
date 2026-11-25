"use client";

import React, { useState, useMemo } from "react";
import { ArrowUpDown, ArrowDown, ArrowUp, Tag, HelpCircle } from "lucide-react";
import type { DailyRevenueCategoryItem } from "@contracts";
import { formatVnd } from "./date-utils";
import { Badge } from "@/components/ui";

export interface DailyRevenueCategoryTableProps {
  categories: DailyRevenueCategoryItem[];
  netCollected?: number;
  unallocatedAdjustments?: number;
  className?: string;
}

type SortField = "attributedNet" | "grossItemSales" | "quantity";
type SortDirection = "asc" | "desc";

export const DailyRevenueCategoryTable: React.FC<
  DailyRevenueCategoryTableProps
> = ({ categories, netCollected }) => {
  const [sortField, setSortField] = useState<SortField>("attributedNet");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");

  const totalAttributed = useMemo(() => {
    return categories.reduce((sum, c) => sum + (c.attributedNet || 0), 0);
  }, [categories]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  };

  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => {
      const valA = a[sortField] || 0;
      const valB = b[sortField] || 0;
      return sortDir === "desc" ? valB - valA : valA - valB;
    });
  }, [categories, sortField, sortDir]);

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return (
        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 ml-1 inline-block" />
      );
    }
    return sortDir === "desc" ? (
      <ArrowDown className="w-3.5 h-3.5 text-[#35977D] ml-1 inline-block" />
    ) : (
      <ArrowUp className="w-3.5 h-3.5 text-[#35977D] ml-1 inline-block" />
    );
  };

  if (!categories || categories.length === 0) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-slate-200 shadow-none">
        <Tag className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-50" />
        <p className="text-sm font-semibold text-slate-600">
          Chưa có món ăn nào được thanh toán trong kỳ báo cáo này.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200/75 shadow-none overflow-hidden">
      {/* Header card */}
      <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Doanh thu theo danh mục
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Thống kê doanh thu theo từng nhóm món
          </p>
        </div>
        <span className="text-xs text-slate-500 font-medium">
          {categories.length} danh mục có doanh số
        </span>
      </div>

      {/* Table responsive container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-semibold">
              <th scope="col" className="py-3 px-4 sm:px-5">
                Danh mục
              </th>
              <th
                scope="col"
                onClick={() => handleSort("quantity")}
                className="py-3 px-3 sm:px-4 text-right cursor-pointer select-none hover:text-slate-900"
              >
                Số lượng {renderSortIcon("quantity")}
              </th>
              <th
                scope="col"
                onClick={() => handleSort("grossItemSales")}
                className="py-3 px-3 sm:px-4 text-right cursor-pointer select-none hover:text-slate-900 hidden sm:table-cell"
              >
                Doanh số món {renderSortIcon("grossItemSales")}
              </th>
              <th
                scope="col"
                onClick={() => handleSort("attributedNet")}
                className="py-3 px-3 sm:px-4 text-right cursor-pointer select-none hover:text-slate-900"
              >
                Thực thu phân bổ {renderSortIcon("attributedNet")}
              </th>
              <th
                scope="col"
                className="py-3 px-4 sm:px-5 text-right w-36 sm:w-44"
              >
                Tỷ trọng
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {sortedCategories.map((cat, idx) => {
              const isUncategorized =
                !cat.categoryId || cat.categoryName === "Chưa phân loại";
              const share =
                totalAttributed > 0
                  ? Number(
                      ((cat.attributedNet / totalAttributed) * 100).toFixed(1),
                    )
                  : 0;

              return (
                <tr
                  key={cat.categoryId || `unassigned-${idx}`}
                  className="hover:bg-slate-50/70 transition-colors"
                >
                  <td className="py-3.5 px-4 sm:px-5 font-medium text-slate-900">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">
                        {cat.categoryName || "Chưa phân loại"}
                      </span>
                      {isUncategorized && (
                        <Badge variant="neutral" size="xs">
                          Chưa phân loại
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 sm:px-4 text-right text-slate-600 font-medium">
                    {cat.quantity.toLocaleString("vi-VN")}{" "}
                    <span className="text-[11px] text-slate-500">phần</span>
                  </td>
                  <td className="py-3.5 px-3 sm:px-4 text-right text-slate-500 hidden sm:table-cell">
                    {formatVnd(cat.grossItemSales)}
                  </td>
                  <td className="py-3.5 px-3 sm:px-4 text-right font-bold text-[#35977D]">
                    {formatVnd(cat.attributedNet)}
                  </td>
                  <td className="py-3.5 px-4 sm:px-5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div
                        className="w-16 sm:w-24 h-2 rounded-full bg-slate-100 overflow-hidden shrink-0"
                        role="progressbar"
                        aria-label={`Tỷ trọng danh mục ${cat.categoryName}`}
                        aria-valuenow={share}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full bg-[#35977D] rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(0, share))}%`,
                          }}
                        />
                      </div>
                      <span className="font-semibold text-xs text-slate-900 min-w-[42px] text-right">
                        {share}%
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footnote about denominator */}
      <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200/80 text-[11px] text-slate-500 flex items-start gap-2 leading-relaxed">
        <HelpCircle className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5" />
        <div>
          <span>
            <strong>Lưu ý về tỷ trọng:</strong> Tỷ trọng (%) được tính trên tổng
            thực thu đã phân bổ cho các danh mục (
            <strong className="text-slate-900">
              {formatVnd(totalAttributed)}
            </strong>
            ).
            {netCollected !== undefined && totalAttributed !== netCollected && (
              <span>
                {" "}
                Doanh thu toàn quán là{" "}
                <strong className="text-slate-900">
                  {formatVnd(netCollected)}
                </strong>
                , chênh lệch{" "}
                {formatVnd(Math.abs(netCollected - totalAttributed))} là các
                khoản điều chỉnh/phụ thu chưa phân bổ.
              </span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
};
