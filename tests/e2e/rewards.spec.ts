import { expect, test } from '@playwright/test';
import { todayVN, type LedgerRecord } from '../../shared/domain';

test('reward cycle and evidence forecast on mobile without changing actual balances', async ({page,request,baseURL})=>{
  test.setTimeout(120000);
  expect(baseURL).toBe('http://localhost:4312');
  const auth={headers:{authorization:'Bearer synthetic-test-key-not-a-production-secret'},maxRedirects:0};
  const before=await (await request.get('/api/ledger',auth)).json() as LedgerRecord;
  const today=todayVN(),start=today.slice(0,7)+'-01',next=new Date(start);
  next.setUTCMonth(next.getUTCMonth()+1);
  const end=new Date(next.getTime()-86400000).toISOString().slice(0,10),through=new Date(Date.parse(start)-86400000).toISOString().slice(0,10);
  const fixture={openingDate:'2024-01-01',openingCash:1000000,monthlyPersonalBudget:null,cards:[{id:'sample',name:'Sacombank Amex',openingDebt:0,debtBasis:'outstanding',statementDay:null,dueDate:null,dueAmount:null,dueAsOf:null}],entries:[{id:'test-purchase',date:today,kind:'personal',amount:100000,cardId:'sample',commission:0,note:'Synthetic ticket',referenceId:null}]};
  expect((await request.put('/api/ledger',{...auth,data:{revision:before.revision,ledger:fixture}})).status()).toBe(200);
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  try{
    await page.setViewportSize({width:390,height:844});
    await page.goto('/');

    await button('Đăng nhập bằng Keycloak').click();
    await expect(page.getByTestId('cash')).toContainText('1.000.000');
    await expect(page.getByTestId('debt')).toContainText('100.000');
    await button('Cashback').click();
    await expect(page.getByText('Chưa có kỳ',{exact:true})).toBeVisible();
    await page.getByLabel('Bắt đầu kỳ').fill(start);
    await page.getByLabel('Chốt kỳ').fill(end);
    await page.getByLabel('Đã đối chiếu đến hết ngày').fill(through);
    await page.getByLabel('Chi tiêu hợp lệ đến mốc (VND)').fill('0');
    await page.getByLabel(/Đã xác nhận đầy đủ/).check();
    await button('Lưu kỳ cashback').click();
    await expect(page.getByTestId('reward-estimate')).toHaveText('Chưa rõ');
    await page.getByText('Ghi nhận MCC và điều kiện cho giao dịch',{exact:true}).click();
    await page.getByRole('combobox',{name:'Giao dịch cần đối chiếu',exact:true}).selectOption('test-purchase');
    const fact=page.locator('form').filter({has:button('Lưu thông tin giao dịch')});
    await fact.getByLabel('Ngày kết toán',{exact:true}).fill(today);
    await fact.getByLabel('MCC (4 chữ số)').fill('4511');
    await fact.getByLabel('Danh mục theo ngân hàng').selectOption('airline');
    await fact.getByLabel('Điều kiện thưởng').selectOption('confirmed');
    await fact.getByLabel('Tính vào ngưỡng chi tiêu?').selectOption('yes');
    await fact.getByLabel('Kênh giao dịch').selectOption('domestic');
    await button('Lưu thông tin giao dịch').click();
    await expect(page.getByTestId('reward-estimate')).toContainText('20.000');
    const calc=page.locator('form').filter({has:button('Tính thử')});
    await calc.getByLabel('Số tiền dự kiến').fill('50000');
    await calc.getByLabel('Ngày kết toán dự kiến').fill(today);
    await calc.getByLabel('MCC (4 chữ số)').fill('4511');
    await calc.getByLabel('Danh mục theo ngân hàng').selectOption('airline');
    await calc.getByLabel('Điều kiện thưởng').selectOption('confirmed');
    await calc.getByLabel('Tính vào ngưỡng chi tiêu?').selectOption('yes');
    await calc.getByLabel('Kênh giao dịch').selectOption('domestic');
    await button('Tính thử').click();
    await expect(page.getByText(/Kết quả giao dịch: 10.000/)).toBeVisible();
    const r=await (await request.get('/api/ledger',auth)).json() as LedgerRecord;
    expect(r.ledger.entries.length).toBe(1);
    expect(r.ledger.rewards?.facts.length).toBe(1);
    await button('Tổng quan').click();
    await expect(page.getByTestId('free-cash')).toContainText('900.000');
    await expect(page.getByTestId('net-assets')).toContainText('900.000');
    await expect(page.getByTestId('net-cashback')).toContainText('0');
    await expect(page.getByTestId('card-focus-list')).toContainText('20.000 ₫/1.000.000 ₫');
    await expect(page.getByTestId('card-focus-list')).toContainText('còn 980.000 ₫');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  }finally{
    const current=await (await request.get('/api/ledger',auth)).json() as LedgerRecord;
    expect((await request.put('/api/ledger',{...auth,data:{revision:current.revision,ledger:before.ledger}})).status()).toBe(200);
  }
});
