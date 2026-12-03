import { Check, CircleAlert, Clock3 } from "lucide-react";
import {
  daysUntil,
  formatMoney,
  statusOf,
  type Statement,
} from "../../shared/domain.js";

export function BankMark({ bank }: { bank: string }) {
  const mark = /techcombank/i.test(bank)
    ? "TCB"
    : bank.slice(0, 4).toUpperCase();
  return (
    <span className="bank-mark" aria-hidden="true">
      {mark}
    </span>
  );
}

export function Badge({
  statement: s,
  today,
}: {
  statement: Statement;
  today: string;
}) {
  const status = statusOf(s, today),
    days = daysUntil(s.dueDate, today);
  return (
    <span className={`badge ${status}`}>
      {status === "paid" ? (
        <>
          <Check size={14} />
          Đã trả đủ
        </>
      ) : status === "overdue" ? (
        <>
          <CircleAlert size={14} />
          Quá hạn {-days} ngày
        </>
      ) : (
        <>
          <Clock3 size={14} />
          {days === 0
            ? "Đến hạn hôm nay"
            : days <= 7
              ? `Còn ${days} ngày`
              : "Chưa đến hạn"}
        </>
      )}
    </span>
  );
}

export function StatementRow({
  s,
  today,
  onPay,
  order = 0,
}: {
  s: Statement;
  today: string;
  onPay: () => void;
  order?: number;
}) {
  return (
    <div
      className={`statement-row ${s.remaining === 0 ? "settled-row" : ""}`}
      style={{ animationDelay: `${Math.min(order, 6) * 35}ms` }}
    >
      <div className="card-identity">
        <BankMark bank={s.bank} />
        <div>
          <strong>
            {s.bank}
            <span>•• {s.last4}</span>
          </strong>
          <small>{s.cardName}</small>
        </div>
      </div>
      <div className="due-cell">
        <span className="mobile-label">Hạn trả</span>
        <strong>
          {s.dueDate.slice(8)}/{s.dueDate.slice(5, 7)}
          <span>/{s.dueDate.slice(0, 4)}</span>
        </strong>
        <small>
          Sao kê {s.statementDate.slice(8)}/{s.statementDate.slice(5, 7)}
        </small>
      </div>
      <div className="amount-cell">
        <span className="mobile-label">Còn cần trả</span>
        <strong>{formatMoney(s.remaining)}</strong>
        <small>
          {s.paid > 0
            ? `Đã trả ${formatMoney(s.paid)}`
            : `Tổng ${formatMoney(s.amount)}`}
        </small>
      </div>
      <div className="row-status">
        <Badge statement={s} today={today} />
      </div>
      <button
        className={`button row-action ${s.remaining > 0 ? "secondary" : "plain"}`}
        onClick={onPay}
      >
        {s.remaining > 0 ? "Ghi nhận trả" : "Xem lịch sử"}
      </button>
    </div>
  );
}
