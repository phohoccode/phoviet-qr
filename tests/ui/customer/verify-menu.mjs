import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "vi-VN",
  });
  const page = await context.newPage();
  console.log("Navigating to customer table QR page...");
  await page.goto("http://localhost:3000/q/59c41eb50d0d4cd3b14c74c770a2e863", {
    waitUntil: "networkidle",
  });
  await page.waitForTimeout(1000);

  const chipsNav = page.locator('nav[aria-label="Danh mục thực đơn"]');
  await chipsNav.waitFor({ state: "visible", timeout: 5000 });

  const chips = await chipsNav.locator('button').allTextContents();
  console.log("Category chips on page:", chips);

  const activeChipInitial = await chipsNav.locator('button[aria-current="page"]').textContent();
  console.log("Initial active chip:", activeChipInitial?.trim());

  if (chips.length > 1) {
    const secondChipText = chips[1].trim();
    console.log(`Clicking second chip: "${secondChipText}"...`);
    await chipsNav.locator('button', { hasText: secondChipText }).click();
    await page.waitForTimeout(300);

    const activeAfterSecondClick = await chipsNav.locator('button[aria-current="page"]').textContent();
    console.log("Active chip after clicking second category:", activeAfterSecondClick?.trim());

    console.log('Clicking "Tất cả" chip...');
    await chipsNav.locator('button', { hasText: 'Tất cả' }).click();
    await page.waitForTimeout(300);

    const activeAfterAllClick = await chipsNav.locator('button[aria-current="page"]').textContent();
    console.log("Active chip after clicking 'Tất cả':", activeAfterAllClick?.trim());
  }

  await page.screenshot({ path: "tests/ui/customer/customer-menu-all-option.png", fullPage: true });
  console.log("Screenshot updated successfully.");

  await browser.close();
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
