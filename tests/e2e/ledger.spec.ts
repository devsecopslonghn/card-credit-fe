import { expect, test } from "@playwright/test";
import type { AppState, Statement } from "../../shared/domain.js";

test("empty ledger, related due dates, year rollover and long totals", async ({ page }) => {
  const base: AppState = await (await page.request.get("/api/state")).json();
  const statements: Statement[] = [];
  await page.route("**/api/state", route => route.fulfill({
    json: { ...base, today: "2027-01-01", statements, cards: [], drafts: [] },
  }));
  await page.goto("/");
  await expect(page.getByText("Thêm thẻ đầu tiên")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus-visible")).toHaveCount(1);
  for (const [index, dueDate] of ["2026-12-31", "2026-12-31", "2027-01-01"].entries()) {
    statements.push({
      ...base.statements[0], id: String(index), cardId: String(index),
      bank: "A".repeat(60), cardName: "B".repeat(80), dueDate,
      amount: 1_000_000_000_000, remaining: 1_000_000_000_000, paid: 0,
    });
  }
  await page.reload();
  await expect(page.locator(".due-total")).toContainText("2 khoản cùng hạn · 2.000.000.000.000");
  await expect(page.locator(".carryover .statement-row")).toHaveCount(2);
  await expect(page.locator(".hero-money")).toContainText("1.000.000.000.000");
  await page.getByRole("button", { name: "Tháng trước" }).click();
  await expect(page.getByLabel("Tháng thanh toán")).toHaveValue("2026-12");
  await expect(page.locator(".hero-money")).toContainText("2.000.000.000.000");
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() =>
      [...document.querySelectorAll("html,.hero-money,.amount-cell,.next-panel,.statement-row")]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className || "html")
    ), String(width)).toEqual([]);
  }
});

for (const width of [390, 1440]) {
  test(`review, replay after network failure, settle, undo and reminders at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const today = (await (await page.request.get("/api/state")).json()).today;
    const dialog = page.getByRole("dialog");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const bank = `Mẫu ${width}`;
    await button("Cài đặt").click();
    await button("Thêm thẻ").click();
    await dialog.getByLabel("Ngân hàng").fill(bank);
    await dialog.getByLabel("Tên thẻ").fill("Thử");
    await dialog.getByLabel("Bốn số cuối").fill(String(width).padStart(4, "0"));
    await dialog.getByRole("button", { name: "Thêm thẻ" }).click();
    await expect(dialog).toBeHidden();
    await button("Tháng này").click();
    await button("Nhập sao kê").click();
    await button("Dán nội dung").click();
    await dialog.locator("textarea").fill(`${bank}\nStatement balance: 3,000,000 VND`);
    await button("Đọc sao kê").click();
    await expect(dialog).toBeHidden();
    await page.locator(".draft-card").filter({hasText:"3.000.000"}).getByRole("button",{name:"Kiểm tra"}).click();
    await expect(dialog.locator("pre")).toContainText(bank);
    await expect(dialog.getByLabel("Ngày sao kê")).toHaveValue("");
    await dialog.locator("select").selectOption({label: `${bank} · Thử · ••${String(width).padStart(4, "0")}`});
    await dialog.getByLabel("Ngày sao kê").fill(today);
    await dialog.getByLabel("Hạn thanh toán").fill(today);
    await dialog.getByLabel(/Thanh toán tối thiểu/).fill("150000");
    await dialog.getByRole("checkbox").check();
    await button("Xác nhận và thêm lịch trả").click();
    await expect(dialog).toBeHidden();
    await button("Tháng này").click();
    const row = page.locator(".statements-panel .statement-row").filter({hasText:bank});
    await row.getByRole("button").click();
    await dialog.getByText("Đối chiếu nguồn").click();
    await expect(dialog.locator("pre")).toContainText(bank);
    await expect(dialog).toContainText("150.000");
    await dialog.getByLabel("Số tiền đã trả (VND)").fill("1200000");
    await expect(dialog.locator(".impact")).toContainText("1.800.000");
    await page.route("**/payments", async route => {
      if (route.request().method() !== "POST") return route.continue();
      await route.fetch();
      await route.abort();
    }, { times: 1 });
    await button("Lưu khoản đã trả").click();
    await expect(dialog.getByRole("alert")).toContainText("Mất kết nối");
    await button("Lưu khoản đã trả").click();
    await expect(row).toContainText("1.800.000");
    await row.getByRole("button").click();
    await expect(dialog.locator(".payment-history")).toHaveCount(1);
    await button("Lưu khoản đã trả").click();
    await expect(dialog).toBeHidden();
    await page.getByRole("button", {name: /^Đã trả\s*\d/}).click();
    await row.getByRole("button").click();
    await dialog.getByRole("button", {name:"Hoàn tác", exact:true}).first().click();
    await dialog.getByRole("button", {name:/Xác nhận hoàn tác/}).click();
    await expect(dialog.locator(".balance-detail")).toContainText("1.800.000");
    await expect(dialog.locator(".voided")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await page.reload();
    await expect(row).toContainText("1.800.000");
    await button("Cài đặt").click();
    await expect(page.locator(".schedule-chips span")).toHaveCount(4);
    await expect(button("Kiểm tra lịch nhắc ngay")).toBeDisabled();
  });
}
