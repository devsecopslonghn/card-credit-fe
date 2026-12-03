import { test, expect } from "@playwright/test";

test("public access opens directly and separates total debt from another due month", async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  const base = await (await page.request.get("/api/state")).json();
  const statements = [
    {id: "dec", cardId: "card-dec", cardName: "December card", bank: "Bank A", last4: "1111", statementDate: "2026-12-15", dueDate: "2026-12-30", amount: 1000000, remaining: 1000000, paid: 0, minimum: null, sourceId: null, createdAt: "2026-12-03"},
    {id: "jan", cardId: "card-jan", cardName: "January card", bank: "Bank B", last4: "2222", statementDate: "2026-12-07", dueDate: "2027-01-01", amount: 2000000, remaining: 2000000, paid: 0, minimum: null, sourceId: null, createdAt: "2026-12-03"},
  ];
  await page.route("**/api/session", route => route.fulfill({json: {authenticated: true, demo: false, publicAccess: true}}));
  await page.route("**/api/state", route => route.fulfill({json: {...base, today: "2026-12-03", demo: false, statements, drafts: []}}));
  await page.goto("/");
  await expect(page.getByRole("heading", {name: "Thanh toán tháng này"})).toBeVisible();
  await expect(page.getByLabel("Mật khẩu của bạn")).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Đăng xuất"})).toHaveCount(0);
  await expect(page.locator(".profile small")).toHaveText("Không yêu cầu đăng nhập");
  await page.locator(".usage-guide summary").click();
  await expect(page.getByText("2. Trả qua app ngân hàng")).toBeVisible();
  await page.locator(".usage-guide summary").click();
  await expect(page.getByRole("region", {name: "Tổng các khoản cần trả"})).toContainText("3.000.000");
  await expect(page.getByRole("region", {name: "Tổng kết tháng"})).toContainText("1.000.000");
  await page.getByRole("button", {name: /Xem tháng 1\/2027/}).click();
  await expect(page.getByLabel("Tháng thanh toán")).toHaveValue("2027-01");
  await expect(page.locator(".statements-panel .statement-row")).toHaveCount(1);
  await expect(page.locator(".statements-panel .statement-row")).toContainText("January card");
  await expect(page.getByRole("region", {name: "Tổng kết tháng"})).toContainText("2.000.000");
  await expect(page.getByRole("region", {name: "Tổng các khoản cần trả"})).toContainText("3.000.000");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("login keeps a retryable form when initial data cannot load", async ({
  page,
}) => {
  let failState = true;
  await page.route("**/api/session", (route) =>
    route.fulfill({ json: { authenticated: false, demo: false } }),
  );
  await page.route("**/api/login", (route) =>
    route.fulfill({ json: { authenticated: true } }),
  );
  await page.route("**/api/state", (route) =>
    failState
      ? route.fulfill({
          status: 503,
          json: { message: "Kết nối tạm thời gián đoạn" },
        })
      : route.continue(),
  );
  await page.goto("/");
  await page.getByLabel("Mật khẩu của bạn").fill("test-password");
  await page.getByRole("button", { name: "Mở sổ thẻ" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Kết nối tạm thời gián đoạn",
  );
  await expect(page.getByLabel("Mật khẩu của bạn")).toBeVisible();
  failState = false;
  await page.getByRole("button", { name: "Mở sổ thẻ" }).click();
  await expect(
    page.getByRole("heading", { name: "Thanh toán tháng này" }),
  ).toBeVisible();
});

test("import, review, partial payment, reload and undo", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Thanh toán tháng này" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Nhập sao kê", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Dán nội dung" }).click();
  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  await dialog
    .getByLabel("Nội dung email hoặc sao kê")
    .fill(
      `Thẻ: ****6418\nNgày sao kê: ${today}\nHạn thanh toán: ${due}\nTổng dư nợ cuối kỳ: 1.250.000 VND\nThanh toán tối thiểu: 62.500 VND`,
    );
  await dialog.getByRole("button", { name: "Đọc sao kê" }).click();
  await expect(dialog).not.toBeVisible();
  const draft = page
    .locator(".draft-card")
    .filter({ hasText: "Nội dung sao kê.txt" });
  await draft.getByRole("button", { name: "Kiểm tra", exact: true }).click();
  await expect(
    dialog.getByLabel("Tổng tiền sao kê (VND)", { exact: true }),
  ).toHaveValue("1250000");
  await expect(dialog.getByLabel("Hạn thanh toán")).toHaveValue(due);
  await dialog
    .getByRole("button", { name: "Xác nhận và thêm lịch trả" })
    .click();
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("checkbox", {
      name: "Tôi đã đối chiếu thông tin với sao kê gốc.",
    })
    .check();
  await dialog
    .getByRole("button", { name: "Xác nhận và thêm lịch trả" })
    .click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole("button", { name: "Tháng này", exact: true }).click();
  // Use the month selector so this works across a month boundary.
  await page.getByLabel("Tháng thanh toán").fill(due.slice(0, 7));
  const row = page.locator(".statement-row").filter({ hasText: "1.250.000" });
  await row.getByRole("button", { name: "Ghi nhận trả" }).click();
  await dialog.getByLabel("Số tiền đã trả (VND)").fill("250000");
  await dialog.getByRole("button", { name: "Lưu khoản đã trả" }).click();
  await expect(dialog).not.toBeVisible();
  await page.reload();
  await page.getByLabel("Tháng thanh toán").fill(due.slice(0, 7));
  const updated = page
    .locator(".statement-row")
    .filter({ hasText: "Đã trả 250.000" });
  await expect(updated).toContainText("1.000.000");
  await updated.getByRole("button", { name: "Ghi nhận trả" }).click();
  await dialog.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await dialog.getByRole("button", { name: "Xác nhận hoàn tác" }).click();
  await expect(dialog).toContainText("Đã hoàn tác");
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(
    page.locator(".statement-row").filter({ hasText: "Tổng 1.250.000" }),
  ).toContainText("1.250.000");
});

test("phone navigation, month filter and dialog stay inside viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Thanh toán tháng này" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Thẻ & lời nhắc." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Thêm thẻ", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const box = await page.getByRole("dialog").boundingBox();
  expect(box!.width).toBeLessThanOrEqual(390);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
