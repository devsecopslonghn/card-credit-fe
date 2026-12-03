import { useState } from "react";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileCheck2,
  Inbox,
  Plus,
} from "lucide-react";
import {
  formatDate,
  formatMoney as money,
  type AppState,
  type Statement,
} from "../../shared/domain.js";
import { BankMark, Badge, StatementRow } from "./StatementRow.js";

export function Overview({
  state,
  onImport,
  onManual,
  onPay,
  onInbox,
  onAddCard,
  onSettings,
}: {
  state: AppState;
  onImport: () => void;
  onManual: () => void;
  onPay: (s: Statement) => void;
  onInbox: () => void;
  onAddCard: () => void;
  onSettings: () => void;
}) {
  const [month, setMonth] = useState(state.today.slice(0, 7));
  const [filter, setFilter] = useState("unpaid");
  const monthly = state.statements.filter((s) => s.dueDate.startsWith(month));
  const total = monthly.reduce((sum, s) => sum + s.amount, 0);
  const paid = monthly.reduce((sum, s) => sum + s.paid, 0);
  const remaining = total - paid;
  const unpaid = monthly.filter((s) => s.remaining > 0);
  const allRemaining = state.statements.reduce(
    (sum, s) => sum + s.remaining,
    0,
  );
  const otherMonths = [...new Set(state.statements
    .filter(s => s.remaining > 0 && !s.dueDate.startsWith(month))
    .map(s => s.dueDate.slice(0, 7)))].sort();
  const next = state.statements
    .filter((s) => s.remaining > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const pending = state.drafts.filter((d) => d.status === "pending").length;
  const overdueOther = state.statements.filter(
    (s) =>
      s.remaining > 0 &&
      s.dueDate < state.today &&
      !s.dueDate.startsWith(month),
  );
  const visible = monthly
    .filter(
      (s) =>
        filter === "all" ||
        (filter === "paid" ? s.remaining === 0 : s.remaining > 0),
    )
    .sort(
      (a, b) =>
        Number(a.remaining === 0) - Number(b.remaining === 0) ||
        a.dueDate.localeCompare(b.dueDate),
    );
  const remindersOn =
    state.preferences.remindersEnabled && state.integration.smtp;
  const completed = monthly.length > 0 && remaining === 0;
  const monthLabel = `Tháng ${Number(month.slice(5))}, ${month.slice(0, 4)}`;
  function changeMonth(offset: number) {
    const d = new Date(`${month}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + offset);
    setMonth(d.toISOString().slice(0, 7));
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            SỔ THẺ CÁ NHÂN <span>/</span> TỔNG QUAN
          </p>
          <h1>Thanh toán tháng này</h1>
          <p className="subtle">
            Một nơi để biết cần trả bao nhiêu, trước ngày nào.
          </p>
        </div>
        <button className="button primary" onClick={onImport}>
          <Plus size={18} />
          Nhập sao kê
        </button>
      </div>

      <details className="usage-guide" open>
        <summary>Cách dùng: xem hạn → trả qua ngân hàng → ghi đã trả</summary>
        <ol>
          <li><strong>1. Xem khoản cần trả</strong><span>Chọn tháng để xem số tiền và hạn trả của từng thẻ.</span></li>
          <li><strong>2. Trả qua app ngân hàng</strong><span>Thanh toán thẻ như bình thường trong app ngân hàng của bạn.</span></li>
          <li><strong>3. Quay lại ghi đã trả</strong><span>Bấm “Ghi nhận trả” ở thẻ tương ứng, nhập số tiền đã trả rồi lưu.</span></li>
        </ol>
        <p>Có sao kê mới: bấm “Nhập sao kê” và kiểm tra thông tin trước khi xác nhận.</p>
      </details>

      <section className="balance-context" aria-label="Tổng các khoản cần trả">
        <div><span>Tổng còn cần trả ở mọi tháng</span><strong>{money(allRemaining)}</strong></div>
        <p>Bên dưới chỉ hiển thị các khoản đến hạn trong tháng bạn chọn.</p>
        {otherMonths.length > 0 && <div className="other-months">
          {otherMonths.map(value => <button key={value} className="button secondary" onClick={() => { setMonth(value); setFilter("unpaid"); }}>
            Xem tháng {Number(value.slice(5))}/{value.slice(0, 4)} · {money(state.statements.filter(s => s.dueDate.startsWith(value)).reduce((sum, s) => sum + s.remaining, 0))}
            <ArrowRight size={15} />
          </button>)}
        </div>}
      </section>

      <div className="workspace-heading">
        <div className="month-picker">
          <button
            className="icon-button"
            aria-label="Tháng trước"
            onClick={() => changeMonth(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <label>
            <span className="sr-only">Tháng thanh toán</span>
            <input
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) setMonth(e.target.value);
              }}
            />
          </label>
          <button
            className="icon-button"
            aria-label="Tháng sau"
            onClick={() => changeMonth(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <button
          className={`reminder-status ${remindersOn ? "enabled" : ""}`}
          onClick={onSettings}
        >
          <Bell size={15} />
          {remindersOn ? "Đã bật nhắc email" : "Thiết lập nhắc email"}
          <ArrowRight size={14} />
        </button>
      </div>

      <div className="overview-grid">
        <section className="hero-panel" aria-label="Tổng kết tháng">
          <div className="hero-top">
            <span className="section-kicker">CÒN CẦN THANH TOÁN</span>
            <span className="summary-period">{monthLabel}</span>
          </div>
          <div className="hero-money">{money(remaining)}</div>
          <p className="hero-caption">
            {completed ? (
              <>
                <CheckCheck size={17} />
                Bạn đã trả đủ các sao kê trong tháng này.
              </>
            ) : (
              <>
                <span className="hero-count">
                  {unpaid.length} sao kê chưa trả đủ
                </span>
                <span className="hero-context">
                  · Theo hạn thanh toán trong tháng
                </span>
              </>
            )}
          </p>
          <div
            className="hero-progress"
            role="progressbar"
            aria-label="Tỷ lệ tiền đã trả"
            aria-valuenow={total ? Math.round((paid / total) * 100) : 0}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              style={{
                transform: `scaleX(${total ? Math.min(1, paid / total) : 0})`,
              }}
            />
          </div>
          <div className="hero-ledger">
            <div>
              <span>
                <CheckCheck size={15} />
                Đã thanh toán
              </span>
              <strong>{money(paid)}</strong>
            </div>
            <div>
              <span>
                <FileCheck2 size={15} />
                Tổng tiền sao kê
              </span>
              <strong>{money(total)}</strong>
            </div>
          </div>
        </section>
        <section className="next-panel" aria-label="Khoản đến hạn gần nhất">
          <div className="next-heading">
            <span className="section-kicker">ƯU TIÊN TIẾP THEO</span>
            <ArrowRight size={17} />
          </div>
          {next ? (
            <>
              <div className="next-focus">
                <div className="calendar-tear" aria-hidden="true">
                  <span>THÁNG {Number(next.dueDate.slice(5, 7))}</span>
                  <strong>{next.dueDate.slice(8)}</strong>
                  <small>
                    {new Intl.DateTimeFormat("vi-VN", {
                      weekday: "short",
                      timeZone: "UTC",
                    }).format(new Date(`${next.dueDate}T00:00:00Z`))}
                  </small>
                </div>
                <div>
                  <Badge statement={next} today={state.today} />
                  <p>
                    Hạn trả <strong>{formatDate(next.dueDate)}</strong>
                  </p>
                </div>
              </div>
              <div className="next-card">
                <BankMark bank={next.bank} />
                <div>
                  <strong>
                    {next.bank}
                    <span>•• {next.last4}</span>
                  </strong>
                  <small>{next.cardName}</small>
                </div>
              </div>
              <div className="next-payment">
                <strong>{money(next.remaining)}</strong>
                <button className="text-button" onClick={() => onPay(next)}>
                  Ghi nhận đã trả
                  <ArrowRight size={16} />
                </button>
              </div>
            </>
          ) : (
            <div className="all-clear">
              <CheckCheck size={32} />
              <h3>
                {state.statements.length
                  ? "Mọi khoản đã được trả đủ"
                  : "Bắt đầu với thẻ đầu tiên"}
              </h3>
              <p>
                {state.statements.length
                  ? "Các sao kê đã nhập không còn khoản cần thanh toán."
                  : "Thêm thẻ và nhập sao kê. Lịch trả tiền sẽ xuất hiện tại đây."}
              </p>
              {!state.cards.length && (
                <button className="text-button" onClick={onAddCard}>
                  Thêm thẻ
                  <Plus size={16} />
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {pending > 0 && (
        <button className="inbox-callout" onClick={onInbox}>
          <span className="callout-icon">
            <Inbox size={22} />
          </span>
          <span>
            <strong>{pending} sao kê cần bạn xác nhận</strong>
            <small>
              Kiểm tra số tiền và hạn trả để đưa vào lịch thanh toán.
            </small>
          </span>
          <span className="callout-action">
            Mở hộp sao kê
            <ArrowRight size={17} />
          </span>
        </button>
      )}

      {overdueOther.length > 0 && (
        <section className="carryover">
          <div className="attention-heading">
            <CircleAlert size={19} />
            <div>
              <h2>{overdueOther.length} khoản quá hạn ngoài tháng đang xem</h2>
              <p>Các khoản này vẫn được nhắc đến khi trả đủ.</p>
            </div>
          </div>
          {overdueOther.map((s, i) => (
            <StatementRow
              key={s.id}
              s={s}
              today={state.today}
              order={i}
              onPay={() => onPay(s)}
            />
          ))}
        </section>
      )}

      <section className="statements-panel">
        <div className="panel-heading">
          <div>
            <span className="section-kicker">LỊCH TRẢ TIỀN</span>
            <h2>{monthLabel}</h2>
          </div>
          <button
            className="text-button"
            onClick={state.cards.length ? onManual : onAddCard}
          >
            <Plus size={16} />
            {state.cards.length ? "Thêm thủ công" : "Thêm thẻ"}
          </button>
        </div>
        <div className="list-toolbar">
          <div className="tabs" role="group" aria-label="Lọc thanh toán">
            {[
              ["unpaid", "Chưa trả đủ", unpaid.length],
              ["paid", "Đã trả", monthly.length - unpaid.length],
              ["all", "Tất cả", monthly.length],
            ].map(([id, label, count]) => (
              <button
                key={id}
                className={filter === id ? "selected" : ""}
                aria-pressed={filter === id}
                onClick={() => setFilter(String(id))}
              >
                {label}
                <span>{count}</span>
              </button>
            ))}
          </div>
          <span className="sort-note">Ưu tiên hạn gần nhất</span>
        </div>
        {visible.length > 0 && (
          <div className="table-header">
            <span>THẺ TÍN DỤNG</span>
            <span>HẠN THANH TOÁN</span>
            <span>CÒN CẦN TRẢ</span>
            <span>TRẠNG THÁI</span>
            <span />
          </div>
        )}
        {visible.length ? (
          visible.map((s, i) => (
            <StatementRow
              key={s.id}
              s={s}
              today={state.today}
              order={i}
              onPay={() => onPay(s)}
            />
          ))
        ) : (
          <div className="empty-state">
            <span className="empty-symbol">
              {completed ? (
                <CheckCheck size={27} />
              ) : (
                <CalendarDays size={27} />
              )}
            </span>
            <h3>
              {completed && filter === "unpaid"
                ? "Tháng này đã xong"
                : monthly.length
                  ? "Chưa có khoản trong nhóm này"
                  : "Chưa có sao kê cho tháng này"}
            </h3>
            <p>
              {completed && filter === "unpaid"
                ? "Các sao kê trong tháng đã được thanh toán đầy đủ. Bạn có thể xem lại lịch sử bất cứ lúc nào."
                : state.cards.length
                  ? "Nhập sao kê ngân hàng hoặc thêm thủ công để theo dõi số tiền và hạn trả."
                  : "Thêm thẻ, nhập sao kê, rồi bật nhắc email. Chỉ cần ba bước để bắt đầu."}
            </p>
            <button
              className="button secondary"
              onClick={
                completed && filter === "unpaid"
                  ? () => setFilter("paid")
                  : state.cards.length
                    ? onImport
                    : onAddCard
              }
            >
              {completed && filter === "unpaid"
                ? "Xem các khoản đã trả"
                : state.cards.length
                  ? "Nhập sao kê"
                  : "Thêm thẻ đầu tiên"}
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </section>
      <div className="reassurance">
        <Bell size={16} />
        <p>
          {remindersOn
            ? "Nhắc trước hạn 7, 3, 1 ngày và ngày đến hạn. Dừng nhắc khi bạn ghi nhận trả đủ."
            : "Đừng để việc nhớ hạn trả trở thành việc của bạn."}
        </p>
        <button className="text-button" onClick={onSettings}>
          {remindersOn ? "Xem lời nhắc" : "Thiết lập email"}
          <ArrowRight size={15} />
        </button>
      </div>
    </>
  );
}
