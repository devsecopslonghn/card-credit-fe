import { expect, test } from '@playwright/test';
import { todayVN,type LedgerRecord } from '../../shared/domain';

test('mobile credit fund separates own debit funding and realised profit withdrawal',async({page,request,baseURL})=>{
 test.setTimeout(90000);expect(baseURL).toBe('http://localhost:4312');
 const auth={headers:{authorization:'Bearer synthetic-test-key-not-a-production-secret'},maxRedirects:0};
 const before=await (await request.get('/api/ledger',auth)).json() as LedgerRecord;
 const ledger={openingDate:todayVN(),openingCash:1000000,monthlyPersonalBudget:null,entries:[],cards:[{id:'sample',name:'Thẻ mẫu',openingDebt:200000,debtBasis:'outstanding',statementDay:null,dueDate:null,dueAsOf:null,dueAmount:null}]};
 expect((await request.put('/api/ledger',{...auth,data:{revision:before.revision,ledger}})).status()).toBe(200);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 try{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');await page.getByLabel('Khóa truy cập').fill('synthetic-test-key-not-a-production-secret');await button('Đăng nhập').click();
  await expect(page.getByTestId('net-assets')).toContainText('800.000');
  await button('+ Mua cho mình').click();
  await page.getByLabel('Số tiền (VND)').fill('100000');await page.getByLabel('Ghi chú').fill('Synthetic own charge');
  await button('Lưu giao dịch').click();await expect(page.getByRole('status')).toContainText('Đã ghi giao dịch');
  await button('Tổng quan').click();await expect(page.getByTestId('net-assets')).toContainText('800.000');await expect(page.getByTestId('self-due')).toContainText('100.000');
  await button('Chờ bù').click();await expect(page.getByTestId('funding-self')).toContainText('100.000');
  await button('Bù debit').click();await expect(page.getByLabel('Số tiền (VND)')).toHaveValue('100000');
  await button('Lưu giao dịch').click();await expect(page.getByRole('status')).toContainText('Đã ghi giao dịch');await button('Tổng quan').click();
  await expect(page.getByTestId('self-due')).toContainText('0');await expect(page.getByTestId('net-assets')).toContainText('800.000');await expect(page.getByTestId('cash')).toContainText('1.100.000');
  await button('+ Cashback').click();await page.getByLabel('Số tiền (VND)').fill('50000');await button('Lưu giao dịch').click();await expect(page.getByRole('status')).toContainText('Đã ghi giao dịch');
  await button('Tổng quan').click();await expect(page.getByTestId('profit-realised')).toContainText('50.000');
  await button('Rút lãi').click();await page.getByLabel('Số tiền (VND)').fill('30000');await button('Lưu giao dịch').click();await expect(page.getByRole('status')).toContainText('Đã ghi giao dịch');
  await button('Tổng quan').click();await expect(page.getByTestId('profit-realised')).toContainText('50.000');await expect(page.getByTestId('profit-retained')).toContainText('20.000');
  await expect(page.getByTestId('profit-drawn')).toContainText('30.000');await expect(page.getByTestId('net-assets')).toContainText('820.000');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 }finally{
  const current=await(await request.get('/api/ledger',auth)).json() as LedgerRecord;
  expect((await request.put('/api/ledger',{...auth,data:{revision:current.revision,ledger:before.ledger}})).status()).toBe(200);
 }
});
