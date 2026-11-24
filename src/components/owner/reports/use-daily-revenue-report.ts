import { useEffect, useState } from 'react';
import type { DailyRevenueReportView as DailyRevenueReportData } from '@contracts';
import { fetchDailyRevenueReport, MenuApiError } from '@/features/owner/daily-revenue-client';
import { getVietnamBusinessDate, isFutureDate } from './date-utils';

export type ChannelFilter = 'all' | 'dine_in' | 'takeaway';

/** Date/channel read lifecycle only. Financial totals remain the API's projection. */
export function useDailyRevenueReport(initialDate?: string) {
  const todayInVn = getVietnamBusinessDate();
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
            setErrorMessage("Chưa có dữ liệu báo cáo. Vui lòng thử lại sau.");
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
          setErrorMessage("Chưa có dữ liệu báo cáo. Vui lòng thử lại sau.");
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

  return {
    selectedDate, selectedChannel, isFuture, reportData, isLoading,
    errorMessage, isNoSource, lastRefreshedAt,
    handleRefresh, handleDateChange, handleChannelChange,
  };
}
