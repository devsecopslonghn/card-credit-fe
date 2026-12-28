import { createRoot } from 'react-dom/client';
import { useEffect, useState, type FormEvent } from 'react';
import { entryKinds, summarize, todayVN, type Card, type Entry, type EntryKind, type Ledger, type LedgerRecord } from '../shared/domain';
import { exportBackup, readBackup } from './backup';
import { CardList, ProfileEditor, productName, profileError, readProfile } from './profiles';
import { sensitiveText } from '../shared/validation';
import { RewardsPanel } from './rewards';
import { Glance, GlanceSettings } from './glance';
import { CardFocusList } from './card-focus';
import { paymentSchedule, rewardProgress, resolveTracking, nominalRewardEnd } from '../shared/tracking';
import './styles.css';

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const money = (value: number | null) => value === null ? 'Chưa rõ' : vnd.format(value);
const labels: Record<EntryKind, string> = {
  personal: 'Chi cá nhân bằng thẻ', self_purchase:'Mua cho mình bằng thẻ', self_topup:'Bù tiền từ debit', self_return:'Trả lại phần debit bù dư', profit_draw:'Rút lãi về debit', capital_in:'Bổ sung vốn', capital_out:'Rút vốn', refund: 'Hoàn tiền mua hàng', for_other: 'Thanh toán hộ', opening_receivable: 'Khoản phải thu đã có trước mốc',
  reimbursement: 'Nhận tiền trả hộ', cashback_card: 'Cashback ghi có thẻ', cashback_cash: 'Cashback vào tài khoản', cashback_reversal_card: 'Thu hồi cashback trên thẻ', cashback_reversal_cash: 'Thu hồi cashback từ tài khoản',
  card_payment: 'Thanh toán dư nợ thẻ', card_fee: 'Phí / lãi thẻ', cash_income: 'Thu tiền khác',
  cash_expense: 'Chi cá nhân bằng tiền mặt', cash_adjustment: 'Điều chỉnh số dư tiền', card_adjustment: 'Điều chỉnh dư nợ'
};
const needsCard = new Set<EntryKind>(['personal','self_purchase','for_other','opening_receivable','cashback_card','cashback_cash','cashback_reversal_card','cashback_reversal_cash','card_payment','card_fee','card_adjustment']);
const numberFromVnd = (value: FormDataEntryValue | null) => Number(String(value ?? '').replaceAll('.', ''));
const nullableNumber = (value: FormDataEntryValue | null) => value === null || value === '' ? null : numberFromVnd(value);
const maxVnd = 1_000_000_000_000;

function MoneyInput({ name, defaultValue, min = 0, max = maxVnd, placeholder, required }: {
  name: string; defaultValue?: number | ''; min?: number; max?: number; placeholder?: string; required?: boolean;
}) {
  const [raw, setRaw] = useState(String(defaultValue ?? ''));
  const [error, setError] = useState('');
  return <>
    <input name={name} type="text" inputMode="numeric" autoComplete="off" value={raw}
      required={required} placeholder={placeholder} maxLength={20}
      onChange={e => {
        const value = e.target.value;
        const amount = numberFromVnd(value);
        const message = !value ? '' : !/^-?(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)$/.test(value)
          ? 'Nhập số đồng nguyên, ví dụ 10000 hoặc 10.000.'
          : amount < min || amount > max ? 'Nhập từ ' + money(min) + ' đến ' + money(max) + '.' : '';
        e.target.setCustomValidity(message);
        setRaw(value);
        setError(message);
      }} />
    {raw && <small aria-hidden="true" className={error ? 'negative' : 'muted'}>{error || money(numberFromVnd(raw))}</small>}
  </>;
}
const nullableText = (value: FormDataEntryValue | null) => value === null || value === '' ? null : String(value);
const id = () => crypto.randomUUID();
const dateVN = (value: string) => value.split('-').reverse().join('/');
const entryHints: Partial<Record<EntryKind, string>> = {
  self_purchase:'Tăng dư nợ và khoản bản thân phải bù từ debit. Không ghi chi tiêu sinh hoạt hay lợi nhuận.',
  self_topup:'Chỉ ghi khi đã chuyển thật từ debit riêng vào quỹ tín dụng; không làm phát sinh doanh thu và chưa trả thẻ.',
  self_return:'Nếu ngân hàng hoàn tiền giao dịch đã tự bù, chuyển phần bù dư ra ngoài; không tính là rút lãi.',
  profit_draw:'Chỉ ghi khoản lời đã thực nhận và đã chuyển ra khỏi quỹ. Lãi giữ lại giảm, lịch sử lời không thay đổi.',
  capital_in:'Vốn thật bổ sung từ ngoài quỹ, không tính là cashback.',
  capital_out:'Rút vốn thật ra ngoài quỹ, không tính là chi phí hoặc rút lãi.',
  for_other: 'Chỉ ghi giao dịch mới sau mốc mở sổ. Khoản đã tính trong dư nợ ban đầu thì chọn “Khoản phải thu đã có trước mốc”.',
  opening_receivable: 'Chỉ nhập tiền còn phải thu tại ngày mở sổ, sau khi trừ hoa hồng và phần đã nhận. Không cộng lại dư nợ hoặc chi tiêu. Ghi chú riêng để phân biệt các khoản cùng số tiền.',
  refund: 'Chọn khoản mua gốc. Tiền hoàn giảm chi tiêu hoặc tiền phải thu và về đúng thẻ hay tài khoản đã dùng. Không ghi thêm cashback.',
  reimbursement: 'Ghi số tiền thực nhận vào tài khoản. Có thể nhận từng phần.',
  cashback_card: 'Chỉ ghi khi ngân hàng đã giảm dư nợ thẻ. Nếu tiền về tài khoản, chọn “Cashback vào tài khoản”.',
  cashback_cash: 'Chỉ ghi khi tiền đã về tài khoản. Chọn thẻ được thưởng để tính cashback ròng.',
  card_payment: 'Trừ cùng số tiền khỏi tài khoản và dư nợ thẻ. Kiểm tra lại khoản đến hạn trên sao kê sau khi trả.',
};

class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { credentials: 'same-origin', ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, body?.error || 'Không thể kết nối');
  if (!body) throw new Error();
  return body as T;
}
function explain(error: unknown) {
  if (!(error instanceof ApiError)) return 'Không thể kết nối. Tải lại sổ và kiểm tra trước khi nhập lại.';
  switch (error.status) {
    case 401: return 'Khóa truy cập không đúng.';
    case 403: return 'Yêu cầu bị từ chối. Hãy mở lại đúng địa chỉ của sổ.';
    case 413: return 'Sổ vượt giới hạn 8 MB. Dữ liệu cũ vẫn được giữ.';
    case 429: return 'Đã thử quá nhiều lần. Vui lòng chờ một phút rồi thử lại.';
    case 503: return 'Sổ chưa sẵn sàng. Kiểm tra cấu hình khóa truy cập.';
  }
  switch (error.message) {
    case 'Duplicate opening receivable': return 'Khoản phải thu đã có trong sổ. Nếu là hai khoản khác nhau, hãy dùng ghi chú riêng.';
    case 'Invalid purchase reference': return 'Kiểm tra giao dịch gốc, ngày ghi và các khoản hoàn tiền hoặc thu tiền đã liên kết.';
    case 'Invalid refund': return 'Kiểm tra số tiền hoàn và hoa hồng được hủy so với giao dịch gốc.';
    case 'Reimbursement exceeds the remaining receivable': return 'Số tiền đã thu vượt khoản còn phải thu. Kiểm tra giao dịch gốc và tiền hoàn.';
    case 'Invalid card': return 'Kiểm tra số dư, ngày và số tiền trên sao kê.';
    case 'Invalid transaction': return 'Kiểm tra số tiền, ngày mở sổ và ngày giao dịch.';
    default: return profileError(error.message) ?? 'Không thể lưu. Hãy kiểm tra dữ liệu và tải lại sổ.';
  }
}
type Tab = 'overview' | 'entries' | 'settings' | 'rewards' | 'funding';

function App() {
  const [record, setRecord] = useState<LedgerRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [month, setMonth] = useState(todayVN().slice(0,7));
  const [kind, setKind] = useState<EntryKind>('self_purchase');
  const [selectedReceivable, setSelectedReceivable] = useState('');
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [cardForm, setCardForm] = useState(false);
  const [formKey, setFormKey] = useState(0);

  function clearEditors() {
    setEditingCard(null);
    setCardForm(false);
    setSelectedReceivable('');
    setFormKey(k => k + 1);
    setNotice('');
  }
  function signedOut() {
    setRecord(null);
    clearEditors();
    setTab('overview');
    setKind('self_purchase');
    setError('');
  }
  async function reload() {
    setError('');
    try { setRecord(await api<LedgerRecord>('/api/ledger')); }
    catch (e) {
      signedOut();
      if (!(e instanceof ApiError && e.status === 401)) setError(explain(e));
    } finally { setLoading(false); }
  }
  useEffect(() => {
    void reload();
    if (!('BroadcastChannel' in window)) return;
    const channel = new BroadcastChannel('card-credit-session');
    channel.onmessage = () => window.location.reload();
    return () => channel.close();
  }, []);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      await api('/api/session', { method: 'POST', body: JSON.stringify({ token: form.get('token') }) });
      await reload();
    } catch (e) { setError(explain(e)); }
    finally { setBusy(false); }
  }
  async function save(ledger: Ledger, message: string) {
    if (!record || busy) return false;
    setBusy(true); setError(''); setNotice('');
    try {
      setRecord(await api<LedgerRecord>('/api/ledger', { method: 'PUT', body: JSON.stringify({ revision: record.revision, ledger }) }));
      setNotice(message);
      window.scrollTo(0, 0);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        signedOut();
        setError('Phiên đã hết hạn. Vui lòng đăng nhập lại.');
      } else if (e instanceof ApiError && e.status === 409) {
        clearEditors();
        await reload();
        invalid('Dữ liệu vừa được cập nhật ở nơi khác. Thay đổi này chưa được lưu. Hãy kiểm tra bản mới.');
      } else invalid(explain(e));
      return false;
    } finally { setBusy(false); }
  }
  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      await api('/api/session', { method: 'DELETE' });
      signedOut();
      if ('BroadcastChannel' in window) {
        const channel = new BroadcastChannel('card-credit-session');
        channel.postMessage('logout');
        channel.close();
      }
    } catch { setError('Không thể đăng xuất. Thử lại.'); }
    finally { setBusy(false); }
  }
  if (loading) return <main className="login"><h1>Card Credit</h1><p>Đang kiểm tra phiên đăng nhập…</p></main>;
  if (!record) return <main className="login"><div className="brand">CC / CREDIT FUND</div><h1>Kiểm soát<br/>dòng tiền.</h1><p>Dữ liệu tài chính dành riêng cho chủ sở hữu.</p>
    <form onSubmit={login}><label>Khóa truy cập<input name="token" type="password" required autoComplete="current-password" /></label><button disabled={busy}>Đăng nhập</button></form>
    {error && <p className="error" role="alert">{error}</p>}</main>;

  const ledger = record.ledger;
  const summary = summarize(ledger, month);
  const monthly = summary.monthly;
  const pending = summary.receivables.filter(r => r.remaining > 0);
  const selfDue=summary.selfFunding.filter(p=>p.remaining>0);
  const selfSurplus=summary.selfFunding.filter(p=>p.surplus>0);
  const selectedSelf=(kind==='self_topup'?selfDue:kind==='self_return'?selfSurplus:[]).find(p=>p.entry.id===selectedReceivable);
  const today = todayVN();
  const estimated = ledger.cards.some(c => c.debtBasis === 'used-limit');
  const refund = kind === 'refund' ? summary.refundable.find(p => p.entry.id === selectedReceivable) : undefined;
  const selected = refund ?? selectedSelf ?? pending.find(r => r.entry.id === selectedReceivable);
  const selectedAmount=kind==='self_return'?selectedSelf?.surplus:selected?.remaining;
  const missingRefund = kind === 'refund' && !summary.refundable.length;
  const byId = new Map(ledger.entries.map(entry => [entry.id, entry]));
  const adjustment = kind.endsWith('_adjustment');
  const openingReceivable = kind === 'opening_receivable';
  const missingCard = needsCard.has(kind) && !ledger.cards.length;
  const missingReceivable = kind === 'reimbursement' && !pending.length;
  const missingSelf=(kind==='self_topup'&&!selfDue.length)||(kind==='self_return'&&!selfSurplus.length);
  const withdrawalMax=kind==='profit_draw'?(summary.creditProfit.withdrawable??0):kind==='capital_out'?Math.max(0,(summary.freeCash??0)-summary.selfFundingSurplus):undefined;
  const hasOpening = summary.freeCash !== null;

  function navigate(next: Tab) {
    setTab(next);
    setError('');
    setNotice('');
    window.scrollTo(0, 0);
  }
  function invalid(message: string) {
    setNotice('');
    setError(message);
    window.scrollTo(0, 0);
  }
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
      statementDay: f.get('statementDay') ? Number(f.get('statementDay')) : null, dueDate: nullableText(f.get('dueDate')),
      dueAmount, dueAsOf: nullableText(f.get('dueAsOf')) };
    const payDays=f.get('paymentDays')?Number(f.get('paymentDays')):null;
    const observationStatus=f.get('observationStatus');
    const observationDate=nullableText(f.get('observationDate'));
    const observationEnd=nullableText(f.get('observationEnd'));
    if(observationStatus&&(!observationDate||!['full','zero'].includes(String(observationStatus))))return invalid('Cần ngày xác nhận tiến độ cashback.');
    if(editingCard?.tracking||(editingCard&&(resolveTracking(editingCard).tracking.paymentDays!==null||resolveTracking(editingCard).tracking.observation!==null))||payDays!==null||observationStatus){
      card.tracking={paymentDays:payDays,observation:observationStatus==='full'||observationStatus==='zero'?
       {status:observationStatus,asOf:observationDate!,cycleEnd:observationEnd??nominalRewardEnd(card.name,card.statementDay,observationDate!)}:null};
    }
    if (!card.name) return invalid('Hãy nhập tên gợi nhớ cho thẻ.');
    if ((card.dueDate || card.dueAmount !== null || card.dueAsOf) && (!card.dueDate || card.dueAmount === null || !card.dueAsOf)) {
      return invalid('Cần đủ hạn thanh toán, số tiền còn đến hạn và ngày kiểm tra. Nếu chưa có sao kê, để trống cả ba ô.');
    }
    if (sensitiveText(card.name)) return invalid('Chỉ nhập tên gợi nhớ, không dùng số thẻ hoặc thông tin bảo mật.');
    try {
      const profile = readProfile(f, editingCard?.profile);
      if (profile) card.profile = profile;
    } catch (error) {
      return invalid(profileError(error instanceof Error ? error.message : '') ?? 'Kiểm tra lại hồ sơ sản phẩm.');
    }
    const cards = editingCard ? ledger.cards.map(c => c.id === card.id ? card : c) : [...ledger.cards, card];
    if (await save({ ...ledger, cards }, 'Đã lưu thẻ.')) { setEditingCard(null); setCardForm(false); }
  }
  async function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const amount = numberFromVnd(f.get('amount')) * (adjustment && f.get('direction') === 'decrease' ? -1 : 1);
    const commission = kind === 'for_other' || kind === 'refund' ? numberFromVnd(f.get('commission')) : 0;
    if(withdrawalMax!==undefined&&amount>withdrawalMax)return invalid('Khoản rút vượt số tiền được xác minh có thể rút.');
    if(selectedSelf&&amount>(kind==='self_return'?selectedSelf.surplus:selectedSelf.remaining))return invalid('Số tiền vượt khoản tự bù còn thiếu hoặc phần bù dư.');
    if (commission > 0 && commission > amount) return invalid('Hoa hồng không được vượt số tiền mua hộ.');
    const e: Entry = { id: id(), date: openingReceivable ? ledger.openingDate : String(f.get('date')), kind, amount, cardId: needsCard.has(kind) ? nullableText(f.get('cardId')) : null,
      commission,
      referenceId: (['reimbursement','refund','self_topup','self_return'].includes(kind)) ? nullableText(f.get('referenceId')) : null, note: String(f.get('note') || '').trim() };
    if (await save({ ...ledger, entries: [...ledger.entries, e] }, 'Đã ghi giao dịch.')) { setFormKey(k => k+1); setSelectedReceivable(''); }
  }
  async function exportLedger() {
    if (busy || !record) return;
    setBusy(true); setNotice(''); setError('');
    try {
      const current = await api<LedgerRecord>('/api/ledger');
      if (current.revision !== record.revision) {
        clearEditors();
        setRecord(current);
      }
      await exportBackup(current);
      setNotice('Đã xuất bản sao lưu phiên bản ' + current.revision + '.');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) signedOut();
      invalid('Không xuất được sổ. Kiểm tra phiên đăng nhập và kết nối.');
    } finally { setBusy(false); }
  }
  async function restoreLedger(file: File | undefined) {
    if (!file || busy || !record) return;
    setBusy(true); setNotice(''); setError('');
    try {
      const { record: backup, legacy } = await readBackup(file);
      const { cards, entries, openingDate } = backup.ledger;
      const backedUp = new Set(cards.filter(c => c.profile).map(c => c.id));
      const missing = ledger.cards.filter(c => c.profile && !backedUp.has(c.id)).length;
      const warning = (legacy ? 'Bản cũ không có mã kiểm tra. ' : '') +
        (missing ? 'Sẽ mất ' + missing + ' hồ sơ sản phẩm hiện có. ' : '');
      if (!confirm(warning + 'Khôi phục sổ ngày ' + dateVN(openingDate) + ' gồm ' + cards.length + ' thẻ, ' + entries.length +
          ' giao dịch? Toàn bộ ' + ledger.entries.length + ' giao dịch hiện tại sẽ bị thay thế. Hãy xuất bản hiện tại trước.')) return;
      if (await save(backup.ledger, 'Đã khôi phục bản sao lưu.')) {
        setEditingCard(null); setCardForm(false); setSelectedReceivable(''); setFormKey(k => k + 1);
      }
    } catch { invalid('Bản sao lưu không hợp lệ, bị thay đổi hoặc quá lớn. Sổ hiện tại được giữ nguyên.'); }
    finally { setBusy(false); }
  }
  function quickEntry(value: EntryKind, receivable = '') {
    setKind(value); setSelectedReceivable(receivable); setFormKey(k => k+1); navigate('entries');
  }
  return <div className="shell">
    <header><div><div className="brand">CC / CREDIT FUND</div><h1>Card Credit</h1></div><button className="subtle" disabled={busy} onClick={logout}>Đăng xuất</button></header>
    <nav aria-label="Điều hướng"><button aria-current={tab === 'overview' ? 'page' : undefined} onClick={() => navigate('overview')}>Tổng quan</button><button aria-current={tab === 'funding' ? 'page' : undefined} onClick={() => navigate('funding')}>Chờ bù</button><button aria-current={tab === 'entries' ? 'page' : undefined} onClick={() => navigate('entries')}>Giao dịch</button><button aria-current={tab === 'rewards' ? 'page' : undefined} onClick={() => navigate('rewards')}>Cashback</button><button aria-current={tab === 'settings' ? 'page' : undefined} aria-label="Thiết lập" onClick={() => navigate('settings')}>Thẻ</button></nav>
    {error && <p className="error" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}
    {tab === 'overview' && <main className="credit-overview">
      {!hasOpening && <section className="setup-banner"><h2>Hoàn tất số dư ban đầu</h2><p>{ledger.openingCash === null && 'Còn thiếu số dư tiền tại mốc. '}{!ledger.cards.length ? 'Cần thêm thẻ và dư nợ.' : summary.missingDebt > 0 && <>{summary.missingDebt} thẻ chưa có dư nợ tại mốc.</>}</p><button onClick={() => navigate('settings')}>Thiết lập mốc</button></section>}
      <section className="hero"><p className="eyebrow">TÀI SẢN RÒNG QUỸ TÍN DỤNG</p><strong className={summary.netLedgerAssets !== null && summary.netLedgerAssets < 0 ? 'negative' : ''} data-testid="net-assets">{money(summary.netLedgerAssets)}</strong>
        <p>{summary.freeCash === null ? 'Cần số dư tiền và toàn bộ dư nợ.' : estimated ? 'Tạm tính vì có thẻ dùng hạn mức đã sử dụng để ước tính dư nợ.' : 'Bao gồm vốn mở sổ và các khoản cần thu/bù, không phải lãi.'}</p>
        <div className="hero-bottom"><span>Tiền sau dự phòng trả thẻ</span><b data-testid="free-cash">{money(summary.freeCash)}</b></div><div className="hero-bottom"><span>Nếu thu đủ tiền mua hộ</span><b data-testid="cash-after">{money(summary.afterReceivables)}</b></div>
      </section>
      <section className="stats"><div><span>Tiền đang giữ</span><b data-testid="cash">{money(summary.cash)}</b></div><div><span>{summary.missingDebt || !ledger.cards.length ? 'Dư nợ đã biết' : estimated ? 'Dư nợ tạm tính' : 'Dự phòng trả thẻ'}</span><b data-testid="debt">{money(ledger.cards.length > summary.missingDebt ? summary.knownDebt : null)}</b></div><div><span>Người khác còn nợ</span><b data-testid="receivables">{money(summary.outstandingReceivables)}</b></div><div><span>Bản thân cần bù</span><b data-testid="self-due">{money(summary.outstandingSelfFunding)}</b></div></section>
      <section className="panel profit-focus"><div className="section-title"><h2>Lãi từ ngày mở sổ</h2><button className="subtle" onClick={()=>quickEntry('profit_draw')}>Rút lãi</button></div><div className="month-grid"><div><span>Lãi ròng thực nhận</span><b data-testid="profit-realised">{money(summary.creditProfit.realised)}</b></div><div><span>Lãi đã rút</span><b data-testid="profit-drawn">{money(summary.creditProfit.withdrawn)}</b></div><div><span>Lãi chưa rút</span><b data-testid="profit-retained">{money(summary.creditProfit.retained)}</b></div><div><span>Lãi có thể rút sau dự phòng</span><b>{money(summary.creditProfit.withdrawable)}</b></div></div><p className="muted">Vốn ròng mở sổ chưa xác định phần lãi cũ. Chỉ cashback đã thực nhận được tính; điểm và dự kiến không tính.</p></section>
      <div className="actions quick"><button onClick={() => quickEntry('self_purchase')}>+ Mua cho mình</button><button onClick={() => quickEntry('for_other')}>+ Mua hộ</button><button onClick={() => quickEntry('cashback_card')}>+ Cashback</button><button onClick={() => quickEntry('card_payment')}>+ Trả thẻ</button></div>
      <section className="panel"><div className="section-title"><h2>Thẻ · Hạn &amp; cashback</h2><button className="subtle" onClick={() => navigate('settings')}>Cập nhật sao kê</button></div>
        <CardFocusList asOf={today} cards={summary.cards.map(({card,outstanding})=>({name:card.name,outstanding,debtBasis:card.debtBasis,dueDate:card.dueDate,dueAsOf:card.dueAsOf,dueAmount:card.dueAmount,schedule:paymentSchedule(card,today),rewardProgress:rewardProgress(ledger,card,today)}))}/>
      </section>
      <section className="panel"><div className="section-title"><h2>Báo cáo hoạt động tháng</h2><input aria-label="Tháng báo cáo" type="month" value={month} onChange={e => setMonth(e.target.value || today.slice(0, 7))} /></div>
        <div className="month-grid"><div><span>Thanh toán hộ</span><b>{money(monthly.thirdPartySpend)}</b></div><div><span>Đã thu tiền mua hộ</span><b>{money(monthly.reimbursements)}</b></div><div><span>Cashback đã ghi có</span><b>{money(monthly.cashback)}</b></div><div><span>Hoa hồng cam kết</span><b>{money(monthly.commission)}</b></div><div><span>Phí/lãi thẻ</span><b>{money(monthly.cardFees)}</b></div><div><span>Cashback ròng</span><b data-testid="net-cashback">{money(monthly.netCashback)}</b></div></div>
        <details open={ledger.monthlyPersonalBudget!==null||ledger.entries.some(e=>e.kind==='personal'||e.kind==='cash_expense')}><summary>Dữ liệu chi cá nhân cũ (không thuộc quỹ)</summary><p>Chi cá nhân đã ghi cũ: <b data-testid="personal">{money(monthly.personalSpend)}</b></p>{ledger.monthlyPersonalBudget !== null && <p className={monthly.personalSpend > ledger.monthlyPersonalBudget ? 'negative' : 'notice'}>Ngân sách chi cá nhân: {money(ledger.monthlyPersonalBudget)} · {monthly.personalSpend > ledger.monthlyPersonalBudget ? 'Vượt' : 'Còn'} {money(Math.abs(ledger.monthlyPersonalBudget - monthly.personalSpend))}</p>}</details>
        <p className="muted">Tính từ mốc mở sổ. Tiền hoàn giảm chi tiêu vào tháng nhận. Khoản phải thu ban đầu không làm tăng chi tiêu hoặc lợi nhuận.</p></section>
      <section className="panel"><h2>Dư nợ từng thẻ</h2>{summary.cards.map(({card, outstanding, monthly: m}) => <div className="list-row" key={card.id}><div><b>{card.name}</b>{productName(card.profile) && <small>{productName(card.profile)}</small>}<small>{card.debtBasis === 'used-limit' ? 'Tạm tính theo hạn mức đã dùng' : card.debtBasis === 'unknown' ? 'Chưa có số dư ban đầu' : 'Theo sổ đã nhập'}</small><small>Tháng {month.slice(5)}/{month.slice(0, 4)} · Cashback {money(m.cashback)} · Hoa hồng {money(m.commission)} · Phí {money(m.cardFees)} · Ròng {money(m.netCashback)}</small></div><b>{outstanding !== null && outstanding < 0 ? <>Dư có<br/>{money(-outstanding)}</> : money(outstanding)}</b></div>)}</section>
    </main>}
    {tab === 'funding' && <main className="credit-funding">
      <section className="panel"><h2>Người khác phải trả</h2><p className="muted">Các khoản mua hộ sau hoa hồng; không gồm phần tự bù.</p><strong data-testid="funding-others">{money(summary.outstandingReceivables)}</strong>{!pending.length&&<p>Không còn khoản phải thu.</p>}{pending.map(r=><div className="list-row" key={r.entry.id}><div><b>{r.entry.note||'Mua hộ'}</b><small>{ledger.cards.find(c=>c.id===r.entry.cardId)?.name} · {dateVN(r.entry.date)}</small></div><div className="right"><b>{money(r.remaining)}</b><button className="text-button" onClick={()=>quickEntry('reimbursement',r.entry.id)}>Nhận tiền</button></div></div>)}</section>
      <section className="panel"><div className="section-title"><h2>Bản thân cần bù từ debit</h2><button className="subtle" onClick={()=>quickEntry('self_purchase')}>+ Mua cho mình</button></div><p className="muted">Không ghi ngân sách sinh hoạt. Chỉ theo dõi khoản phải tự chuyển trả vào quỹ tín dụng.</p><strong data-testid="funding-self">{money(summary.outstandingSelfFunding)}</strong>{!selfDue.length&&<p>Đã bù đủ các giao dịch đã ghi.</p>}{selfDue.map(r=><div className="list-row" key={r.entry.id}><div><b>{r.entry.note||'Mua cho mình'}</b><small>{ledger.cards.find(c=>c.id===r.entry.cardId)?.name} · {dateVN(r.entry.date)} · Đã bù {money(r.funded)}</small></div><div className="right"><b>{money(r.remaining)}</b><button className="text-button" onClick={()=>quickEntry('self_topup',r.entry.id)}>Bù debit</button></div></div>)}</section>
      {selfSurplus.length>0&&<section className="panel"><h2>Tiền tự bù dư cần trả lại</h2><p>Do giao dịch được hoàn sau khi đã bù tiền. Khoản này không phải lãi.</p>{selfSurplus.map(r=><div className="list-row" key={r.entry.id}><b>{r.entry.note||'Mua cho mình'}</b><div className="right"><b>{money(r.surplus)}</b><button className="text-button" onClick={()=>quickEntry('self_return',r.entry.id)}>Trả lại</button></div></div>)}</section>}
      <section className="panel"><h2>Chuyển vốn &amp; rút lãi</h2><p>Vốn vào: {money(summary.creditProfit.capitalIn)} · vốn ra: {money(summary.creditProfit.capitalOut)} · lãi đã rút: {money(summary.creditProfit.withdrawn)}</p><div className="actions"><button onClick={()=>quickEntry('capital_in')}>Bổ sung vốn</button><button className="subtle" onClick={()=>quickEntry('capital_out')}>Rút vốn</button><button className="subtle" onClick={()=>quickEntry('profit_draw')}>Rút lãi</button></div></section>
    </main>}
    {tab === 'entries' && <main><section className="panel"><h2>Ghi giao dịch</h2><form onSubmit={addEntry} key={formKey}>
      <label>Loại giao dịch<select value={kind} onChange={e => quickEntry(e.target.value as EntryKind)}>{entryKinds.map(k => <option key={k} value={k}>{labels[k]}</option>)}</select></label>
      {entryHints[kind] && <p className="muted">{entryHints[kind]}</p>}
      {missingCard && <button type="button" className="subtle" onClick={() => navigate('settings')}>Thêm thẻ trước khi ghi</button>}
      {missingReceivable && <p>Không còn khoản phải thu.</p>}
      {kind === 'reimbursement' && !missingReceivable && <label>Khoản phải thu<select name="referenceId" value={selectedReceivable} onChange={e => setSelectedReceivable(e.target.value)} required>
        <option value="">Chọn khoản phải thu</option>
        {pending.map(r => <option value={r.entry.id} key={r.entry.id}>{r.entry.note || 'Mua hộ'} · {money(r.remaining)} · {dateVN(r.entry.date)} · {ledger.cards.find(c => c.id === r.entry.cardId)?.name}</option>)}
      </select></label>}
      {missingSelf&&<p>Không có khoản tự bù hoặc bù dư tương ứng.</p>}
      {(kind==='self_topup'||kind==='self_return')&&!missingSelf&&<label>Khoản tự bù<select aria-label="Khoản tự bù" name="referenceId" value={selectedReceivable} onChange={e=>setSelectedReceivable(e.target.value)} required><option value="">Chọn khoản</option>{(kind==='self_topup'?selfDue:selfSurplus).map(r=><option key={r.entry.id} value={r.entry.id}>{r.entry.note||'Mua cho mình'} · {money(kind==='self_topup'?r.remaining:r.surplus)}</option>)}</select></label>}
      {withdrawalMax!==undefined&&<p className="muted">Khoản có thể rút theo số liệu đã biết: {money(withdrawalMax)}</p>}
      {missingRefund && <p>Không có giao dịch mua hàng còn có thể hoàn.</p>}
      {kind === 'refund' && !missingRefund && <label>Giao dịch mua gốc<select name="referenceId" value={selectedReceivable} onChange={e => setSelectedReceivable(e.target.value)} required>
        <option value="">Chọn giao dịch gốc</option>
        {[...summary.refundable].reverse().map(p => <option value={p.entry.id} key={p.entry.id}>{p.entry.note || labels[p.entry.kind]} · {money(p.remaining)} · {dateVN(p.entry.date)} · {ledger.cards.find(c => c.id === p.entry.cardId)?.name ?? 'Tiền mặt'}</option>)}
      </select></label>}
      {refund && refund.commission > 0 && <label>Hoa hồng hủy theo tiền hoàn<MoneyInput key={selectedReceivable} name="commission" max={refund.commission} placeholder="Nhập 0 nếu giữ hoa hồng" required /></label>}
      {adjustment && <label>Hướng điều chỉnh<select name="direction"><option value="increase">Tăng</option><option value="decrease">Giảm</option></select></label>}
      <div className="fields">
        <label>Ngày<input name="date" type="date" defaultValue={openingReceivable ? ledger.openingDate : today} min={selected?.entry.date ?? ledger.openingDate} max={today} readOnly={openingReceivable} required /></label>
        <label>Số tiền (VND)<MoneyInput key={selectedReceivable} name="amount" min={1} defaultValue={selectedAmount} max={selectedAmount??withdrawalMax} required /></label>
      </div>
      {needsCard.has(kind) && !missingCard && <label>Thẻ<select name="cardId" required defaultValue={ledger.cards.length === 1 ? ledger.cards[0].id : ''}><option value="">Chọn thẻ</option>{ledger.cards.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      {kind === 'for_other' && <label>Hoa hồng / giảm tiền thu<MoneyInput name="commission" placeholder="0" /></label>}
      <label>Ghi chú<input name="note" maxLength={500} placeholder="Ví dụ: vé máy bay mua hộ" /></label><button disabled={busy || missingCard || missingReceivable || missingRefund || missingSelf || withdrawalMax===0}>Lưu giao dịch</button></form></section>
      <section className="panel"><h2>Lịch sử</h2>{ledger.entries.length === 0 && <p>Chưa có giao dịch.</p>}{[...ledger.entries].reverse().map(e => <div key={e.id} className="list-row"><div><b>{labels[e.kind]}</b><small>{dateVN(e.date)} · {ledger.cards.find(c => c.id === (e.cardId ?? byId.get(e.referenceId ?? '')?.cardId))?.name} {e.referenceId && byId.get(e.referenceId)?.note} {e.note}</small></div><div className="right"><b>{money(e.amount)}</b><button className="text-button danger" disabled={busy} onClick={() => { if (confirm('Xóa giao dịch này? Số dư sẽ được tính lại.')) void save({ ...ledger, entries: ledger.entries.filter(x => x.id !== e.id), ...(ledger.rewards?{rewards:{...ledger.rewards,facts:ledger.rewards.facts.filter(f=>f.entryId!==e.id)}}:{}) }, 'Đã xóa giao dịch.'); }}>Xóa</button></div></div>)}</section>
    </main>}
    {tab === 'rewards' && <main><RewardsPanel ledger={ledger} busy={busy} save={save} /></main>}
    {tab === 'settings' && <main><GlanceSettings api={api} /><section className="panel"><h2>Mốc số dư ban đầu</h2><p className="muted">Nhập số tiền đang giữ tại ngày mở sổ, chưa trừ khoản dự phòng. Nếu đã ghi giao dịch, hãy dùng điều chỉnh để cập nhật số dư hiện tại.</p><form onSubmit={saveOpening} key={record.revision}><label>Ngày mở sổ<input name="openingDate" type="date" defaultValue={ledger.openingDate} max={today} required /></label><label>Tổng tiền trong tài khoản (VND)<MoneyInput name="openingCash" placeholder="Để trống nếu chưa rõ" defaultValue={ledger.openingCash ?? ''} min={-maxVnd} /></label><details><summary>Ngân sách cá nhân cũ (không thuộc quỹ tín dụng)</summary><label>Ngân sách chi cá nhân hàng tháng (tùy chọn)<MoneyInput name="monthlyPersonalBudget" defaultValue={ledger.monthlyPersonalBudget ?? ''} /></label></details><button disabled={busy}>Lưu mốc số dư</button></form></section>
      <section className="panel"><div className="section-title"><h2>Thẻ tín dụng</h2><button className="subtle" onClick={() => { setEditingCard(null); setCardForm(true); }}>+ Thêm thẻ</button></div>
        <CardList key={record.revision} cards={ledger.cards} onEdit={card => { setEditingCard(card); setCardForm(true); }} />
        {cardForm && <form onSubmit={saveCard} key={editingCard ? 'edit:' + editingCard.id : 'new'} className="card-form"><h3>{editingCard ? 'Sửa thẻ' : 'Thêm thẻ'}</h3>
          <label>Tên thẻ (không nhập số thẻ)<input name="name" autoFocus maxLength={100} defaultValue={editingCard?.name ?? ''} required /></label>
          <label>Dư nợ tại mốc mở sổ (VND)<MoneyInput name="openingDebt" defaultValue={editingCard?.openingDebt ?? ''} placeholder="Để trống nếu chưa rõ" min={-maxVnd} /></label>
          <label>Loại số liệu<select name="debtBasis" defaultValue={editingCard?.debtBasis === 'used-limit' ? 'used-limit' : 'outstanding'}><option value="outstanding">Dư nợ thực tế</option><option value="used-limit">Hạn mức đã dùng (ước tính)</option></select></label>
          <p className="muted">Không thay dư nợ mở sổ bằng số dư hôm nay nếu đã ghi giao dịch; ghi điều chỉnh thay vào đó.</p>
          <p className="muted">Nếu có sao kê, nhập đủ hạn thanh toán, số tiền còn đến hạn (kể cả 0) và ngày kiểm tra tại ngân hàng.</p>
          <div className="fields"><label>Ngày sao kê hàng tháng<input name="statementDay" type="number" inputMode="numeric" min="1" max="31" defaultValue={editingCard?resolveTracking(editingCard).statementDay??'':''} /></label><label>Hạn thanh toán thực tế<input name="dueDate" type="date" defaultValue={editingCard?.dueDate ?? ''} /></label></div>
          <div className="fields"><label>Số tiền còn đến hạn<MoneyInput name="dueAmount" defaultValue={editingCard?.dueAmount ?? ''} /></label><label>Ngày kiểm tra sao kê<input name="dueAsOf" type="date" max={today} defaultValue={editingCard?.dueAsOf ?? ''} /></label></div>
          <div className="fields"><label>Số ngày từ sao kê đến hạn<input name="paymentDays" type="number" min="1" max="60" defaultValue={editingCard?resolveTracking(editingCard).tracking.paymentDays??'':''}/></label>
          <label>Tiến độ cashback chủ thẻ xác nhận<select name="observationStatus" defaultValue={editingCard?resolveTracking(editingCard).tracking.observation?.status??'':''}><option value="">Chưa rõ</option><option value="full">Đã full</option><option value="zero">0 · chưa có thưởng</option></select></label>
          <label>Ngày xác nhận cashback<input name="observationDate" type="date" max={today} defaultValue={editingCard?resolveTracking(editingCard).tracking.observation?.asOf??'':''}/></label>
          <label>Chốt kỳ cashback (nếu biết)<input name="observationEnd" type="date" defaultValue={editingCard?resolveTracking(editingCard).tracking.observation?.cycleEnd??'':''}/></label></div>
          <p className="muted">Ngày hạn theo lịch chỉ là dự kiến. Trạng thái cashback do chủ thẻ báo, không cộng vào tiền và lãi thực nhận.</p>
          <ProfileEditor profile={editingCard?.profile} today={today} />
          <div className="actions"><button disabled={busy}>Lưu thẻ</button><button type="button" className="subtle" onClick={() => setCardForm(false)}>Hủy</button></div></form>}
      </section>
      {!!ledger.cards.length && <section className="panel"><h2>Khoản mua hộ trước mốc</h2>
        <p className="muted">Với khoản đã tính vào dư nợ ban đầu, chỉ ghi tiền còn phải thu. Không ghi thêm giao dịch mua hộ.</p>
        <button type="button" className="subtle" onClick={() => quickEntry('opening_receivable')}>+ Khoản phải thu ban đầu</button>
      </section>}
      <section className="panel"><h2>Sao lưu &amp; khôi phục</h2><p>Xuất dữ liệu JSON về thiết bị riêng, không chia sẻ lên GitHub. Bản sao lưu chứa dữ liệu tài chính riêng tư.</p><div className="actions"><button disabled={busy} onClick={exportLedger}>Xuất bản sao lưu</button><label className="file-button">Khôi phục JSON<input type="file" disabled={busy} accept="application/json,.json" onChange={e => { void restoreLedger(e.target.files?.[0]); e.target.value = ''; }} /></label></div></section>
    </main>}
    <footer>Dữ liệu riêng · VNĐ · Không kết nối trực tiếp ngân hàng</footer>
  </div>;
}
const isGlance = window.location.pathname === '/glance' || window.location.pathname === '/glance/';
createRoot(document.getElementById('root')!).render(isGlance ? <Glance /> : <App />);
