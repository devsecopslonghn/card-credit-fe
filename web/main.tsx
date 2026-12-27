import { createRoot } from 'react-dom/client';
import { useEffect, useState, type FormEvent } from 'react';
import { entryKinds, summarize, todayVN, type Card, type Entry, type EntryKind, type Ledger, type LedgerRecord } from '../shared/domain';
import './styles.css';

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const money = (value: number | null) => value === null ? 'Chưa rõ' : vnd.format(value);
const labels: Record<EntryKind, string> = {
  personal: 'Chi cá nhân bằng thẻ', for_other: 'Thanh toán hộ', opening_receivable: 'Khoản phải thu đã có trước mốc',
  reimbursement: 'Nhận tiền trả hộ', cashback_card: 'Cashback ghi có thẻ', cashback_cash: 'Cashback vào tài khoản',
  card_payment: 'Thanh toán dư nợ thẻ', card_fee: 'Phí / lãi thẻ', cash_income: 'Thu tiền khác',
  cash_expense: 'Chi cá nhân bằng tiền mặt', cash_adjustment: 'Điều chỉnh số dư tiền', card_adjustment: 'Điều chỉnh dư nợ'
};
const needsCard = new Set<EntryKind>(['personal','for_other','opening_receivable','cashback_card','cashback_cash','card_payment','card_fee','card_adjustment']);
const nullableNumber = (value: FormDataEntryValue | null) => value === null || value === '' ? null : Number(value);
const nullableText = (value: FormDataEntryValue | null) => value === null || value === '' ? null : String(value);
const id = () => crypto.randomUUID();

class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { credentials: 'same-origin', ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  const body = await response.json();
  if (!response.ok) throw new ApiError(response.status, body.error || 'Không thể kết nối');
  return body as T;
}
type Tab = 'overview' | 'entries' | 'settings';

function App() {
  const [record, setRecord] = useState<LedgerRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [month, setMonth] = useState(todayVN().slice(0,7));
  const [kind, setKind] = useState<EntryKind>('personal');
  const [selectedReceivable, setSelectedReceivable] = useState('');
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [cardForm, setCardForm] = useState(false);
  const [formKey, setFormKey] = useState(0);

  async function reload() {
    setError('');
    try { setRecord(await api<LedgerRecord>('/api/ledger')); }
    catch (e) {
      setRecord(null);
      if (!(e instanceof ApiError && e.status === 401)) setError(e instanceof Error ? e.message : 'Không thể kết nối');
    } finally { setLoading(false); }
  }
  useEffect(() => { void reload(); }, []);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      await api('/api/session', { method: 'POST', body: JSON.stringify({ token: form.get('token') }) });
      await reload();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể đăng nhập'); }
    finally { setBusy(false); }
  }
  async function save(ledger: Ledger, message: string) {
    if (!record || busy) return false;
    setBusy(true); setError(''); setNotice('');
    try {
      setRecord(await api<LedgerRecord>('/api/ledger', { method: 'PUT', body: JSON.stringify({ revision: record.revision, ledger }) }));
      setNotice(message);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setRecord(null);
      else if (e instanceof ApiError && e.status === 409) { await reload(); setError('Dữ liệu vừa được cập nhật ở nơi khác. Kiểm tra lại và lưu lần nữa.'); }
      else setError(e instanceof Error ? e.message : 'Không lưu được');
      return false;
    } finally { setBusy(false); }
  }
  async function logout() {
    try { await api('/api/session', { method: 'DELETE' }); setRecord(null); setNotice(''); }
    catch { setError('Không thể đăng xuất. Thử lại.'); }
  }
  if (loading) return <main className="login"><h1>Card Credit</h1><p>Đang kiểm tra phiên đăng nhập…</p></main>;
  if (!record) return <main className="login"><div className="brand">CC / PERSONAL LEDGER</div><h1>Kiểm soát<br/>dòng tiền.</h1><p>Dữ liệu tài chính dành riêng cho chủ sở hữu.</p>
    <form onSubmit={login}><label>Khóa truy cập<input name="token" type="password" required autoComplete="current-password" /></label><button disabled={busy}>Đăng nhập</button></form>
    {error && <p className="error" role="alert">{error}</p>}</main>;

  const ledger = record.ledger;
  const summary = summarize(ledger, month);
  const monthly = summary.monthly;
  const pending = summary.receivables.filter(r => r.remaining > 0);
  const dueCards = summary.cards.filter(c => c.card.dueDate !== null).sort((a,b) => (a.card.dueDate ?? '').localeCompare(b.card.dueDate ?? ''));
  const hasOpening = ledger.openingCash !== null && ledger.cards.length > 0;
  async function saveOpening(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    await save({ ...ledger, openingDate: String(f.get('openingDate')), openingCash: nullableNumber(f.get('openingCash')), monthlyPersonalBudget: nullableNumber(f.get('monthlyPersonalBudget')) }, 'Đã lưu mốc số dư.');
  }
  async function saveCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const openingDebt = nullableNumber(f.get('openingDebt'));
    const dueAmount = nullableNumber(f.get('dueAmount'));
    const card: Card = { id: editingCard?.id ?? id(), name: String(f.get('name')).trim(), openingDebt,
      debtBasis: openingDebt === null ? 'unknown' : f.get('debtBasis') === 'used-limit' ? 'used-limit' : 'outstanding',
      statementDay: nullableNumber(f.get('statementDay')), dueDate: nullableText(f.get('dueDate')),
      dueAmount, dueAsOf: nullableText(f.get('dueAsOf')) };
    const cards = editingCard ? ledger.cards.map(c => c.id === card.id ? card : c) : [...ledger.cards, card];
    if (await save({ ...ledger, cards }, 'Đã lưu thẻ.')) { setEditingCard(null); setCardForm(false); }
  }
  async function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const e: Entry = { id: id(), date: String(f.get('date')), kind, amount: Number(f.get('amount')), cardId: needsCard.has(kind) ? nullableText(f.get('cardId')) : null,
      commission: kind === 'for_other' || kind === 'opening_receivable' ? Number(f.get('commission') || 0) : 0,
      referenceId: kind === 'reimbursement' ? nullableText(f.get('referenceId')) : null, note: String(f.get('note') || '').trim() };
    if (await save({ ...ledger, entries: [...ledger.entries, e] }, 'Đã ghi giao dịch.')) { setFormKey(k => k+1); setSelectedReceivable(''); }
  }
  function exportLedger() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'card-credit-' + todayVN() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function restoreLedger(file: File | undefined) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as LedgerRecord;
      if (!parsed.ledger || !confirm('Thay thế toàn bộ sổ hiện tại bằng bản sao lưu? Hãy xuất bản hiện tại trước.')) return;
      await save(parsed.ledger, 'Đã khôi phục bản sao lưu.');
    } catch { setError('Không đọc được bản sao lưu JSON.'); }
  }
  function quickEntry(value: EntryKind, receivable = '') {
    setKind(value); setSelectedReceivable(receivable); setFormKey(k => k+1); setTab('entries');
  }
  return <div className="shell">
    <header><div><div className="brand">CC / PERSONAL LEDGER</div><h1>Card Credit</h1></div><button className="subtle" onClick={logout}>Đăng xuất</button></header>
    <nav aria-label="Điều hướng"><button aria-current={tab === 'overview' ? 'page' : undefined} onClick={() => setTab('overview')}>Tổng quan</button><button aria-current={tab === 'entries' ? 'page' : undefined} onClick={() => setTab('entries')}>Giao dịch</button><button aria-current={tab === 'settings' ? 'page' : undefined} onClick={() => setTab('settings')}>Thiết lập</button></nav>
    {error && <p className="error" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}
    {tab === 'overview' && <main>
      {!hasOpening && <section className="setup-banner"><h2>Bắt đầu bằng số dư hôm nay</h2><p>Thêm tiền hiện có, các thẻ và khoản phải thu ban đầu. Không cần nhập lại lịch sử.</p><button onClick={() => setTab('settings')}>Thiết lập mốc</button></section>}
      <section className="hero"><p className="eyebrow">TIỀN TỰ DO • SAU KHI DỰ PHÒNG TRẢ THẺ</p><strong className={summary.freeCash !== null && summary.freeCash < 0 ? 'negative' : ''} data-testid="free-cash">{money(summary.freeCash)}</strong>
        <p>{summary.freeCash === null ? 'Cần số dư tiền và toàn bộ dư nợ.' : summary.estimatedDebt > 0 ? 'Tạm tính từ dư nợ và hạn mức đã sử dụng; chưa trừ chi phí khác.' : 'Chưa trừ các chi phí sinh hoạt, nghĩa vụ khác.'}</p>
        <div className="hero-bottom"><span>Nếu thu đủ tiền mua hộ</span><b data-testid="cash-after">{money(summary.afterReceivables)}</b></div>
      </section>
      <section className="stats"><div><span>Tiền đang giữ</span><b data-testid="cash">{money(summary.cash)}</b></div><div><span>Dư nợ / dự phòng</span><b data-testid="debt">{money(summary.knownDebt)}{summary.missingDebt ? ' +' : ''}</b></div><div><span>Người khác còn nợ</span><b data-testid="receivables">{money(summary.outstandingReceivables)}</b></div></section>
      <div className="actions"><button onClick={() => quickEntry('personal')}>+ Chi cá nhân</button><button onClick={() => quickEntry('for_other')}>+ Mua hộ</button><button onClick={() => quickEntry('cashback_card')}>+ Cashback</button></div>
      <section className="panel"><div className="section-title"><h2>Đến hạn thanh toán</h2><button className="subtle" onClick={() => setTab('settings')}>Cập nhật sao kê</button></div>
        <p className="muted">Số tiền xác nhận lần cuối tại ngân hàng, không tự suy ra từ dư nợ.</p>
        {dueCards.length === 0 ? <p>Chưa có hạn thanh toán xác nhận.</p> : dueCards.map(({ card }) => <div className="list-row" key={card.id}><div><b>{card.name}</b><small>{card.dueDate} · Kiểm tra {card.dueAsOf ?? 'chưa rõ'}</small></div><b className={card.dueAmount && card.dueDate! < todayVN() ? 'negative' : ''}>{money(card.dueAmount)}</b></div>)}
        {ledger.cards.some(c => !c.dueDate) && <p className="muted">{ledger.cards.filter(c => !c.dueDate).length} thẻ chưa có hạn xác nhận.</p>}
      </section>
      <section className="panel"><h2>Khoản cần thu</h2>{pending.length === 0 ? <p>Không còn khoản phải thu.</p> : pending.map(r => <div className="list-row" key={r.entry.id}><div><b>{r.entry.note || 'Giao dịch hộ'}</b><small>{r.entry.date} · Đã nhận {money(r.received)}</small></div><div className="right"><b>{money(r.remaining)}</b><button className="text-button" onClick={() => quickEntry('reimbursement', r.entry.id)}>Nhận tiền</button></div></div>)}</section>
      <section className="panel"><div className="section-title"><h2>Tháng này</h2><input aria-label="Tháng báo cáo" type="month" value={month} onChange={e => setMonth(e.target.value)} /></div>
        <div className="month-grid"><div><span>Chi tiêu cá nhân</span><b data-testid="personal">{money(monthly.personalSpend)}</b></div><div><span>Thanh toán hộ</span><b>{money(monthly.thirdPartySpend)}</b></div><div><span>Cashback đã ghi có</span><b>{money(monthly.cashback)}</b></div><div><span>Hoa hồng cam kết</span><b>{money(monthly.commission)}</b></div><div><span>Phí/lãi thẻ</span><b>{money(monthly.cardFees)}</b></div><div><span>Cashback ròng (tạm tính)</span><b data-testid="net-cashback">{money(monthly.netCashback)}</b></div></div>
        {ledger.monthlyPersonalBudget !== null && <p className={monthly.personalSpend > ledger.monthlyPersonalBudget ? 'negative' : 'notice'}>Ngân sách chi cá nhân: {money(ledger.monthlyPersonalBudget)} · {monthly.personalSpend > ledger.monthlyPersonalBudget ? 'Vượt' : 'Còn'} {money(Math.abs(ledger.monthlyPersonalBudget - monthly.personalSpend))}</p>}
        <p className="muted">Chỉ tính giao dịch đã nhập từ mốc mở sổ; không tính khoản phải thu ban đầu thành chi tiêu hoặc lợi nhuận mới.</p></section>
      <section className="panel"><h2>Dư nợ từng thẻ</h2>{summary.cards.map(({card, outstanding, monthly: m}) => <div className="list-row" key={card.id}><div><b>{card.name}</b><small>{card.debtBasis === 'used-limit' ? 'Tạm tính theo hạn mức đã dùng' : card.debtBasis === 'unknown' ? 'Chưa có số dư ban đầu' : 'Theo sổ đã nhập'}</small><small>Cashback {money(m.cashback)} · Hoa hồng {money(m.commission)} · Phí {money(m.cardFees)} · Ròng {money(m.netCashback)}</small></div><b>{money(outstanding)}</b></div>)}</section>
    </main>}
    {tab === 'entries' && <main><section className="panel"><h2>Ghi giao dịch</h2><form onSubmit={addEntry} key={formKey}>
      <label>Loại giao dịch<select value={kind} onChange={e => { setKind(e.target.value as EntryKind); setSelectedReceivable(''); }}>{entryKinds.map(k => <option key={k} value={k}>{labels[k]}</option>)}</select></label>
      <div className="fields"><label>Ngày<input name="date" type="date" defaultValue={todayVN()} min={ledger.openingDate} required /></label><label>Số tiền (VND)<input name="amount" type="number" inputMode="numeric" step="1" min={kind.endsWith('_adjustment') ? undefined : 1} required /></label></div>
      {needsCard.has(kind) && <label>Thẻ<select name="cardId" required><option value="">Chọn thẻ</option>{ledger.cards.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      {(kind === 'for_other' || kind === 'opening_receivable') && <><label>Hoa hồng / giảm tiền thu<input name="commission" type="number" inputMode="numeric" defaultValue="0" min="0" step="1" required /></label>{kind === 'opening_receivable' && <p className="muted">Dùng khi giao dịch đã nằm trong dư nợ ban đầu nhưng người khác chưa trả. Không làm tăng dư nợ lần nữa.</p>}</>}
      {kind === 'reimbursement' && <label>Khoản phải thu<select name="referenceId" value={selectedReceivable} onChange={e => setSelectedReceivable(e.target.value)} required><option value="">Chọn khoản phải thu</option>{pending.map(r => <option value={r.entry.id} key={r.entry.id}>{r.entry.note || 'Mua hộ'} · {money(r.remaining)}</option>)}</select></label>}
      <label>Ghi chú<input name="note" maxLength={500} placeholder="Ví dụ: vé máy bay mua hộ" /></label><button disabled={busy}>Lưu giao dịch</button></form></section>
      <section className="panel"><h2>Lịch sử</h2>{ledger.entries.length === 0 && <p>Chưa có giao dịch.</p>}{[...ledger.entries].reverse().map(e => <div key={e.id} className="list-row"><div><b>{labels[e.kind]}</b><small>{e.date} · {ledger.cards.find(c => c.id === e.cardId)?.name ?? ''} {e.note}</small></div><div className="right"><b>{money(e.amount)}</b><button className="text-button danger" disabled={busy} onClick={() => { if (confirm('Xóa giao dịch này? Số dư sẽ được tính lại.')) void save({ ...ledger, entries: ledger.entries.filter(x => x.id !== e.id) }, 'Đã xóa giao dịch.'); }}>Xóa</button></div></div>)}</section>
    </main>}
    {tab === 'settings' && <main><section className="panel"><h2>Mốc số dư ban đầu</h2><p className="muted">Nhập số tiền đang giữ tại ngày mở sổ, chưa trừ khoản dự phòng. Các giao dịch sau mốc này sẽ cộng/trừ vào số dư.</p><form onSubmit={saveOpening} key={record.revision}><label>Ngày mở sổ<input name="openingDate" type="date" defaultValue={ledger.openingDate} required /></label><label>Tổng tiền trong tài khoản (VND)<input name="openingCash" type="number" inputMode="numeric" min="0" step="1" defaultValue={ledger.openingCash ?? ''} /></label><label>Ngân sách chi cá nhân hàng tháng (tùy chọn)<input name="monthlyPersonalBudget" type="number" inputMode="numeric" min="0" step="1" defaultValue={ledger.monthlyPersonalBudget ?? ''} /></label><button disabled={busy}>Lưu mốc số dư</button></form></section>
      <section className="panel"><div className="section-title"><h2>Thẻ tín dụng</h2><button className="subtle" onClick={() => { setEditingCard(null); setCardForm(true); }}>+ Thêm thẻ</button></div>
        {ledger.cards.map(c => <div className="list-row" key={c.id}><div><b>{c.name}</b><small>Sao kê ngày {c.statementDay ?? 'chưa rõ'} · Hạn {c.dueDate ?? 'chưa rõ'}</small></div><button className="text-button" onClick={() => { setEditingCard(c); setCardForm(true); }}>Sửa</button></div>)}
        {cardForm && <form onSubmit={saveCard} key={editingCard?.id ?? 'new'} className="card-form"><h3>{editingCard ? 'Sửa thẻ' : 'Thêm thẻ'}</h3>
          <label>Tên thẻ (không nhập số thẻ)<input name="name" maxLength={100} defaultValue={editingCard?.name ?? ''} required /></label>
          <label>Dư nợ tại mốc mở sổ (VND)<input name="openingDebt" type="number" inputMode="numeric" step="1" defaultValue={editingCard?.openingDebt ?? ''} placeholder="Để trống nếu chưa rõ" /></label>
          <label>Loại số liệu<select name="debtBasis" defaultValue={editingCard?.debtBasis === 'used-limit' ? 'used-limit' : 'outstanding'}><option value="outstanding">Dư nợ thực tế</option><option value="used-limit">Hạn mức đã dùng (ước tính)</option></select></label>
          <p className="muted">Không thay dư nợ mở sổ bằng số dư hôm nay nếu đã ghi giao dịch; ghi điều chỉnh thay vào đó.</p>
          <div className="fields"><label>Ngày sao kê hàng tháng<input name="statementDay" type="number" min="1" max="31" defaultValue={editingCard?.statementDay ?? ''} /></label><label>Hạn thanh toán thực tế<input name="dueDate" type="date" defaultValue={editingCard?.dueDate ?? ''} /></label></div>
          <div className="fields"><label>Số tiền còn đến hạn<input name="dueAmount" type="number" min="0" step="1" defaultValue={editingCard?.dueAmount ?? ''} /></label><label>Ngày kiểm tra sao kê<input name="dueAsOf" type="date" defaultValue={editingCard?.dueAsOf ?? ''} /></label></div>
          <div className="actions"><button disabled={busy}>Lưu thẻ</button><button type="button" className="subtle" onClick={() => setCardForm(false)}>Hủy</button></div></form>}
      </section>
      <section className="panel"><h2>Sao lưu &amp; khôi phục</h2><p>Xuất dữ liệu JSON về thiết bị riêng, không chia sẻ lên GitHub. Bản sao lưu chứa dữ liệu tài chính riêng tư.</p><div className="actions"><button onClick={exportLedger}>Xuất bản sao lưu</button><label className="file-button">Khôi phục JSON<input type="file" accept="application/json,.json" onChange={e => { void restoreLedger(e.target.files?.[0]); e.target.value = ''; }} /></label></div></section>
    </main>}
    <footer>Dữ liệu riêng · VNĐ · Không kết nối trực tiếp ngân hàng</footer>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App />);
