import { expect, test } from '@playwright/test';
import { todayVN, type LedgerRecord } from '../../shared/domain';

test('iPhone-sized private dashboard sees live balances without owner session, link rotates and revokes', async ({ page, browser, request, baseURL }) => {
  expect(baseURL).toBe('http://localhost:4312');
  const key = 'synthetic-test-key-not-a-production-secret';
  const auth = { headers: { authorization: 'Bearer ' + key }, maxRedirects: 0 };
  const before = await (await request.get('/api/ledger', auth)).json() as LedgerRecord;
  const today = todayVN();
  const fixture = { openingDate: today, openingCash: 30000, monthlyPersonalBudget: 5000,
    entries: [], cards: [{ id: 'sample', name: 'Thẻ mẫu', openingDebt: 5000, debtBasis: 'used-limit',
      statementDay: 7, dueDate: today, dueAsOf: today, dueAmount: 0, tracking:{paymentDays:25,observation:{status:'full',asOf:today,cycleEnd:today}} }] };
  const saved = await request.put('/api/ledger', { ...auth, data: { revision: before.revision, ledger: fixture } });
  expect(saved.status()).toBe(200);
  const guest = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const dash = await guest.newPage();
  try {
    await page.goto('/');
    await page.getByLabel('Khóa truy cập').fill(key);
    await page.getByRole('button', {name:'Đăng nhập'}).click();
    await page.getByRole('button', {name:'Thiết lập', exact:true}).click();
    page.on('dialog', dialog => dialog.accept());
    await expect(page.getByRole('button',{name:'Tạo link riêng'})).toBeEnabled();
    await page.getByRole('button',{name:'Tạo link riêng'}).click();
    const input = page.getByLabel('Link riêng (chỉ hiện lần này)');
    await expect(input).toBeVisible();
    const link = await input.inputValue();
    await dash.goto('/glance');
    await expect(dash.getByRole('alert')).toContainText('Mở đúng link riêng');
    await dash.goto(link);
    await expect(dash.getByTestId('glance-free')).toContainText('25.000');
    await expect(dash.getByTestId('glance-debt')).toContainText('5.000');
    await expect(dash.getByTestId('glance-debt')).toBeVisible();
    await expect(dash.getByTestId('card-focus-list')).toContainText('Đã full');
    await expect(dash.getByTestId('card-focus-list')).toContainText('Ngày 7');
    await expect(dash.getByTestId('card-focus-list')).toContainText('Hạn xác nhận');
    await expect(dash.getByRole('progressbar')).toHaveAttribute('aria-valuenow','100');
    await dash.getByRole('button',{name:/Cashback.*1\/1 đã full/}).click();
    expect(dash.url()).toBe(link);
    expect(await dash.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    expect((await guest.request.get('/api/ledger')).status()).toBe(401);
    expect(await guest.cookies()).toHaveLength(0);
    const current = await (await request.get('/api/ledger', auth)).json() as LedgerRecord;
    expect((await request.put('/api/ledger', { ...auth, data: { revision: current.revision, ledger: { ...current.ledger, openingCash: 32000 } } })).status()).toBe(200);
    await dash.getByRole('button', { name: 'Làm mới dữ liệu' }).click();
    await expect(dash.getByTestId('glance-free')).toContainText('27.000');
    // Prior-cycle zero must not be silently carried into a later statement;
    // an unresolved positive remains visible as a last-known obligation.
    const oldDate=new Date(Date.parse(today)-40*86400000).toISOString().slice(0,10);
    const now=await(await request.get('/api/ledger',auth)).json() as LedgerRecord;
    const staleCards=[{...now.ledger.cards[0],dueDate:oldDate,dueAsOf:oldDate,dueAmount:0},
      {...now.ledger.cards[0],id:'old-positive',name:'Thẻ cũ còn phải trả',openingDebt:0,dueDate:oldDate,dueAsOf:oldDate,dueAmount:1200}];
    expect((await request.put('/api/ledger',{...auth,data:{revision:now.revision,ledger:{...now.ledger,cards:staleCards}}})).status()).toBe(200);
    await dash.getByRole('button',{name:'Làm mới dữ liệu'}).click();
    await expect(dash.getByText('0/2 hạn đã đối chiếu')).toBeVisible();
    const stale=dash.locator('.focus-card').filter({hasText:'Thẻ mẫu'});
    await expect(stale).toContainText('Cần đối chiếu kỳ mới');
    await expect(stale).toContainText('lần trước còn phải trả 0 ₫');
    const outstanding=dash.locator('.focus-card').filter({hasText:'Thẻ cũ còn phải trả'});
    await expect(outstanding).toContainText('1.200 ₫');
    await expect(outstanding).toContainText('Cần đối chiếu kỳ mới');
    const refreshed=await(await request.get('/api/ledger',auth)).json() as LedgerRecord;
    expect((await request.put('/api/ledger',{...auth,data:{revision:refreshed.revision,ledger:{...refreshed.ledger,cards:[now.ledger.cards[0]]}}})).status()).toBe(200);

    await page.getByRole('button',{name:'Đổi link riêng'}).click();
    await expect(input).toBeVisible();
    const rotated = await input.inputValue();
    expect(rotated).not.toBe(link);
    await dash.getByRole('button', { name: 'Làm mới dữ liệu' }).click();
    await expect(dash.getByRole('alert')).toContainText('đã bị thu hồi');
    await expect(dash.getByTestId('glance-free')).toHaveCount(0);
    await dash.goto(rotated);
    await expect(dash.getByTestId('glance-free')).toContainText('27.000');
    await page.getByRole('button',{name:'Thu hồi link'}).click();
    await expect(page.getByRole('button',{name:'Tạo link riêng'})).toBeVisible();
    await dash.getByRole('button', { name: 'Làm mới dữ liệu' }).click();
    await expect(dash.getByRole('alert')).toContainText('đã bị thu hồi');
  } finally {
    await guest.close();
    await request.delete('/api/glance-access', auth);
    const current = await (await request.get('/api/ledger', auth)).json() as LedgerRecord;
    expect((await request.put('/api/ledger', { ...auth, data: { revision: current.revision, ledger: before.ledger } })).status()).toBe(200);
  }
});
