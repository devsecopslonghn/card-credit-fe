import { expect, test, type Page } from '@playwright/test';
import { emptyLedger, type Ledger, type LedgerRecord } from '../../shared/domain';

const key = 'synthetic-test-key-not-a-production-secret';
const path = '/api/ledger';

async function editDebt(page: Page, amount: string) {
  await page.getByRole('button', { name: 'Thiết lập', exact: true }).click();
  await page.getByRole('button', { name: 'Sửa', exact: true }).click();
  await page.getByLabel('Dư nợ tại mốc mở sổ (VND)').fill(amount);
}

test('missing and estimated debt, stale edits across tabs and revoked sessions', async ({ page, context, request, baseURL }) => {
  test.setTimeout(90_000);
  // Only the isolated Playwright server with its temporary database may be reset.
  expect(baseURL).toBe('http://localhost:4312');
  const auth = { headers: { authorization: 'Bearer ' + key }, maxRedirects: 0 };
  async function reset(ledger: Ledger) {
    const current = await request.get(path, auth);
    expect(current.status()).toBe(200);
    const { revision } = await current.json() as LedgerRecord;
    const saved = await request.put(path, { ...auth, data: { revision, ledger } });
    expect(saved.status()).toBe(200);
    return await saved.json() as LedgerRecord;
  }

  const start = await reset({
    ...emptyLedger(), openingCash: 30_000,
    cards: [{ id: 'sample', name: 'Thẻ mẫu', openingDebt: null, debtBasis: 'unknown',
      statementDay: null, dueDate: null, dueAmount: null, dueAsOf: null }]
  });
  try {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const signIn = page.getByRole('button', { name: 'Đăng nhập' });
    await page.getByLabel('Khóa truy cập').fill('wrong');
    await signIn.click();
    await expect(page.getByRole('alert')).toContainText(/Khóa truy cập không đúng/);
    expect((await context.request.get(path)).status()).toBe(401);
    await page.getByLabel('Khóa truy cập').fill(key);
    await signIn.click();
    await expect(page.getByTestId('cash')).toContainText('30.000');
    await expect(page.getByTestId('free-cash')).toHaveText('Chưa rõ');
    await expect(page.getByTestId('cash-after')).toHaveText('Chưa rõ');
    await expect(page.getByText(/1 thẻ chưa có dư nợ tại mốc/)).toBeVisible();

    await editDebt(page, '7000');
    const second = await context.newPage();
    await second.goto('/');
    await editDebt(second, '5000');
    await second.getByLabel('Loại số liệu').selectOption('used-limit');
    await second.getByRole('button', { name: 'Lưu thẻ' }).click();
    await expect(second.getByRole('status')).toContainText('Đã lưu thẻ');
    await second.getByRole('button', { name: 'Tổng quan' }).click();
    await expect(second.getByTestId('free-cash')).toContainText('25.000');
    await expect(second.getByText(/Tạm tính vì có thẻ/)).toBeVisible();

    const conflict = page.waitForResponse(r => new URL(r.url()).pathname === path && r.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Lưu thẻ' }).click();
    expect((await conflict).status()).toBe(409);
    await expect(page.getByRole('alert')).toContainText(/Dữ liệu vừa được cập nhật/);
    await expect(page.getByRole('button', { name: 'Lưu thẻ' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Tổng quan' }).click();
    await expect(page.getByTestId('debt')).toContainText('5.000');
    await expect(page.getByTestId('free-cash')).toContainText('25.000');
    await expect(page.getByText(/Tạm tính vì có thẻ/)).toBeVisible();

    // Replay the exact browser cookie through a separate client, both before and after logout.
    const session = (await context.cookies()).find(c => c.name === 'cc_session');
    expect(session?.httpOnly).toBe(true);
    const replay = () => request.get(path, { headers: { cookie: 'cc_session=' + session!.value }, maxRedirects: 0 });
    const winner = await replay();
    expect(winner.status()).toBe(200);
    expect(await winner.json()).toMatchObject({ revision: start.revision + 1, ledger: {
      cards: [{ openingDebt: 5_000, debtBasis: 'used-limit' }]
    } });
    await page.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(signIn).toBeVisible();
    expect((await replay()).status()).toBe(401);
    await expect(second.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  } finally {
    await reset(emptyLedger());
  }
});
