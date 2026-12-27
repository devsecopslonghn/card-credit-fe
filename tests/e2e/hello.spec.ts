import { test, expect } from '@playwright/test';

for (const width of [375, 1440]) {
  test('API greeting at width ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Hello World' })).toBeVisible();
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
