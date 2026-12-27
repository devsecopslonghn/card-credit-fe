import { useEffect, useState } from 'react';
import type { GlanceOverview } from '../shared/glance';
import './glance.css';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const money = (value: number | null) => value === null ? 'Chưa rõ' : currency.format(value);
const date = (value: string) => value.split('-').reverse().join('/');
const secretPattern = /^ccg_[A-Za-z0-9_-]{43}$/;
const secret = () => window.location.hash.slice(1);

export function Glance() {
  const [key, setKey] = useState(secret);
  const [data, setData] = useState<GlanceOverview | null>(null);
  const [problem, setProblem] = useState('');
  const [updated, setUpdated] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const change = () => { setData(null); setUpdated(null); setKey(secret()); };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    if (!secretPattern.test(key)) {
      setData(null); setUpdated(null); setProblem('Mở đúng link riêng đã tạo trong Card Credit.'); setLoading(false);
      return;
    }
    let current = true;
    let request: AbortController | null = null;
    async function read() {
      if (request || document.visibilityState === 'hidden') return;
      request = new AbortController();
      setLoading(true);
      try {
        const response = await fetch('/api/glance', { credentials: 'omit', cache: 'no-store',
          headers: { Authorization: 'Bearer ' + key }, signal: request.signal });
        if (response.status === 401) throw new Error('Link không hợp lệ hoặc đã bị thu hồi.');
        if (!response.ok) throw new Error('Không thể tải dữ liệu. Hãy thử lại.');
        const body = await response.json() as GlanceOverview;
        if (current) { setData(body); setUpdated(new Date()); setProblem(''); }
      } catch (error) {
        if (current) { setData(null); setUpdated(null); setProblem(error instanceof Error && error.name !== 'TypeError' ? error.message : 'Mất kết nối. Không hiển thị số dư cũ.'); }
      } finally {
        request = null;
        if (current) setLoading(false);
      }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void read(); };
    void read();
    const interval = window.setInterval(() => void read(), 60_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    return () => {
      current = false; request?.abort();
      clearInterval(interval); document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
    };
  }, [key, refresh]);

  const due = data?.cards.filter(c => c.dueDate && c.dueAsOf && c.dueAmount !== null)
    .sort((a,b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')) ?? [];
  const estimated = Boolean(data?.cards.some(c => c.debtBasis === 'used-limit'));
  return <div className="glance-shell">
    <header className="glance-head">
      <div><div className="glance-brand"><span>CC</span> CARD CREDIT</div><h1>Dòng tiền</h1>
        <p className="glance-time" role="status">{updated ? 'Cập nhật ' + updated.toLocaleTimeString('vi-VN', {hour:'2-digit', minute:'2-digit', timeZone:'Asia/Ho_Chi_Minh'}) + ' · ' + date(data!.asOf) : 'Dashboard riêng · Chỉ đọc'}</p></div>
      <button className="glance-refresh" onClick={() => setRefresh(n => n+1)} disabled={loading || !secretPattern.test(key)} aria-label="Làm mới dữ liệu"><span aria-hidden="true">↻</span></button>
    </header>
    <main className="glance-main">
      {problem ? <section className="glance-message" role="alert"><h2>Chưa có dữ liệu</h2><p>{problem}</p></section> : !data ? <section className="glance-message" role="status">Đang đọc sổ thẻ…</section> : <>
        <section className="glance-hero">
          <div className="glance-kicker">CÒN CÓ THỂ SỬ DỤNG <span>VND</span></div>
          <strong data-testid="glance-free" className={data.freeCash !== null && data.freeCash < 0 ? 'glance-warn' : ''}>{money(data.freeCash)}</strong>
          <p>Tiền đang có trừ toàn bộ dư nợ{estimated ? ' (tạm tính)' : ''}.</p>
          <div className="glance-divider" />
          <div className="glance-projection"><span>Nếu thu đủ tiền mua hộ</span><b>{money(data.afterReceivables)}</b></div>
        </section>
        <section className="glance-grid" aria-label="Số dư">
          <article><span>Tiền đang giữ</span><b data-testid="glance-cash">{money(data.cash)}</b></article>
          <article><span>{data.missingDebt || !data.cardCount ? 'Dư nợ đã biết' : estimated ? 'Dư nợ tạm tính' : 'Tổng dư nợ'}</span><b data-testid="glance-debt">{money(data.cardCount > data.missingDebt ? data.knownDebt : null)}</b></article>
          <article><span>Tiền chờ nhận</span><b>{money(data.outstandingReceivables)}</b></article>
          <article><span>Chi cá nhân tháng</span><b>{money(data.personalSpend)}</b></article>
        </section>
        <div className="glance-section">
          <div className="glance-section-title"><h2>Hạn thanh toán</h2><span>{due.length}/{data.cardCount} đã kiểm tra</span></div>
          {!due.length && <p className="glance-muted">Chưa có sao kê được xác nhận.</p>}
          {due.map((c,i) => <div className="glance-row" key={i}>
            <div><b>{c.name}</b><small>Hạn {date(c.dueDate!)} · Ktra {date(c.dueAsOf!)}</small></div>
            <b className={c.dueAmount! > 0 && c.dueDate! <= data.asOf ? 'glance-overdue' : ''}>{money(c.dueAmount)}</b>
          </div>)}
          {data.cardCount > due.length && <p className="glance-muted">{data.cardCount - due.length} thẻ chưa có đủ thông tin sao kê. Không coi là đã trả.</p>}
        </div>
        <div className="glance-section">
          <div className="glance-section-title"><h2>Dư nợ từng thẻ</h2><span>{data.cardCount} thẻ</span></div>
          {data.cards.map((c,i) => <div className="glance-row" key={i}><div><b>{c.name}</b><small>{c.debtBasis === 'used-limit' ? 'Ước tính' : c.outstanding === null ? 'Chưa rõ' : 'Theo sổ'}</small></div>
            <b>{c.outstanding !== null && c.outstanding < 0 ? 'Dư có ' + money(-c.outstanding) : money(c.outstanding)}</b></div>)}
        </div>
        <div className="glance-section">
          <div className="glance-section-title"><h2>Tháng {data.asOf.slice(5,7)}</h2><span>Từ mốc mở sổ</span></div>
          <div className="glance-row"><span>Cashback ròng đã ghi nhận</span><b>{money(data.netCashback)}</b></div>
          <div className="glance-row"><span>Ngân sách còn lại</span><b>{money(data.monthlyPersonalBudget === null ? null : data.monthlyPersonalBudget - data.personalSpend)}</b></div>
          <p className="glance-muted">Mốc {date(data.openingDate)} · Không đồng bộ ngân hàng tự động.</p>
        </div>
      </>}
    </main>
    <footer>Chỉ đọc · Không phải số dư trực tiếp từ ngân hàng</footer>
  </div>;
}

export function GlanceSettings({ api }: { api: <T>(path: string, options?: RequestInit) => Promise<T> }) {
  const [active, setActive] = useState<boolean | null>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let current = true;
    api<{ active: boolean }>('/api/glance-access').then(r => { if (current) setActive(r.active); })
      .catch(() => { if (current) setError('Không đọc được trạng thái link.'); });
    return () => { current = false; };
  }, [api]);
  async function create() {
    if (!confirm(active ? 'Tạo link mới sẽ vô hiệu hóa link cũ. Tiếp tục?' : 'Ai có link riêng đều xem được số dư và dư nợ. Tạo link?')) return;
    setBusy(true); setError(''); setLink(''); setCopied(false);
    try {
      const response = await api<{ token: string }>('/api/glance-access', { method: 'POST', body: '{}' });
      setLink(window.location.origin + '/glance#' + response.token); setActive(true);
    } catch { setError('Không tạo được link. Tải lại phần thiết lập để kiểm tra.'); }
    finally { setBusy(false); }
  }
  async function revoke() {
    if (!confirm('Thu hồi link xem nhanh đang hoạt động?')) return;
    setBusy(true); setError(''); setLink(''); setCopied(false);
    try { await api('/api/glance-access', { method: 'DELETE' }); setActive(false); }
    catch { setError('Không thu hồi được link. Tải lại để kiểm tra.'); }
    finally { setBusy(false); }
  }
  return <section className="panel">
    <h2>Dashboard iPhone</h2>
    <p className="muted">Link riêng chỉ đọc, không cần đăng nhập. Ai có link đều xem được số dư và dư nợ. Không gửi link cho người khác.</p>
    <p>{active === null ? 'Đang kiểm tra…' : active ? 'Đã tạo link riêng.' : 'Chưa tạo link.'}</p>
    <div className="actions"><button disabled={busy || active === null} onClick={() => void create()}>{active ? 'Đổi link riêng' : 'Tạo link riêng'}</button>
      {active && <button className="subtle" disabled={busy} onClick={() => void revoke()}>Thu hồi link</button>}</div>
    {link && <div className="glance-link">
      <label>Link riêng (chỉ hiện lần này)<input value={link} readOnly onFocus={e => e.target.select()} /></label>
      <div className="actions"><button className="subtle" onClick={() => { void navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => setError('Hãy chọn và sao chép link thủ công.')); }}>{copied ? 'Đã sao chép' : 'Sao chép link'}</button></div>
      <a href={link} target="_blank" rel="noreferrer">Mở dashboard</a><p className="muted">Trên iPhone, mở link bằng Safari → Chia sẻ → Thêm vào MH chính.</p>
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}
