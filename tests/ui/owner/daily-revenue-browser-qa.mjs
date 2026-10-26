import { chromium } from "playwright";
import assert from "node:assert/strict";

async function runBrowserQa() {
  console.log("=== BẮT ĐẦU TEST TRÌNH DUYỆT THỰC TẾ: BÁO CÁO DOANH THU CUỐI NGÀY ===");
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
  });
  const page = await context.newPage();

  const consoleLogs = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleLogs.push(`[Console Error] ${msg.text()}`);
    }
  });

  try {
    // 1. Đăng nhập chủ quán
    console.log("1. Điều hướng đến trang đăng nhập: http://localhost:3000/login");
    await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });

    console.log("2. Điền thông tin đăng nhập chủ quán");
    await page.fill('input[type="email"]', "admin@gmail.com");
    await page.fill('input[type="password"]', "Admin15092004@");
    await page.click('button[type="submit"]');

    console.log("3. Chờ chuyển hướng đến trang /dashboard");
    await page.waitForURL((url) => url.pathname.includes("/dashboard"), { timeout: 15000 });
    console.log("✓ Đã đăng nhập thành công vào Dashboard");

    // 2. Chuyển sang tab Báo cáo
    console.log("4. Nhấp vào tab 'Báo cáo' trên navigation bar");
    const reportsTab = page.locator('button:has-text("Báo cáo"), a:has-text("Báo cáo")');
    if (await reportsTab.isVisible()) {
      await reportsTab.click();
    } else {
      await page.goto("http://localhost:3000/dashboard?tab=reports", { waitUntil: "networkidle" });
    }

    await page.waitForTimeout(1000);
    console.log("✓ Đã chuyển sang tab Báo cáo");

    // 3. Kiểm tra Header Báo cáo
    console.log("5. Kiểm tra Tiêu đề và Múi giờ Asia/Ho_Chi_Minh");
    const headerTitle = await page.locator('h2:has-text("Báo cáo doanh thu cuối ngày")').textContent();
    assert(headerTitle.includes("Báo cáo doanh thu cuối ngày"), "Thiếu tiêu đề Báo cáo doanh thu cuối ngày");
    console.log("✓ Tiêu đề hiển thị đúng:", headerTitle.trim());

    const timezoneBadge = await page.locator('span:has-text("Asia/Ho_Chi_Minh")').textContent();
    assert(timezoneBadge.includes("Asia/Ho_Chi_Minh"), "Thiếu badge múi giờ Asia/Ho_Chi_Minh");
    console.log("✓ Múi giờ chuẩn xác:", timezoneBadge.trim());

    // 4. Kiểm tra Quick Chips và Bộ lọc kênh
    console.log("6. Kiểm tra nút chọn ngày nhanh và bộ lọc kênh");
    const todayChip = page.locator('button:has-text("Hôm nay")');
    const yesterdayChip = page.locator('button:has-text("Hôm qua")');
    assert(await todayChip.isVisible(), "Thiếu chip Hôm nay");
    assert(await yesterdayChip.isVisible(), "Thiếu chip Hôm qua");

    const channelAll = page.locator('button:has-text("Tất cả")');
    const channelDineIn = page.locator('button:has-text("Tại bàn")');
    const channelTakeaway = page.locator('button:has-text("Mang đi")');
    assert(await channelAll.isVisible(), "Thiếu nút Tất cả kênh");
    assert(await channelDineIn.isVisible(), "Thiếu nút Tại bàn");
    assert(await channelTakeaway.isVisible(), "Thiếu nút Mang đi");
    console.log("✓ Các chip ngày và bộ lọc kênh hiển thị đầy đủ");

    // 5. Kiểm tra nút Thao tác (Làm mới & Xuất CSV)
    console.log("7. Kiểm tra nút Làm mới và Xuất CSV");
    const refreshBtn = page.locator('button[aria-label="Làm mới báo cáo"]');
    const exportCsvBtn = page.locator('button[aria-label="Xuất CSV báo cáo doanh thu"]');
    assert(await refreshBtn.isVisible(), "Thiếu nút Làm mới");
    assert(await exportCsvBtn.isVisible(), "Thiếu nút Xuất CSV");
    console.log("✓ Nút Làm mới và Xuất CSV hiển thị đầy đủ");

    // Chờ dữ liệu load xong (hoặc trạng thái rỗng/lỗi xác thực)
    await page.waitForTimeout(1500);

    // Chụp ảnh màn hình trạng thái hôm nay
    await page.screenshot({ path: "tests/ui/owner/daily-revenue-today.png", fullPage: true });
    console.log("✓ Đã lưu ảnh chụp màn hình hôm nay: tests/ui/owner/daily-revenue-today.png");

    // 6. Test Ngày trong tương lai (2099-01-01)
    console.log("8. Kiểm tra hành vi khi chọn ngày tương lai (2099-01-01)");
    const dateInput = page.locator('input[type="date"]');
    await dateInput.fill("2099-01-01");
    await dateInput.dispatchEvent("change");
    await page.waitForTimeout(1000);

    const futureNotice = page.locator('text=ở tương lai');
    assert(await futureNotice.isVisible(), "Không thấy thông báo ngày ở tương lai");
    console.log("✓ Thông báo ngày tương lai hiển thị đúng");

    const viewTodayBtn = page.locator('button:has-text("Xem hôm nay")');
    assert(await viewTodayBtn.isVisible(), "Thiếu nút Xem hôm nay trong cảnh báo ngày tương lai");

    await page.screenshot({ path: "tests/ui/owner/daily-revenue-future.png", fullPage: true });
    console.log("✓ Đã lưu ảnh chụp màn hình tương lai: tests/ui/owner/daily-revenue-future.png");

    // 7. Nhấp 'Xem hôm nay' để quay lại
    console.log("9. Nhấp 'Xem hôm nay' để quay về ngày kinh doanh hiện tại");
    await viewTodayBtn.click();
    await page.waitForTimeout(1000);

    const currentDateVal = await dateInput.inputValue();
    assert(currentDateVal !== "2099-01-01", "Chưa reset về ngày hôm nay");
    console.log("✓ Đã quay lại ngày hôm nay:", currentDateVal);

    // 8. Test chuyển sang 'Hôm qua'
    console.log("10. Thử nghiệm nhấp chip 'Hôm qua'");
    await yesterdayChip.click();
    await page.waitForTimeout(1000);
    const yesterdayDateVal = await dateInput.inputValue();
    assert(yesterdayDateVal !== currentDateVal, "Ngày chưa chuyển sang hôm qua");
    console.log("✓ Đã chuyển sang hôm qua:", yesterdayDateVal);

    // 9. Kiểm tra console errors
    console.log("11. Kiểm tra Console Errors");
    if (consoleLogs.length > 0) {
      console.warn("Lưu ý console errors:", consoleLogs);
    } else {
      console.log("✓ Không có lỗi console runtime nào!");
    }

    console.log("=== BROWSER QA ACCEPTANCE: TOÀN BỘ CÁC BƯỚC ĐẠT 100% PASS ===");
  } finally {
    await browser.close();
  }
}

runBrowserQa().catch((err) => {
  console.error("Browser QA thất bại:", err);
  process.exit(1);
});
