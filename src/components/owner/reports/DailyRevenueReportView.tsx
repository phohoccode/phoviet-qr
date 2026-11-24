"use client";

import React, { useMemo, useEffect } from "react";
import {
  Calendar,
  RotateCw,
  Download,
  FileQuestion,
  Filter,
  Clock,
  AlertCircle,
  CircleDollarSign,
  CheckCircle2,
  Package,
  Wallet,
  Flame,
  Utensils,
  ShoppingBag,
} from "lucide-react";
import {
  getVietnamBusinessDate,
  getVietnamYesterdayDate,
  formatVietnamDateDisplay,
  formatVietnamTimeDisplay,
  formatVnd,
} from "./date-utils";
import { downloadDailyRevenueCsv } from "./csv-export";
import { DailyRevenueSummaryCards } from "./DailyRevenueSummaryCards";
import { DailyRevenueCategoryTable } from "./DailyRevenueCategoryTable";
import { DailyRevenueChannelComparison } from "./DailyRevenueChannelComparison";
import { DailyRevenuePaymentMethods } from "./DailyRevenuePaymentMethods";
import { DailyRevenueSkeleton } from "./DailyRevenueSkeleton";

import { useDailyRevenueReport } from "./use-daily-revenue-report";
export type { ChannelFilter } from "./use-daily-revenue-report";

interface DailyRevenueReportViewProps {
  initialDate?: string;
  className?: string;
}

/**
 * Định dạng ngày YYYY-MM-DD sang DD/MM cho nhãn pill gọn trên mobile
 */
function formatPillDate(dateStr: string): string {
  try {
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

/**
 * DailyRevenueReportView — Giao diện Báo cáo Doanh thu Chủ quán:
 * - Desktop (>= md): Giữ nguyên layout chuẩn đầy đủ bảng biểu & summary cards.
 * - Mobile (< md): Layout tinh gọn theo chuẩn Mobile UX (compact header, merged hero KPI, 2-col secondary metrics, stacked payment bar, top categories).
 */
export const DailyRevenueReportView: React.FC<DailyRevenueReportViewProps> = ({
  initialDate,
  className = "",
}) => {
  const todayInVn = getVietnamBusinessDate();
  const yesterdayInVn = getVietnamYesterdayDate();

  const {
    selectedDate,
    selectedChannel,
    isFuture,
    reportData,
    isLoading,
    errorMessage,
    isNoSource,
    lastRefreshedAt,
    handleRefresh,
    handleDateChange,
    handleChannelChange,
  } = useDailyRevenueReport(initialDate);

  // Lắng nghe sự kiện làm mới từ Header mobile
  useEffect(() => {
    const handleRemoteRefresh = () => {
      handleRefresh();
    };
    window.addEventListener("owner:refresh-reports", handleRemoteRefresh);
    return () =>
      window.removeEventListener("owner:refresh-reports", handleRemoteRefresh);
  }, [handleRefresh]);

  const handleExportCsv = () => {
    if (!reportData) return;
    const channelLabel =
      selectedChannel === "dine_in"
        ? "Tại bàn"
        : selectedChannel === "takeaway"
          ? "Mang đi"
          : "Tất cả";
    downloadDailyRevenueCsv(reportData, channelLabel);
  };

  const isToday = selectedDate === todayInVn;
  const isYesterday = selectedDate === yesterdayInVn;

  // Xác định xem báo cáo có trống không (0 đơn và 0 đồng)
  const isEmptyData =
    reportData !== null &&
    reportData.totals.paidOrderCount === 0 &&
    reportData.totals.netCollected === 0;

  // Tính toán các chỉ số bổ trợ cho mobile
  const discountAmount = reportData
    ? (reportData.totals.netCollected || 0) -
      (reportData.totals.grossItemSales || 0)
    : 0;

  const avgOrderAmount =
    reportData && reportData.totals.paidOrderCount > 0
      ? Math.round(
          reportData.totals.netCollected / reportData.totals.paidOrderCount,
        )
      : 0;

  const avgItemsPerOrder =
    reportData && reportData.totals.paidOrderCount > 0
      ? (
          reportData.totals.quantitySold / reportData.totals.paidOrderCount
        ).toFixed(1)
      : "0";

  // Danh mục sắp xếp theo doanh thu giảm dần cho mobile card
  const categories = reportData?.categories;
  const sortedCategories = useMemo(() => {
    if (!categories) return [];
    return [...categories].sort(
      (a, b) => (b.attributedNet || 0) - (a.attributedNet || 0),
    );
  }, [categories]);

  // Phân bổ phương thức thanh toán QR vs Tiền mặt cho mobile stacked bar
  const paymentBreakdown = useMemo(() => {
    if (!reportData?.paymentMethods || reportData.paymentMethods.length === 0) {
      return null;
    }
    const qrItem = reportData.paymentMethods.find(
      (pm) =>
        pm.method?.toUpperCase() === "PAYOS" ||
        pm.method?.toUpperCase() === "QR" ||
        pm.paymentMethod?.toLowerCase().includes("payos") ||
        pm.paymentMethod?.toLowerCase().includes("qr"),
    );
    const cashItem = reportData.paymentMethods.find(
      (pm) =>
        pm.method?.toUpperCase() === "CASH" ||
        pm.paymentMethod?.toLowerCase().includes("cash"),
    );
    const qrAmt = qrItem?.netCollected || 0;
    const cashAmt = cashItem?.netCollected || 0;
    const total = qrAmt + cashAmt || reportData.totals.netCollected || 1;
    const qrPct = total > 0 ? Math.round((qrAmt / total) * 100) : 0;
    const cashPct = 100 - qrPct;
    return { qrAmt, cashAmt, qrPct, cashPct };
  }, [reportData]);

  const isCleanReconciliation =
    !reportData?.reconciliation?.difference &&
    (!reportData?.reconciliation?.warnings ||
      reportData.reconciliation.warnings.length === 0);

  return (
    <div className={`space-y-3 sm:space-y-4 md:space-y-5 ${className}`}>
      {/* =====================================================================
          1. HEADER ĐIỀU KHIỂN & BỘ LỌC MOBILE (< md)
          Flat UI: Nằm trực tiếp trên nền, không bọc card ngoài, phân cách đường kẻ mảnh
         ===================================================================== */}
      <section className="md:hidden space-y-3 pb-3 border-b border-slate-200/70">
        {/* Hàng 1: Tiêu đề + Timestamp gọn + Nút CSV outline */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-extrabold text-slate-900 leading-snug">
              Báo cáo doanh thu
            </h2>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5">
              Cập nhật lúc {formatVietnamTimeDisplay(lastRefreshedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={isLoading || !reportData || isEmptyData}
            className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white hover:border-[#1B6B56] hover:text-[#1B6B56] active:scale-95 text-slate-700 text-xs font-semibold transition-all shrink-0 shadow-none disabled:opacity-40 disabled:cursor-not-allowed"
            title="Xuất file CSV"
            aria-label="Xuất CSV báo cáo"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>

        {/* Hàng 2: Bộ chọn ngày trên 1 dòng duy nhất (Hôm nay / Hôm qua / Pill ngày có lịch) */}
        <div className="relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleDateChange(todayInVn)}
            className={`flex-1 h-9 px-2.5 rounded-xl text-xs font-semibold active:scale-[0.98] transition-all flex items-center justify-center ${
              isToday
                ? "bg-[#1B6B56] text-white shadow-none"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => handleDateChange(yesterdayInVn)}
            className={`flex-1 h-9 px-2.5 rounded-xl text-xs font-semibold active:scale-[0.98] transition-all flex items-center justify-center ${
              isYesterday
                ? "bg-[#1B6B56] text-white shadow-none"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            Hôm qua
          </button>

          {/* Custom Date Pill với input date overlay để chọn ngày trên mobile */}
          <div className="relative shrink-0">
            <button
              type="button"
              className={`h-9 flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-semibold border active:scale-[0.98] transition-all ${
                !isToday && !isYesterday
                  ? "border-[#1B6B56] bg-[#1B6B56] text-white shadow-none"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#1B6B56]"
              }`}
            >
              <Calendar
                className={`w-3.5 h-3.5 ${
                  !isToday && !isYesterday ? "text-white" : "text-[#1B6B56]"
                }`}
              />
              <span>{formatPillDate(selectedDate)}</span>
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
              aria-label="Chọn ngày xem báo cáo"
            />
          </div>
        </div>

        {/* Hàng 3: Segmented Control Kênh bán hàng dàn đều 100% */}
        <div className="grid grid-cols-3 w-full h-9 p-1 bg-slate-100 rounded-xl text-xs font-semibold items-center gap-1">
          <button
            type="button"
            onClick={() => handleChannelChange("all")}
            className={`h-7 rounded-lg transition-all flex items-center justify-center ${
              selectedChannel === "all"
                ? "bg-white text-slate-900 shadow-none font-semibold"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => handleChannelChange("dine_in")}
            className={`h-7 rounded-lg transition-all flex items-center justify-center ${
              selectedChannel === "dine_in"
                ? "bg-white text-slate-900 shadow-none font-semibold"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Tại bàn
          </button>
          <button
            type="button"
            onClick={() => handleChannelChange("takeaway")}
            className={`h-7 rounded-lg transition-all flex items-center justify-center ${
              selectedChannel === "takeaway"
                ? "bg-white text-slate-900 shadow-none font-semibold"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Mang đi
          </button>
        </div>
      </section>

      {/* =====================================================================
          2. HEADER ĐIỀU KHIỂN & BỘ LỌC DESKTOP (>= md): Flat UI trực tiếp trên canvas
         ===================================================================== */}
      <div className="hidden md:block pb-4 mb-4 border-b border-slate-200/70 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Báo cáo doanh thu cuối ngày
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Thực thu theo giao dịch thanh toán thành công trong ngày kinh
              doanh
            </p>
          </div>

          {/* Quick Actions: Cập nhật lúc (chữ thuần), Làm mới & Xuất CSV */}
          <div className="flex items-center gap-3 self-start lg:self-auto flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock
                className="w-3.5 h-3.5 text-slate-400"
                aria-hidden="true"
              />
              <span>
                Cập nhật lúc:{" "}
                <strong className="text-slate-700">{formatVietnamTimeDisplay(lastRefreshedAt)}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isLoading}
              className="h-10 px-4 rounded-xl text-xs sm:text-sm font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 flex items-center gap-2 transition-colors disabled:opacity-50 shadow-none"
              title="Tải lại dữ liệu báo cáo"
              aria-label="Làm mới báo cáo"
            >
              <RotateCw
                className={`w-4 h-4 ${isLoading ? "animate-spin text-[#1B6B56]" : ""}`}
              />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={isLoading || !reportData || isEmptyData}
              className="h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-[#1B6B56] hover:bg-[#145343] text-white flex items-center gap-2 transition-colors shadow-none disabled:opacity-40 disabled:cursor-not-allowed"
              title="Xuất file CSV báo cáo cho Excel"
              aria-label="Xuất CSV báo cáo doanh thu"
            >
              <Download className="w-4 h-4" />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>

        {/* Bộ chọn ngày & Quick Chips + Kênh */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Chọn ngày */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-600">Ngày:</span>
            <button
              type="button"
              onClick={() => handleDateChange(todayInVn)}
              className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center justify-center transition-all ${
                isToday
                  ? "bg-[#1B6B56] text-white shadow-none"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => handleDateChange(yesterdayInVn)}
              className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center justify-center transition-all ${
                isYesterday
                  ? "bg-[#1B6B56] text-white shadow-none"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Hôm qua
            </button>

            {/* Date input */}
            <div className="relative inline-flex items-center ml-1">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="h-10 px-3.5 text-base md:text-sm rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1B6B56]/15 focus:border-[#1B6B56] font-normal transition-all"
                aria-label="Chọn ngày xem báo cáo"
              />
            </div>
          </div>

          {/* Bộ lọc kênh: Tất cả / Tại bàn / Mang đi */}
          <div className="h-10 flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start sm:self-auto border border-slate-200/60">
            <Filter className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5 hidden sm:inline" />
            <button
              type="button"
              onClick={() => handleChannelChange("all")}
              className={`h-8 px-3.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                selectedChannel === "all"
                  ? "bg-white text-slate-900 shadow-none font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => handleChannelChange("dine_in")}
              className={`h-8 px-3.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                selectedChannel === "dine_in"
                  ? "bg-white text-slate-900 shadow-none font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Tại bàn
            </button>
            <button
              type="button"
              onClick={() => handleChannelChange("takeaway")}
              className={`h-8 px-3.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                selectedChannel === "takeaway"
                  ? "bg-white text-slate-900 shadow-none font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Mang đi
            </button>
          </div>
        </div>
      </div>

      {/* =====================================================================
          3. CÁC TRẠNG THÁI HỆ THỐNG (LOADING, FUTURE, NO-SOURCE, ERROR, EMPTY)
         ===================================================================== */}

      {/* A. Loading Skeleton */}
      {isLoading && <DailyRevenueSkeleton />}

      {/* B. Ngày tương lai */}
      {!isLoading && isFuture && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 text-center shadow-2xs space-y-3">
          <Calendar className="w-10 h-10 text-slate-400 mx-auto opacity-70" />
          <h3 className="text-base font-bold text-slate-900">
            Ngày {formatVietnamDateDisplay(selectedDate)} ở tương lai
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Hệ thống chỉ thống kê doanh thu cho các ngày kinh doanh đã diễn ra.
            Vui lòng chọn ngày hôm nay ({formatVietnamDateDisplay(todayInVn)})
            hoặc các ngày trước đó để xem báo cáo.
          </p>
          <button
            type="button"
            onClick={() => handleDateChange(todayInVn)}
            className="mt-2 h-9 px-4 rounded-xl text-xs font-bold bg-[#1B6B56] hover:bg-[#145343] text-white shadow-xs transition-colors"
          >
            Xem hôm nay
          </button>
        </div>
      )}

      {/* C. Trạng thái Chưa có nguồn dữ liệu API */}
      {!isLoading && !isFuture && isNoSource && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-[#F9DBAF] bg-[#FEF6EE]/40 text-center shadow-2xs space-y-3">
          <FileQuestion className="w-10 h-10 text-[#B54708] mx-auto" />
          <h3 className="text-base font-bold text-[#8A4D00]">
            Chưa có dữ liệu báo cáo
          </h3>
          <p className="text-xs text-[#8A4D00]/90 max-w-md mx-auto leading-relaxed">
            Dữ liệu doanh thu cuối ngày đang được tổng hợp hoặc tạm thời chưa
            sẵn sàng. Vui lòng thử lại sau ít phút.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={handleRefresh}
              className="h-9 px-4 rounded-lg text-xs font-semibold bg-[#B54708] hover:bg-[#8A4D00] text-white transition-colors flex items-center gap-1.5 mx-auto"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      )}

      {/* D. Trạng thái Lỗi API */}
      {!isLoading && !isFuture && !isNoSource && errorMessage && (
        <div
          role="alert"
          className="bg-white p-6 sm:p-8 rounded-2xl border border-[#FECDCA] bg-[#FEF3F2]/60 text-center shadow-2xs space-y-3"
        >
          <AlertCircle className="w-10 h-10 text-[#B42318] mx-auto" />
          <h3 className="text-base font-bold text-[#B42318]">
            Không tải được báo cáo doanh thu
          </h3>
          <p className="text-xs text-[#B42318]/90 max-w-md mx-auto leading-relaxed">
            {errorMessage}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={handleRefresh}
              className="h-9 px-4 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors flex items-center gap-1.5 mx-auto"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      )}

      {/* E. Trạng thái Không có giao dịch */}
      {!isLoading &&
        !isFuture &&
        !isNoSource &&
        !errorMessage &&
        isEmptyData && (
          <div className="bg-white p-6 sm:p-10 rounded-2xl border border-slate-200 text-center shadow-2xs space-y-3">
            <Calendar className="w-10 h-10 text-slate-400 mx-auto opacity-60" />
            <h3 className="text-base font-bold text-slate-900">
              Chưa có khoản thanh toán thành công trong ngày{" "}
              {formatVietnamDateDisplay(selectedDate)}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Không có giao dịch nào được ghi nhận hoàn tất cho ngày kinh doanh
              này. Các đơn hàng chưa thanh toán hoặc đã hủy không được tính vào
              thực thu.
            </p>
          </div>
        )}

      {/* =====================================================================
          4. HIỂN THỊ DỮ LIỆU BÁO CÁO KHI CÓ DỮ LIỆU
         ===================================================================== */}
      {!isLoading &&
        !isFuture &&
        !isNoSource &&
        !errorMessage &&
        reportData &&
        !isEmptyData && (
          <>
            {/* -------------------------------------------------------------
                GIAO DIỆN MOBILE TỐI ƯU (< md) THEO CHUẨN HTML
               ------------------------------------------------------------- */}
            <div className="md:hidden space-y-3">
              {/* 1. Merged Hero KPI Card: Tổng thực thu + Doanh số món + Giảm giá */}
              <section className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-none">
                {/* Phần trên: Tổng thực thu */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      TỔNG THỰC THU
                    </p>
                    <p className="text-[28px] font-extrabold text-slate-900 tracking-tight leading-tight mt-1">
                      {formatVnd(reportData.totals.netCollected)}
                    </p>
                    <p className="text-[11px] text-slate-500 font-normal mt-0.5">
                      Tiền thực tế đã thanh toán thành công
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-slate-100 text-[#1B6B56] flex items-center justify-center shrink-0">
                    <CircleDollarSign className="w-5 h-5" />
                  </div>
                </div>

                {/* Đường kẻ ngăn cách mờ */}
                <div className="h-px bg-slate-100 my-3" />

                {/* Phần dưới: 2 cột Doanh số món & Giảm giá / Điều chỉnh */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Doanh số món
                    </p>
                    <p className="text-[14px] font-bold text-slate-800 mt-0.5">
                      {formatVnd(reportData.totals.grossItemSales)}
                    </p>
                  </div>
                  <div className="border-l border-slate-100 pl-3">
                    <p className="text-[11px] text-slate-500 font-medium">
                      Giảm giá / Điều chỉnh
                    </p>
                    <p
                      className={`text-[14px] font-bold mt-0.5 ${
                        discountAmount < 0
                          ? "text-rose-600"
                          : discountAmount > 0
                            ? "text-[#1B6B56]"
                            : "text-slate-700"
                      }`}
                    >
                      {discountAmount < 0
                        ? `-${formatVnd(Math.abs(discountAmount))}`
                        : discountAmount > 0
                          ? `+${formatVnd(discountAmount)}`
                          : "0 đ"}
                    </p>
                  </div>
                </div>
              </section>

              {/* 2. Secondary KPI Row: 2 Cột (Đơn đã thanh toán & Số món đã bán) */}
              <section className="grid grid-cols-2 gap-3">
                {/* Thẻ trái: Đơn đã thanh toán */}
                <div className="bg-white rounded-xl border border-slate-200/75 p-3.5 shadow-none">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11.5px] font-semibold text-slate-500 leading-tight">
                      Đơn đã thanh toán
                    </span>
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-[#1B6B56] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <p className="text-[24px] font-extrabold text-slate-900 leading-tight mt-2">
                    {reportData.totals.paidOrderCount}
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                    TB {formatVnd(avgOrderAmount)}/đơn
                  </p>
                </div>

                {/* Thẻ phải: Số món đã bán */}
                <div className="bg-white rounded-xl border border-slate-200/75 p-3.5 shadow-none">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11.5px] font-semibold text-slate-500 leading-tight">
                      Số món đã bán
                    </span>
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Package className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <p className="text-[24px] font-extrabold text-slate-900 leading-tight mt-2">
                    {reportData.totals.quantitySold}
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                    ~{avgItemsPerOrder} món/đơn
                  </p>
                </div>
              </section>

              {/* 4. Insight Card: Phương thức thanh toán (Horizontal Stacked Bar) */}
              {paymentBreakdown && (
                <section className="bg-white rounded-xl border border-slate-200/75 p-4 shadow-none space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-bold text-slate-900 flex items-center gap-1.5">
                      <Wallet className="w-4 h-4 text-[#1B6B56]" />
                      <span>Phương thức thanh toán</span>
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-400">
                      {isCleanReconciliation
                        ? "100% đã đối soát"
                        : "Cần đối soát"}
                    </span>
                  </div>

                  {/* Thanh ngang xếp chồng */}
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex gap-0.5">
                    <div
                      className="h-full bg-[#1B6B56] rounded-l-full transition-all duration-500"
                      style={{ width: `${paymentBreakdown.qrPct}%` }}
                    />
                    <div
                      className="h-full bg-amber-400 rounded-r-full transition-all duration-500"
                      style={{ width: `${paymentBreakdown.cashPct}%` }}
                    />
                  </div>

                  {/* Chú thích chi tiết 2 ô */}
                  <div className="grid grid-cols-2 gap-3 pt-0.5">
                    <div className="bg-slate-50/90 rounded-xl p-2.5 border border-slate-100">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                          <span className="w-2 h-2 rounded-full bg-[#1B6B56]" />
                          Chuyển khoản QR
                        </span>
                        <span className="text-[11px] font-bold text-[#1B6B56]">
                          {paymentBreakdown.qrPct}%
                        </span>
                      </div>
                      <p className="text-[13px] font-extrabold text-slate-900 mt-1">
                        {formatVnd(paymentBreakdown.qrAmt)}
                      </p>
                    </div>

                    <div className="bg-slate-50/90 rounded-xl p-2.5 border border-slate-100">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                          <span className="w-2 h-2 rounded-full bg-amber-400" />
                          Tiền mặt
                        </span>
                        <span className="text-[11px] font-bold text-amber-600">
                          {paymentBreakdown.cashPct}%
                        </span>
                      </div>
                      <p className="text-[13px] font-extrabold text-slate-900 mt-1">
                        {formatVnd(paymentBreakdown.cashAmt)}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              {/* 5. Insight Card: Doanh thu theo danh mục món */}
              {sortedCategories.length > 0 && (
                <section className="bg-white rounded-xl border border-slate-200/75 p-4 shadow-none space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-bold text-slate-900 flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-amber-500" />
                      <span>Doanh thu theo danh mục món</span>
                    </h3>
                    <span className="text-[11px] font-medium text-slate-400">
                      Theo doanh thu
                    </span>
                  </div>

                  <div className="space-y-3">
                    {sortedCategories.map((item, idx) => {
                      const maxNet = sortedCategories[0]?.attributedNet || 1;
                      const widthPct = Math.max(
                        12,
                        Math.round(((item.attributedNet || 0) / maxNet) * 100),
                      );
                      const rankBadge =
                        idx === 0
                          ? "bg-[#1B6B56] text-white"
                          : "bg-slate-100 text-slate-600";

                      return (
                        <div
                          key={item.categoryId || idx}
                          className="space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-md text-[10px] font-bold flex items-center justify-center shrink-0 ${rankBadge}`}
                              >
                                {idx + 1}
                              </span>
                              <span className="text-xs font-semibold text-slate-800 truncate">
                                {item.categoryName || "Chưa phân loại"}
                              </span>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-xs font-extrabold text-slate-900">
                                {formatVnd(item.attributedNet)}
                              </span>
                              <span className="text-[10.5px] text-slate-400 font-medium ml-1">
                                ({item.quantity})
                              </span>
                            </div>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#1B6B56]/80 rounded-full transition-all duration-300"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 6. Insight Card: Kênh bán hàng (Tại bàn vs Mang đi) */}
              {reportData.channels &&
                reportData.channels.length > 0 &&
                selectedChannel === "all" && (
                  <section className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[13px] font-bold text-slate-900 flex items-center gap-1.5">
                        <Utensils className="w-4 h-4 text-[#1B6B56]" />
                        <span>Kênh bán hàng</span>
                      </h3>
                      <span className="text-[11px] font-medium text-slate-400">
                        Tại bàn & Mang đi
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-0.5">
                      {reportData.channels.map((ch) => {
                        const isDine = ch.channel
                          ?.toLowerCase()
                          .includes("dine");
                        const totalNet = reportData.totals.netCollected || 1;
                        const sharePct = Math.round(
                          ((ch.netCollected || 0) / totalNet) * 100,
                        );

                        return (
                          <div
                            key={ch.channel}
                            className="bg-slate-50/90 rounded-xl p-2.5 border border-slate-100"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
                                {isDine ? (
                                  <Utensils className="w-3.5 h-3.5 text-[#1B6B56]" />
                                ) : (
                                  <ShoppingBag className="w-3.5 h-3.5 text-blue-600" />
                                )}
                                {isDine ? "Tại bàn" : "Mang đi"}
                              </span>
                              <span className="text-[11px] font-bold text-slate-700">
                                {sharePct}%
                              </span>
                            </div>
                            <p className="text-[13px] font-extrabold text-slate-900 mt-1">
                              {formatVnd(ch.netCollected)}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              {ch.paidOrderCount} đơn hàng
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
            </div>

            {/* -------------------------------------------------------------
                GIAO DIỆN DESKTOP (>= md): GIỮ NGUYÊN 100% LAYOUT CŨ
               ------------------------------------------------------------- */}
            <div className="hidden md:block space-y-4 sm:space-y-5">
              {/* 1. 4 Thẻ tóm tắt thực thu & doanh số */}
              <DailyRevenueSummaryCards totals={reportData.totals} />

              {/* 3. Bảng phân bổ theo danh mục món + thanh tỷ trọng trực quan */}
              <DailyRevenueCategoryTable
                categories={reportData.categories}
                netCollected={reportData.totals.netCollected}
                unallocatedAdjustments={
                  reportData.reconciliation?.unallocatedAdjustments ??
                  reportData.totals.unallocatedAdjustments ??
                  0
                }
              />

              {/* 4. So sánh Kênh: Tại bàn vs Mang đi */}
              {reportData.channels && reportData.channels.length > 0 && (
                <DailyRevenueChannelComparison channels={reportData.channels} />
              )}

              {/* 5. Phương thức thanh toán (Tiền mặt, Chuyển khoản) nếu có */}
              {reportData.paymentMethods &&
                reportData.paymentMethods.length > 0 && (
                  <DailyRevenuePaymentMethods
                    paymentMethods={reportData.paymentMethods}
                  />
                )}
            </div>
          </>
        )}
    </div>
  );
};
