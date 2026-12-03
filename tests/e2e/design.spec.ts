import { test, expect } from "@playwright/test";

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`main screens fit a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Thanh toán tháng này" }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(
      page.getByRole("button", { name: /Chưa trả đủ/ }),
    ).toHaveAttribute("aria-pressed", "true");
    for (const section of ["Tháng này", "Sao kê", "Cài đặt"]) {
      await page
        .getByRole("navigation")
        .getByRole("button", { name: new RegExp(section) })
        .click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        section,
      ).toBe(true);
      const buttonBoxes = await page
        .locator("button:visible")
        .evaluateAll((buttons) =>
          buttons.map((b) => ({
            name: b.textContent,
            height: b.getBoundingClientRect().height,
          })),
        );
      expect(
        buttonBoxes.filter((b) => b.height < 43.5),
        `${section}: touch targets`,
      ).toEqual([]);
    }
    if (width === 390 || width === 1440) {
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Tháng này", exact: true })
        .click();
      await page.screenshot({
        path: test.info().outputPath(`overview-${width}.png`),
        fullPage: true,
      });
    }
  });
}

test("review presents source beside editable information on desktop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 950 });
  await page.goto("/");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: /Sao kê/ })
    .click();
  const draft = page
    .locator(".draft-card")
    .filter({ hasText: "Sao kê mới từ HSBC" });
  await draft.getByRole("button", { name: "Kiểm tra", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Kiểm tra sao kê" });
  const source = await dialog.locator(".source-details").boundingBox();
  const amount = await dialog
    .getByLabel("Tổng tiền sao kê (VND)", { exact: true })
    .boundingBox();
  expect(source!.x).toBeGreaterThan(amount!.x + amount!.width);
  await expect(
    dialog.getByRole("checkbox", {
      name: "Tôi đã đối chiếu thông tin với sao kê gốc.",
    }),
  ).not.toBeChecked();
  await page.screenshot({
    path: test.info().outputPath("source-review.png"),
    fullPage: true,
  });
});
