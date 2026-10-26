import React, { useState, useEffect } from "react";
import {
  Calendar,
  RotateCw,
  Download,
  FileQuestion,
  Filter,
  Clock,
  AlertCircle,
} from "lucide-react";
import type { DailyRevenueReportView as DailyRevenueReportData } from "@contracts";
import {
  fetchDailyRevenueReport,
  MenuApiError,
} from "@/features/owner/daily-revenue-client";
import {
  getVietnamBusinessDate,
  getVietnamYesterdayDate,
  isFutureDate,
  formatVietnamDateDisplay,
  formatVietnamTimeDisplay,
} from "./date-utils";
import { downloadDailyRevenueCsv } from "./csv-export";
import { DailyRevenueSummaryCards } from "./DailyRevenueSummaryCards";
import { DailyRevenueReconciliationBanner } from "./DailyRevenueReconciliationBanner";
import { DailyRevenueCategoryTable } from "./DailyRevenueCategoryTable";
import { DailyRevenueChannelComparison } from "./DailyRevenueChannelComparison";
import { DailyRevenuePaymentMethods } from "./DailyRevenuePaymentMethods";
import { DailyRevenueSkeleton } from "./DailyRevenueSkeleton";

export type ChannelFilter = "all" | "dine_in" | "takeaway";

interface DailyRevenueReportViewProps {
  initialDate?: string;
  className?: string;
}

export const DailyRevenueReportView: React.FC<DailyRevenueReportViewProps> = ({
  initialDate,
  className = "",
}) => {
  const todayInVn = getVietnamBusinessDate();
  const yesterdayInVn = getVietnamYesterdayDate();

  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate || todayInVn,
  );
  const [selectedChannel, setSelectedChannel] = useState<ChannelFilter>("all");
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  const isFuture = isFutureDate(selectedDate);
  const [reportData, setReportData] = useState<DailyRevenueReportData | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState<boolean>(!isFuture);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isNoSource, setIsNoSource] = useState<boolean>(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>(
    new Date().toISOString(),
  );

  useEffect(() => {
    if (isFutureDate(selectedDate)) {
      return;
    }

    let isSubscribed = true;

    fetchDailyRevenueReport({
      date: selectedDate,
      channel: selectedChannel,
    })
      .then((data) => {
        if (!isSubscribed) return;
        setReportData(data);
        setErrorMessage(null);
        setIsNoSource(false);
        setLastRefreshedAt(new Date().toISOString());
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (!isSubscribed) return;
        setReportData(null);
        if (err instanceof MenuApiError) {
          if (err.status === 404) {
            setIsNoSource(true);
            setErrorMessage("Chưa có nguồn dữ liệu báo cáo từ máy chủ.");
          } else if (err.status === 401 || err.status === 403) {
            setErrorMessage(
              "Phiên đăng nhập quản lý đã hết hạn. Vui lòng đăng nhập lại.",
            );
          } else {
            setErrorMessage(
              err.error?.message || "Không tải được báo cáo doanh thu.",
            );
          }
        } else if (err instanceof Error && err.message.includes("404")) {
          setIsNoSource(true);
          setErrorMessage("Chưa có nguồn dữ liệu báo cáo từ máy chủ.");
        } else {
          setErrorMessage(
            "Không tải được báo cáo doanh thu. Vui lòng thử lại.",
          );
        }
        setIsLoading(false);
      });

    return () => {
      isSubscribed = false;
    };
  }, [selectedDate, selectedChannel, refreshTrigger]);

  const handleRefresh = () => {
    if (!isFuture) {
      setIsLoading(true);
      setErrorMessage(null);
      setIsNoSource(false);
    }
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleDateChange = (newDate: string) => {
    const isNewFuture = isFutureDate(newDate);
    setIsLoading(!isNewFuture);
    setErrorMessage(null);
    setIsNoSource(false);
    if (isNewFuture) {
      setReportData(null);
    }
    setSelectedDate(newDate);
  };

  const handleChannelChange = (newChannel: ChannelFilter) => {
    if (!isFuture) {
      setIsLoading(true);
      setErrorMessage(null);
      setIsNoSource(false);
    }
    setSelectedChannel(newChannel);
  };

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

  return (
    <div className={`space-y-4 sm:space-y-5 ${className}`}>
      {/* 1. Header điều khiển: Ngày, Bộ lọc, Cập nhật lúc, Làm mới, Xuất CSV */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E9ECEA] shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#1D2522]">
                Báo cáo doanh thu cuối ngày
              </h2>
            </div>
            <p className="text-xs text-[#727B77] mt-0.5 leading-relaxed">
              Thực thu theo giao dịch thanh toán thành công trong ngày kinh
              doanh
            </p>
          </div>

          {/* Quick Actions: Cập nhật lúc, Làm mới & Xuất CSV */}
          <div className="flex items-center gap-2 self-start lg:self-auto flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-[#727B77] bg-[#F7F8F7] px-3 py-1.5 rounded-xl border border-[#E9ECEA]">
              <Clock className="w-3.5 h-3.5 text-[#55605C]" aria-hidden="true" />
              <span>
                Cập nhật lúc: <strong>{formatVietnamTimeDisplay(lastRefreshedAt)}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isLoading}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl text-xs font-semibold bg-[#F7F8F7] hover:bg-[#E9ECEA] text-[#1D2522] border border-[#DDE2E0] flex items-center gap-1.5 transition-colors disabled:opacity-50"
              title="Tải lại dữ liệu báo cáo"
              aria-label="Làm mới báo cáo"
            >
              <RotateCw
                className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#35977D]" : ""}`}
              />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={isLoading || !reportData || isEmptyData}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl text-xs font-bold bg-[#1D725E] hover:bg-[#165B4B] text-white flex items-center gap-1.5 transition-colors shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed"
              title="Xuất file CSV báo cáo cho Excel"
              aria-label="Xuất CSV báo cáo doanh thu"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>

        {/* Bộ chọn ngày & Quick Chips + Kênh */}
        <div className="pt-2 border-t border-[#E9ECEA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Chọn ngày */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-[#55605C]">Ngày:</span>
            {/* Quick chips: Hôm nay, Hôm qua */}
            <button
              type="button"
              onClick={() => handleDateChange(todayInVn)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                isToday
                  ? "bg-[#1D725E] text-white shadow-xs"
                  : "bg-[#F1F3F2] text-[#55605C] hover:bg-[#E9ECEA]"
              }`}
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => handleDateChange(yesterdayInVn)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                isYesterday
                  ? "bg-[#1D725E] text-white shadow-xs"
                  : "bg-[#F1F3F2] text-[#55605C] hover:bg-[#E9ECEA]"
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
                className="px-2.5 py-1 text-xs rounded-lg border border-[#DDE2E0] bg-[#FAFAFA] text-[#1D2522] focus:outline-none focus:ring-2 focus:ring-[#35977D] font-medium"
                aria-label="Chọn ngày xem báo cáo"
              />
            </div>
          </div>

          {/* Bộ lọc kênh: Tất cả / Tại bàn / Mang đi */}
          <div className="flex items-center gap-1.5 bg-[#F7F8F7] p-1 rounded-xl border border-[#E9ECEA] self-start sm:self-auto">
            <Filter className="w-3.5 h-3.5 text-[#727B77] ml-1.5 hidden sm:inline" />
            <button
              type="button"
              onClick={() => handleChannelChange("all")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                selectedChannel === "all"
                  ? "bg-white text-[#1D725E] shadow-2xs font-bold"
                  : "text-[#727B77] hover:text-[#1D2522]"
              }`}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => handleChannelChange("dine_in")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                selectedChannel === "dine_in"
                  ? "bg-white text-[#1D725E] shadow-2xs font-bold"
                  : "text-[#727B77] hover:text-[#1D2522]"
              }`}
            >
              Tại bàn
            </button>
            <button
              type="button"
              onClick={() => handleChannelChange("takeaway")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                selectedChannel === "takeaway"
                  ? "bg-white text-[#1D725E] shadow-2xs font-bold"
                  : "text-[#727B77] hover:text-[#1D2522]"
              }`}
            >
              Mang đi
            </button>
          </div>
        </div>
      </div>

      {/* 2. HIỂN THỊ NỘI DUNG THEO TRẠNG THÁI */}

      {/* A. Loading Skeleton */}
      {isLoading && <DailyRevenueSkeleton />}

      {/* B. Ngày tương lai */}
      {!isLoading && isFuture && (
        <div className="bg-white p-8 rounded-2xl border border-[#E9ECEA] text-center shadow-2xs space-y-3">
          <Calendar className="w-10 h-10 text-[#A0A7A4] mx-auto opacity-70" />
          <h3 className="text-base font-bold text-[#1D2522]">
            Ngày {formatVietnamDateDisplay(selectedDate)} ở tương lai
          </h3>
          <p className="text-xs text-[#727B77] max-w-md mx-auto leading-relaxed">
            Hệ thống chỉ thống kê doanh thu cho các ngày kinh doanh đã diễn ra.
            Vui lòng chọn ngày hôm nay ({formatVietnamDateDisplay(todayInVn)})
            hoặc các ngày trước đó để xem báo cáo.
          </p>
          <button
            type="button"
            onClick={() => handleDateChange(todayInVn)}
            className="mt-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#1D725E] hover:bg-[#165B4B] text-white transition-colors"
          >
            Xem hôm nay
          </button>
        </div>
      )}

      {/* C. Trạng thái Chưa có nguồn dữ liệu API (Phối hợp backend) */}
      {!isLoading && !isFuture && isNoSource && (
        <div className="bg-white p-8 rounded-2xl border border-[#F9DBAF] bg-[#FEF6EE]/40 text-center shadow-2xs space-y-3">
          <FileQuestion className="w-10 h-10 text-[#B54708] mx-auto" />
          <h3 className="text-base font-bold text-[#8A4D00]">
            Chưa có nguồn dữ liệu báo cáo từ máy chủ
          </h3>
          <p className="text-xs text-[#8A4D00]/90 max-w-md mx-auto leading-relaxed">
            Dịch vụ backend tổng hợp doanh thu cuối ngày đang trong quá trình
            đồng bộ hoặc chưa phản hồi. Giao diện báo cáo đã sẵn sàng theo hợp
            đồng API.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={handleRefresh}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[#B54708] hover:bg-[#8A4D00] text-white transition-colors flex items-center gap-1.5 mx-auto"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      )}

      {/* D. Trạng thái Lỗi API (Không biến lỗi thành 0đ) */}
      {!isLoading && !isFuture && !isNoSource && errorMessage && (
        <div
          role="alert"
          className="bg-white p-8 rounded-2xl border border-[#FECDCA] bg-[#FEF3F2]/60 text-center shadow-2xs space-y-3"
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
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[#B42318] hover:bg-[#912018] text-white transition-colors flex items-center gap-1.5 mx-auto"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      )}

      {/* E. Trạng thái Không có giao dịch (Ngày rỗng hợp lệ) */}
      {!isLoading &&
        !isFuture &&
        !isNoSource &&
        !errorMessage &&
        isEmptyData && (
          <div className="bg-white p-8 sm:p-10 rounded-2xl border border-[#E9ECEA] text-center shadow-2xs space-y-3">
            <Calendar className="w-10 h-10 text-[#A0A7A4] mx-auto opacity-60" />
            <h3 className="text-base font-bold text-[#1D2522]">
              Chưa có khoản thanh toán thành công trong ngày{" "}
              {formatVietnamDateDisplay(selectedDate)}
            </h3>
            <p className="text-xs text-[#727B77] max-w-md mx-auto leading-relaxed">
              Không có giao dịch nào được ghi nhận hoàn tất cho ngày kinh doanh
              này. Các đơn hàng chưa thanh toán hoặc đã hủy không được tính vào
              thực thu.
            </p>
          </div>
        )}

      {/* F. Hiển thị báo cáo đầy đủ khi có dữ liệu */}
      {!isLoading &&
        !isFuture &&
        !isNoSource &&
        !errorMessage &&
        reportData &&
        !isEmptyData && (
          <div className="space-y-4 sm:space-y-5">
            {/* 1. 4 Thẻ tóm tắt thực thu & doanh số */}
            <DailyRevenueSummaryCards totals={reportData.totals} />

            {/* 2. Cảnh báo đối soát / chênh lệch / khoản điều chỉnh nếu có */}
            {(reportData.reconciliation || (reportData.totals.unallocatedAdjustments ?? 0) !== 0) && (
              <DailyRevenueReconciliationBanner
                reconciliation={
                  reportData.reconciliation ?? {
                    difference: 0,
                    unallocatedAdjustments: reportData.totals.unallocatedAdjustments ?? 0,
                    refundSupport: true,
                    warnings: [],
                  }
                }
                netCollected={reportData.totals.netCollected}
              />
            )}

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
        )}
    </div>
  );
};
