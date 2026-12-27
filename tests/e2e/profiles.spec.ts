import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { todayVN, type CardProfile, type LedgerRecord } from '../../shared/domain';

test('public product references stay optional, searchable and private on mobile', async ({ page, context, request, baseURL }) => {
  test.setTimeout(120_000);
  expect(baseURL).toBe('http://localhost:4312');
  const key = 'synthetic-test-key-not-a-production-secret';
  const auth = { headers: { authorization: 'Bearer ' + key }, maxRedirects: 0 };
  const path = '/api/ledger';
  async function current() {
    const response = await request.get(path, auth);
    expect(response.status()).toBe(200);
    return await response.json() as LedgerRecord;
  }
  const before = await current();
  const external: string[] = [];
  await context.route(/^https?:\/\//, async route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    external.push(url.hostname);
    await route.abort();
  });
  const profile: CardProfile = {
    issuer: 'Ngân hàng mẫu', product: 'Đường xa', terms: 'Áp dụng cho vé tàu mẫu.',
    sourceUrl: 'https://example.org/product', artUrl: 'https://example.org/art.svg',
    verifiedOn: todayVN(), notes: 'Ghi nhớ ' + 'A'.repeat(150)
  };
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const editor = page.getByText('Hồ sơ sản phẩm (tùy chọn)', { exact: true });
  const result = page.locator('.saved-card').filter({ hasText: 'Thẻ mẫu hồ sơ' });
  async function saveCard() {
    await button('Lưu thẻ').click();
    await expect(button('Lưu thẻ')).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText('Đã lưu thẻ');
  }
  const restore = (buffer: Buffer) => page.getByLabel('Khôi phục JSON').setInputFiles({
    name: 'synthetic.json', mimeType: 'application/json', buffer
  });

  try {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/');
    await page.getByLabel('Khóa truy cập').fill(key);
    await button('Đăng nhập').click();
    await button('Thiết lập').click();
    await button('+ Thêm thẻ').click();
    await field('Tên thẻ (không nhập số thẻ)').fill('Thẻ mẫu hồ sơ');
    await editor.click();
    await field('Ngân hàng phát hành').fill(profile.issuer!);
    await field('Tên sản phẩm').fill(profile.product!);
    await field('Điều kiện ưu đãi').fill(profile.terms!);
    await button('Lưu thẻ').click();
    await expect(page.getByRole('alert')).toContainText('ngày đối chiếu');
    await field('Nguồn công khai').fill(profile.sourceUrl!);
    await field('Ngày đối chiếu nguồn').fill(profile.verifiedOn!);
    await field('Liên kết ảnh mẫu công khai').fill('https://example.org/card?private');
    await button('Lưu thẻ').click();
    await expect(page.getByRole('alert')).toContainText('HTTPS công khai');
    await field('Liên kết ảnh mẫu công khai').fill(profile.artUrl!);
    await field('Ghi chú sản phẩm').fill(profile.notes!);
    expect((await current()).revision).toBe(before.revision);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await saveCard();

    const created = (await current()).ledger.cards.at(-1)!;
    expect(created.profile).toEqual(profile);
    await page.reload();
    await button('Thiết lập').click();
    const search = field('Tìm thẻ');
    await search.fill('không khớp');
    await expect(result).toHaveCount(0);
    await search.fill('ngan hang DUONG XA');
    await expect(result).toBeVisible();
    await result.getByText('Xem hồ sơ sản phẩm').click();
    await expect(result).toContainText(profile.terms!);
    await expect(result).toContainText(profile.verifiedOn!.split('-').reverse().join('/'));
    const link = result.getByRole('link', { name: /Xem ảnh mẫu/ });
    await expect(link).toHaveAttribute('href', profile.artUrl!);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener noreferrer/);
    await expect(result.getByRole('link', { name: /Nguồn/ })).toHaveAttribute('href', profile.sourceUrl!);
    await expect(result.locator('img, iframe, object, embed')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

    await result.getByRole('button', { name: 'Sửa' }).click();
    await field('Ngày sao kê hàng tháng').fill('8');
    await saveCard();
    expect((await current()).ledger.cards.at(-1)).toEqual({ ...created, statementDay: 8 });
    await result.getByRole('button', { name: 'Sửa' }).click();
    await editor.click();
    await field('Tên sản phẩm').fill('Mẫu mới');
    await saveCard();
    const snapshot = await current();
    expect(snapshot.ledger.cards.at(-1)).toMatchObject({ id: created.id, profile: { ...profile, product: 'Mẫu mới' } });
    const downloaded = page.waitForEvent('download');
    await button('Xuất bản sao lưu').click();
    const backup = await readFile(await (await downloaded).path());
    expect(JSON.parse(backup.toString())).toMatchObject({ ...snapshot });

    // A legacy backup without profiles must not erase one silently.
    const legacy = structuredClone(snapshot);
    delete legacy.ledger.cards.at(-1)!.profile;
    let warning = '';
    page.once('dialog', async dialog => { warning = dialog.message(); await dialog.dismiss(); });
    await restore(Buffer.from(JSON.stringify(legacy)));
    await expect.poll(() => warning).toContain('hồ sơ sản phẩm');
    expect(await current()).toEqual(snapshot);
    await result.getByRole('button', { name: 'Sửa' }).click();
    await editor.click();
    await field('Xóa hồ sơ khi lưu').check();
    await saveCard();
    expect((await current()).ledger.cards.at(-1)).not.toHaveProperty('profile');

    page.once('dialog', d => d.accept());
    await restore(backup);
    await expect(page.getByRole('status')).toContainText('Đã khôi phục');
    await page.reload();
    await button('Thiết lập').click();
    await expect(result).toContainText('Mẫu mới');
    expect((await current()).ledger).toEqual(snapshot.ledger);
    expect(external).toEqual([]);
  } finally {
    // Only the isolated test server above can be reset.
    const { revision } = await current();
    expect((await request.put(path, { ...auth, data: { revision, ledger: before.ledger } })).status()).toBe(200);
  }
});
