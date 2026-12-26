import { Overview } from "./components/Overview.js";
import { BankMark } from "./components/StatementRow.js";
import {
  useEffect,
  useRef,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  CreditCard,
  FileText,
  Inbox,
  LayoutDashboard,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { api, post } from "./api.js";
import {
  TIMEZONE,
  formatMoney,
  formatDate,
  type AppState,
  type Card,
  type Draft,
  type Payment,
  type Statement,
  type StatementInput,
} from "../shared/domain.js";

type Page = "overview" | "inbox" | "settings";
type Session = { authenticated: boolean; demo: boolean; publicAccess?: boolean };
type ModalState =
  | { kind: "import" }
  | { kind: "card" }
  | { kind: "statement"; draft?: Draft }
  | { kind: "payment"; statement: Statement }
  | null;
const money = formatMoney;
const sandbox = document.querySelector('meta[name="card-credit-sandbox"]') !== null;
function paymentKey() {
  // Also available on private HTTP previews where randomUUID is unavailable.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
}

function Modal({
  title,
  subtitle,
  close,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide-dialog" : undefined}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="dialog-head">
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button className="icon-button" aria-label="Đóng" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<AppState | null>(null);
  const [page, setPage] = useState<Page>("overview");
  const [dueMonth, setDueMonth] = useState<string>();
  const [modal, setModal] = useState<ModalState>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    setState(await api<AppState>("/state"));
  }
  useEffect(() => {
    api<Session>("/session")
      .then((s) => {
        setSession(s);
        if (s.authenticated) void load().catch((e) => setError(e.message));
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  async function perform(
    work: () => Promise<unknown>,
    message: string | ((result: unknown) => string),
    close = true,
  ) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      const result = await work();
      if (close) setModal(null);
      try {
        await load();
      } catch {
        setError("Máy chủ đã nhận yêu cầu. Tải lại trang để kiểm tra dữ liệu mới trước khi tiếp tục.");
        return false;
      }
      setToast(typeof message === "string" ? message : message(result));
      return true;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Kết nối chưa thành công. Thử lại sau.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  if (!session || (session.authenticated && !state))
    return (
      <main className="loading">
        <span className="brand-symbol">
          c<span>·</span>
        </span>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={() => location.reload()}>Thử lại</button>
          </>
        ) : (
          <>
            <div
              className="skeleton-shell"
              aria-busy="true"
              aria-label="Đang mở sổ thẻ"
            >
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line skeleton-subtitle" />
              <div className="skeleton-panels">
                <div />
                <div />
              </div>
              <div className="skeleton-list">
                {[0, 1, 2].map((i) => (
                  <div key={i} />
                ))}
              </div>
            </div>
            <p role="status">Đang mở sổ thẻ của bạn…</p>
          </>
        )}
      </main>
    );
  if (!session.authenticated)
    return (
      <Login
        onLogin={async () => {
          await load();
          setSession({ authenticated: true, demo: false });
        }}
      />
    );
  const data = state!,
    pending = data.drafts.filter((d) => d.status === "pending").length;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setDueMonth(undefined);
            setPage("overview");
          }}
        >
          <span className="brand-symbol">
            c<span>·</span>
          </span>
          <span>
            card credit<span className="brand-caption">SỔ THẺ CÁ NHÂN</span>
          </span>
        </a>
        <nav aria-label="Điều hướng chính">
          {(
            [
              ["overview", LayoutDashboard, "Tháng này"],
              ["inbox", Inbox, "Sao kê"],
              ["settings", Settings2, "Cài đặt"],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              className={`nav-item ${page === id ? "active" : ""}`}
              aria-current={page === id ? "page" : undefined}
              onClick={() => { setDueMonth(undefined); setPage(id); }}
            >
              <Icon size={19} />
              {label}
              {id === "inbox" && pending > 0 && (
                <span className="nav-count">{pending}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile">
            <span className="avatar">B</span>
            <div>
              <strong>Không gian của bạn</strong>
              <small>
                {session.publicAccess
                  ? "Không yêu cầu đăng nhập"
                  : data.demo ? "Chế độ dùng thử" : "Không gian riêng tư"}
              </small>
            </div>
            {!data.demo && !session.publicAccess && (
              <button
                className="icon-button"
                aria-label="Đăng xuất"
                onClick={async () => {
                  try {
                    await post("/logout");
                    setState(null);
                    setSession({ authenticated: false, demo: false });
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                <LogOut size={17} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <span>
            <span className="breadcrumb">Cá nhân</span>
            <span className="slash">/</span>
            {page === "overview"
              ? "Tổng quan thanh toán"
              : page === "inbox"
                ? "Hộp sao kê"
                : "Thẻ & email"}
          </span>
          <span className="today-label">
            <CalendarDays size={15} />
            {formatDate(data.today)}
          </span>
        </header>
        {sandbox && (
          <div className="demo-banner" role="note">
            Bản thử · Dữ liệu giả và hộp thư cô lập
          </div>
        )}
        {data.demo && (
          <div className="demo-banner">
            <span>
              <CircleAlert size={15} /> Bản dùng thử · Số liệu minh họa, email
              đang tắt.
            </span>
            <span>Dữ liệu được lưu trong bản demo này</span>
          </div>
        )}
        <div className="page-body">
          {error && !modal && (
            <div className="alert error" role="alert">
              <CircleAlert size={18} />
              <span>{error}</span>
              <button
                className="icon-button"
                aria-label="Ẩn lỗi"
                onClick={() => setError("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {page === "overview" && (
            <Overview
              state={data}
              initialMonth={dueMonth}
              key={dueMonth}
              onImport={() => setModal({ kind: "import" })}
              onManual={() => setModal({ kind: "statement" })}
              onPay={(statement) => setModal({ kind: "payment", statement })}
              onInbox={() => setPage("inbox")}
              onAddCard={() => setModal({ kind: "card" })}
              onSettings={() => setPage("settings")}
            />
          )}
          {page === "inbox" && (
            <InboxPage
              state={data}
              busy={busy}
              onImport={() => setModal({ kind: "import" })}
              onReview={(draft) => setModal({ kind: "statement", draft })}
              onDismiss={(id) =>
                void perform(
                  () => post(`/drafts/${id}/dismiss`),
                  "Đã bỏ qua bản nháp.",
                  false,
                )
              }
              onSync={() =>
                void perform(
                  () => post("/mailbox/sync"),
                  "Đã kiểm tra hộp thư.",
                  false,
                )
              }
            />
          )}
          {page === "settings" && (
            <SettingsPage
              state={data}
              busy={busy}
              onAddCard={() => setModal({ kind: "card" })}
              onSave={(value) =>
                perform(
                  () =>
                    api("/preferences", {
                      method: "PUT",
                      body: JSON.stringify(value),
                    }),
                  "Đã lưu cài đặt nhắc hạn.",
                  false,
                )
              }
              onRun={() =>
                void perform(
                  () => post("/reminders/run"),
                  "Đã kiểm tra các khoản đến lịch nhắc. Xem kết quả bên dưới.",
                  false,
                )
              }
            />
          )}
          <footer className="page-footer">
            <span>
              <ShieldCheck size={13} /> Theo sao kê đã xác nhận · Không phải dư
              nợ thời gian thực
            </span>
            <span>Card Credit / 02</span>
          </footer>
        </div>
      </main>
      {toast && (
        <div className="toast" role="status">
          <CheckCheck size={18} />
          {toast}
        </div>
      )}
      {modal && (
        <Modal
          wide={modal.kind === "statement" && !!modal.draft}
          title={
            modal.kind === "import"
              ? "Nhập sao kê"
              : modal.kind === "card"
                ? "Thêm thẻ của bạn"
                : modal.kind === "payment"
                  ? "Ghi nhận thanh toán"
                  : modal.draft
                    ? "Kiểm tra sao kê"
                    : "Thêm sao kê thủ công"
          }
          subtitle={
            modal.kind === "payment"
              ? "Ghi lại khoản bạn đã thanh toán tại ngân hàng."
              : modal.kind === "statement"
                ? "Đối chiếu số tiền và hạn trả với sao kê gốc trước khi lưu."
                : undefined
          }
          close={() => {
            if (!busy) {
              setModal(null);
              setError("");
            }
          }}
        >
          {error && (
            <div className="alert error modal-error" role="alert">
              {error}
            </div>
          )}
          {modal.kind === "card" && (
            <CardForm
              busy={busy}
              submit={(value) =>
                perform(() => post("/cards", value), "Đã thêm thẻ.")
              }
            />
          )}
          {modal.kind === "import" && (
            <ImportForm
              demo={data.demo || sandbox}
              today={data.today}
              busy={busy}
              submit={async (value, file) => {
                const result = await perform(
                  () =>
                    file
                      ? api("/import/file", {
                          method: "POST",
                          body: value as FormData,
                        })
                      : post("/import/text", value),
                  (reply) => (reply as { duplicate: boolean }).duplicate
                    ? "Nguồn đã có trong hộp sao kê. Không tạo thêm bản nháp."
                    : "Đã nhận nguồn sao kê. Mở bản nháp để kiểm tra.",
                );
                if (result) setPage("inbox");
                return result;
              }}
            />
          )}
          {modal.kind === "statement" && (
            <StatementForm
              cards={data.cards}
              today={data.today}
              draft={modal.draft}
              busy={busy}
              onAddCard={() => setModal({ kind: "card" })}
              submit={async (value) => {
                const saved = await perform(
                  () =>
                    post(
                      modal.draft
                        ? `/drafts/${modal.draft.id}/confirm`
                        : "/statements",
                      value,
                    ),
                  "Đã lưu sao kê. Khoản cần trả đã được cập nhật.",
                );
                if (saved) {
                  setDueMonth(value.dueDate.slice(0, 7));
                  setPage("overview");
                  window.scrollTo(0, 0);
                }
                return saved;
              }}
            />
          )}
          {modal.kind === "payment" && (
            <PaymentForm
              source={data.drafts.find(d => d.id === modal.statement.sourceId || d.statementId === modal.statement.id)}
              statement={
                data.statements.find((s) => s.id === modal.statement.id) ??
                modal.statement
              }
              today={data.today}
              busy={busy}
              submit={(value) =>
                perform(
                  () =>
                    post(`/statements/${modal.statement.id}/payments`, value),
                  "Đã ghi nhận thanh toán.",
                )
              }
              onVoid={(id) =>
                perform(
                  () => post(`/payments/${id}/void`),
                  "Đã hoàn tác khoản ghi nhận.",
                  false,
                )
              }
            />
          )}
        </Modal>
      )}
    </div>
  );
}

function Login({ onLogin }: { onLogin: () => Promise<void> }) {
  const [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="login-page">
      <section className="login-story">
        <span className="section-kicker">CARD CREDIT / CÁ NHÂN</span>
        <h2>
          Nhớ đúng hạn.
          <br />
          Nhẹ chuyện thẻ.
        </h2>
        <p>Một nơi cho sao kê, khoản cần trả và những lời nhắc đúng lúc.</p>
        <div className="login-story-ledger">
          <span>
            <FileText size={20} />
            Nhận sao kê
          </span>
          <span>
            <CalendarDays size={20} />
            Theo dõi hạn trả
          </span>
          <span>
            <CheckCheck size={20} />
            Ghi nhận đã trả
          </span>
        </div>
        <small>
          <ShieldCheck size={16} /> Chỉ dành cho những thẻ của bạn.
        </small>
      </section>
      <div className="login-card">
        <span className="brand-symbol">
          c<span>·</span>
        </span>
        <p className="eyebrow">CHÀO BẠN TRỞ LẠI</p>
        <h1>Mở sổ thẻ của bạn.</h1>
        <p className="subtle">Đăng nhập để xem những khoản cần thanh toán.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await post("/login", { password });
              await onLogin();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Mật khẩu của bạn
            <input
              type="password"
              required
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={256}
            />
          </label>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <button className="button primary full" disabled={busy}>
            {busy ? "Đang mở…" : "Mở sổ thẻ"}
            <ArrowRight size={18} />
          </button>
        </form>
        <small className="subtle">
          Không gian riêng của bạn. Không cần thêm một tài khoản mới.
        </small>
      </div>
    </main>
  );
}

function InboxPage({
  state,
  busy,
  onImport,
  onReview,
  onDismiss,
  onSync,
}: {
  state: AppState;
  busy: boolean;
  onImport: () => void;
  onReview: (d: Draft) => void;
  onDismiss: (id: string) => void;
  onSync: () => void;
}) {
  const [tab, setTab] = useState("pending");
  const drafts = state.drafts.filter((d) =>
    tab === "pending" ? d.status === "pending" : d.status !== "pending",
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">TỪ EMAIL ĐẾN LỊCH THANH TOÁN</p>
          <h1>
            Hộp sao kê<span className="accent-dot">.</span>
          </h1>
          <p className="subtle">
            Kiểm tra thông tin từ ngân hàng trước khi đưa vào lịch trả tiền.
          </p>
        </div>
        <button className="button primary" onClick={onImport}>
          <Upload size={17} />
          Nhập sao kê
        </button>
      </div>
      <ImportSteps step={1} />
      <div className="integration-banner">
        <Mail size={22} />
        <div>
          <strong>
            {state.integration.imap
              ? "Hộp thư sao kê đã được cấu hình"
              : "Nhận sao kê theo cách của bạn"}
          </strong>
          <p>
            {state.integration.imap
              ? `Đồng bộ gần nhất: ${state.integration.lastSync ? new Date(state.integration.lastSync).toLocaleString("vi-VN", { timeZone: TIMEZONE }) : "Chưa có lần thành công"}. Tự kiểm tra mỗi 5 phút.`
              : "Tải email .eml, PDF hoặc dán nội dung. Cấu hình hộp thư riêng để tự động nhận email chuyển tiếp."}
          </p>
        </div>
        {state.integration.imap && (
          <button className="button secondary" disabled={busy} onClick={onSync}>
            <RefreshCw size={16} />
            Đồng bộ
          </button>
        )}
      </div>
      {state.integration.syncError && (
        <p className="alert warning">{state.integration.syncError}</p>
      )}
      <div className="tabs inbox-tabs">
        <button
          className={tab === "pending" ? "selected" : ""}
          onClick={() => setTab("pending")}
        >
          Chờ kiểm tra{" "}
          <span>
            {state.drafts.filter((d) => d.status === "pending").length}
          </span>
        </button>
        <button
          className={tab === "history" ? "selected" : ""}
          onClick={() => setTab("history")}
        >
          Đã xử lý
        </button>
      </div>
      <section className="inbox-list">
        {drafts.length ? (
          drafts.map((d) => (
            <article className="draft-card" key={d.id}>
              <div className="draft-icon">
                <FileText size={22} />
              </div>
              <div className="draft-info">
                <div className="draft-title">
                  <h3>{d.title}</h3>
                  <span
                    className={`badge ${d.status === "confirmed" ? "paid" : "neutral"}`}
                  >
                    {d.status === "confirmed"
                      ? "Đã xác nhận"
                      : d.status === "dismissed"
                        ? "Đã bỏ qua"
                        : d.issues.length
                          ? "Cần bổ sung"
                          : "Chờ xác nhận"}
                  </span>
                </div>
                <p>
                  {d.status === "confirmed" ? "Trích xuất ban đầu · " : ""}{d.origin} ·{" "}
                  {new Date(d.createdAt).toLocaleDateString("vi-VN", { timeZone: TIMEZONE })}
                  {d.candidate.last4 ? ` · ••${d.candidate.last4}` : ""}
                </p>
                <div className="draft-summary">
                  <span>
                    {d.candidate.amount !== null
                      ? money(d.candidate.amount)
                      : "Chưa đọc được số tiền"}
                  </span>
                  <span>
                    {d.candidate.dueDate
                      ? `Hạn trả ${formatDate(d.candidate.dueDate)}`
                      : "Cần kiểm tra hạn trả"}
                  </span>
                </div>
              </div>
              {d.status !== "pending" && (
                <details className="source-details processed-source">
                  <summary>Xem nguồn</summary>
                  <pre>{d.sourceText || "Hãy đối chiếu file gốc."}</pre>
                </details>
              )}
              {d.status === "pending" && (
                <div className="draft-actions">
                  <button
                    className="button secondary"
                    onClick={() => onReview(d)}
                  >
                    Kiểm tra
                    <ArrowRight size={15} />
                  </button>
                  <button
                    className="text-button muted"
                    disabled={busy}
                    onClick={() => onDismiss(d.id)}
                  >
                    Bỏ qua
                  </button>
                </div>
              )}
            </article>
          ))
        ) : (
          <div className="empty-state">
            <Inbox size={36} />
            <h3>
              {tab === "pending"
                ? "Hộp sao kê đã gọn"
                : "Chưa có sao kê đã xử lý"}
            </h3>
            <p>Nhập sao kê mới khi ngân hàng gửi email cho bạn.</p>
            <button className="button secondary" onClick={onImport}>
              Nhập sao kê
              <Plus size={16} />
            </button>
          </div>
        )}
      </section>
      <p className="source-note">
        <ShieldCheck size={15} /> Mọi kết quả trích xuất đều cần bạn xác nhận.
        PDF và email không được gửi đến dịch vụ AI bên ngoài.
      </p>
    </>
  );
}

function SettingsPage({
  state,
  busy,
  onAddCard,
  onSave,
  onRun,
}: {
  state: AppState;
  busy: boolean;
  onAddCard: () => void;
  onSave: (value: AppState["preferences"]) => Promise<boolean>;
  onRun: () => void;
}) {
  const [recipient, setRecipient] = useState(state.preferences.recipient),
    [enabled, setEnabled] = useState(state.preferences.remindersEnabled);
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">THIẾT LẬP MỘT LẦN, DÙNG NHẸ NHÀNG</p>
          <h1>
            Thẻ & lời nhắc<span className="accent-dot">.</span>
          </h1>
          <p className="subtle">Chỉ những gì cần để bạn không bỏ lỡ hạn trả.</p>
        </div>
      </div>
      <section className="settings-panel">
        <div className="panel-heading">
          <div>
            <h2>Thẻ của tôi</h2>
            <p className="subtle">Chỉ lưu bốn số cuối để nhận diện sao kê.</p>
          </div>
          <button className="button secondary" onClick={onAddCard}>
            <Plus size={16} />
            Thêm thẻ
          </button>
        </div>
        <div className="saved-cards">
          {state.cards.length ? (
            state.cards.map((c) => (
              <div className="saved-card" key={c.id}>
                <BankMark bank={c.bank} />
                <div>
                  <strong>{c.bank}</strong>
                  <p>
                    {c.name} · ••{c.last4}
                  </p>
                </div>
                <CreditCard size={22} />
              </div>
            ))
          ) : (
            <p className="subtle">Bạn chưa thêm thẻ nào.</p>
          )}
        </div>
      </section>
      <div className="settings-grid">
        <section className="settings-panel">
          <div className="section-icon">
            <Bell size={22} />
          </div>
          <h2>Nhắc hạn qua email</h2>
          <p className="subtle">
            Gộp các khoản đến lịch nhắc trong một email, sau 09:00 giờ Việt Nam.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onSave({ recipient, remindersEnabled: enabled });
            }}
          >
            <label>
              Email nhận nhắc
              <input
                type="email"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="ban@example.com"
                required={enabled}
              />
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              <span>Bật nhắc thanh toán tự động</span>
            </label>
            <div className="schedule-chips">
              {["Trước 7 ngày", "Trước 3 ngày", "Trước 1 ngày", "Đúng hạn"].map(
                (s) => (
                  <span key={s}>{s}</span>
                ),
              )}
            </div>
            <p className="helper">
              Quá hạn: nhắc mỗi ngày. Đã trả đủ: dừng nhắc. Ghi nhận thanh toán
              trong app sau khi trả tại ngân hàng.
            </p>
            {enabled && !state.integration.smtp && (
              <p className="alert warning">
                Lời nhắc chưa thể gửi vì kết nối email chưa được thiết lập.
              </p>
            )}
            <button className="button primary" disabled={busy}>
              Lưu cài đặt
              <Check size={16} />
            </button>
          </form>
        </section>
        <section className="settings-panel">
          <div className="section-icon">
            <Mail size={22} />
          </div>
          <h2>Kết nối email</h2>
          <p className="subtle">
            Thông tin kết nối được cấu hình trên máy chủ, không hiển thị mật
            khẩu trong trình duyệt.
          </p>
          <div className="connection-row">
            <div>
              <strong>Gửi nhắc thanh toán</strong>
              <small>Email gửi đi từ ứng dụng</small>
            </div>
            <span
              className={`badge ${state.integration.smtp ? "paid" : "neutral"}`}
            >
              {state.integration.smtp ? "Đã cấu hình" : "Chưa cấu hình"}
            </span>
          </div>
          <div className="connection-row">
            <div>
              <strong>Nhận sao kê tự động</strong>
              <small>Hộp thư riêng nhận email chuyển tiếp</small>
            </div>
            <span
              className={`badge ${state.integration.imap ? "paid" : "neutral"}`}
            >
              {state.integration.imap ? "Đã cấu hình" : "Chưa cấu hình"}
            </span>
          </div>
          <p className="helper">
            {state.demo
              ? "Bản demo không kết nối hoặc gửi email thật."
              : "Dùng hộp thư riêng nhận email sao kê chuyển tiếp. Thông tin kết nối được thiết lập trên máy chủ."}
          </p>
          <button
            className="button secondary"
            disabled={busy || !state.integration.smtp || !enabled || !state.preferences.remindersEnabled || recipient !== state.preferences.recipient}
            onClick={onRun}
          >
            <RefreshCw size={16} />
            Kiểm tra lịch nhắc ngay
          </button>
          <p className="helper">
            Lưu cài đặt và bật nhắc trước khi kiểm tra. Chỉ gửi các khoản đến lịch sau 09:00 giờ Việt Nam.
          </p>
        </section>
      </div>
      <section className="settings-panel">
        <div className="panel-heading">
          <div>
            <h2>Lịch sử gửi nhắc</h2>
            <p className="subtle">
              “Máy chủ đã nhận” là xác nhận từ dịch vụ gửi email. Thư có thể đến trễ, bị lặp khi gửi lại hoặc không vào hộp thư đến.
            </p>
          </div>
        </div>
        {state.deliveries.length ? (
          state.deliveries.map((d) => (
            <div className="delivery-row" key={d.id}>
              <span>{new Date(d.sentAt ?? d.createdAt).toLocaleString("vi-VN", { timeZone: TIMEZONE })}</span>
              <span
                className={`badge ${d.status === "sent" ? "paid" : d.status === "failed" ? "overdue" : "neutral"}`}
              >
                {
                  (
                    {
                      sent: "Máy chủ đã nhận",
                      pending: !state.preferences.remindersEnabled ? "Tạm dừng" : d.attempts ? "Chờ gửi lại" : "Đang xếp hàng",
                      failed: "Gửi chưa thành công",
                      cancelled: "Đã hủy nhắc",
                    } as Record<string, string>
                  )[d.status]
                }
              </span>
              <small>{d.error || `${d.attempts} lần thử`}</small>
            </div>
          ))
        ) : (
          <p className="subtle">Chưa có email nhắc hạn được tạo.</p>
        )}
      </section>
    </>
  );
}

function CardForm({
  busy,
  submit,
}: {
  busy: boolean;
  submit: (value: unknown) => Promise<boolean>;
}) {
  return (
    <form
      className="dialog-body"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void submit(Object.fromEntries(f));
      }}
    >
      <label>
        Ngân hàng
        <input
          name="bank"
          required
          maxLength={60}
          placeholder="Ví dụ: VIB"
          autoFocus
        />
      </label>
      <label>
        Tên thẻ
        <input
          name="name"
          required
          maxLength={80}
          placeholder="Ví dụ: Online Plus"
        />
      </label>
      <label>
        Bốn số cuối
        <input
          name="last4"
          inputMode="numeric"
          required
          pattern="[0-9]{4}"
          maxLength={4}
          placeholder="1286"
        />
      </label>
      <p className="helper">
        <ShieldCheck size={14} /> Không nhập số thẻ đầy đủ, CVV hoặc mã PIN.
      </p>
      <button className="button primary full" disabled={busy}>
        Thêm thẻ
        <Plus size={16} />
      </button>
    </form>
  );
}
function ImportSteps({ step }: { step: 1 | 2 }) {
  return (
    <ol className="import-steps" aria-label="Quy trình nhập sao kê">
      {["Nhập nguồn", "Kiểm tra thông tin", "Theo dõi hạn trả"].map(
        (name, i) => (
          <li
            key={name}
            className={
              i + 1 === step ? "current" : i + 1 < step ? "complete" : ""
            }
            aria-current={i + 1 === step ? "step" : undefined}
          >
            <span>
              {i + 1 < step ? (
                <Check size={14} />
              ) : (
                String(i + 1).padStart(2, "0")
              )}
            </span>
            {name}
            {i < 2 && <ChevronRight size={15} aria-hidden="true" />}
          </li>
        ),
      )}
    </ol>
  );
}

function StatementForm({
  cards,
  today,
  draft,
  busy,
  submit,
  onAddCard,
}: {
  cards: Card[];
  today: string;
  draft?: Draft;
  busy: boolean;
  submit: (value: StatementInput) => Promise<boolean>;
  onAddCard: () => void;
}) {
  const matches = cards.filter((c) => c.last4 === draft?.candidate.last4);
  const [cardId, setCardId] = useState(
    matches.length === 1
      ? matches[0].id
      : !draft && cards.length === 1
        ? cards[0].id
        : "",
  );
  const [statementDate, setStatementDate] = useState(
      draft?.candidate.statementDate ?? "",
    ),
    [dueDate, setDueDate] = useState(draft?.candidate.dueDate ?? "");
  const [amount, setAmount] = useState(
      draft?.candidate.amount?.toString() ?? "",
    ),
    [minimum, setMinimum] = useState(
      draft?.candidate.minimum?.toString() ?? "",
    );
  if (!cards.length)
    return (
      <div className="dialog-body empty-state">
        <CreditCard size={32} />
        <h3>Thêm thẻ trước khi lưu sao kê</h3>
        <p>Bản nháp vẫn được giữ để bạn quay lại kiểm tra.</p>
        <button className="button primary" onClick={onAddCard}>
          Thêm thẻ
          <Plus size={16} />
        </button>
      </div>
    );
  return (
    <form
      className={`dialog-body ${draft ? "statement-review" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        void submit({
          cardId,
          statementDate,
          dueDate,
          amount: Number(amount),
          minimum: minimum === "" ? null : Number(minimum),
        });
      }}
    >
      {draft && <ImportSteps step={2} />}
      {draft && draft.issues.length > 0 && (
        <div className="review-warning">
          <CircleAlert size={18} />
          <div>
            <strong>Cần đối chiếu với bản gốc</strong>
            <ul>
              {draft.issues.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <label>
        Thẻ tín dụng
        <select
          required
          value={cardId}
          onChange={(e) => setCardId(e.target.value)}
        >
          <option value="">Chọn thẻ nhận sao kê</option>
          {cards.map((c) => (
            <option key={c.id} value={c.id}>
              {c.bank} · {c.name} · ••{c.last4}
            </option>
          ))}
        </select>
      </label>
      {draft?.candidate.last4 && (
        <p className="helper">
          Nguồn đọc được số cuối ••{draft.candidate.last4}. Hãy đối chiếu với
          thẻ đã chọn.
        </p>
      )}
      <div className="form-grid">
        <label>
          Ngày sao kê
          <input
            type="date"
            required
            max={today}
            value={statementDate}
            onChange={(e) => setStatementDate(e.target.value)}
          />
        </label>
        <label>
          Hạn thanh toán
          <input
            type="date"
            required
            min={statementDate || undefined}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </label>
      </div>
      <label>
        Tổng tiền sao kê (VND)
        <input
          type="number"
          inputMode="numeric"
          min="0"
          max="1000000000000"
          step="1"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0"
        />
      </label>
      <label>
        Thanh toán tối thiểu (VND, nếu có)
        <input
          type="number"
          inputMode="numeric"
          min="0"
          max={amount || "1000000000000"}
          step="1"
          value={minimum}
          onChange={(e) => setMinimum(e.target.value)}
          placeholder="Không có thông tin"
        />
      </label>
      {draft && (
        <details className="source-details" open>
          <summary>
            <FileText size={17} />
            Văn bản nguồn
          </summary>
          <span className="source-caption">{draft.title}</span>
          <pre>
            {draft.sourceText ||
              "Không đọc được văn bản. Hãy đối chiếu file gốc."}
          </pre>
        </details>
      )}
      <p className="helper">
        Lưu tổng tiền ngân hàng thông báo cho kỳ này; không cần nhập từng giao
        dịch.
      </p>
      {draft && (
        <label className="checkbox-label source-verified">
          <input type="checkbox" required />
          <span>Tôi đã đối chiếu thông tin với sao kê gốc.</span>
        </label>
      )}
      <button className="button primary full" disabled={busy}>
        <Check size={17} />
        {draft ? "Xác nhận và thêm lịch trả" : "Lưu sao kê"}
      </button>
    </form>
  );
}
function ImportForm({
  today,
  demo,
  busy,
  submit,
}: {
  today: string;
  demo: boolean;
  busy: boolean;
  submit: (value: unknown, file: boolean) => Promise<boolean>;
}) {
  const [tab, setTab] = useState("file"),
    [file, setFile] = useState<File | null>(null),
    [password, setPassword] = useState(""),
    [text, setText] = useState("");
  const [localError, setLocalError] = useState("");
  return (
    <form
      className="dialog-body"
      onSubmit={(e) => {
        e.preventDefault();
        setLocalError("");
        if (tab === "text") {
          void submit({ text }, false);
          return;
        }
        if (!file) {
          setLocalError("Hãy chọn file sao kê.");
          return;
        }
        if (file.size > 8 * 1024 * 1024) {
          setLocalError("File vượt giới hạn 8 MB.");
          return;
        }
        const form = new FormData();
        form.append("password", password);
        form.append("file", file);
        setPassword("");
        void submit(form, true);
      }}
    >
      <ImportSteps step={1} />
      <div className="tabs import-tabs">
        <button
          type="button"
          className={tab === "file" ? "selected" : ""}
          onClick={() => setTab("file")}
        >
          <Upload size={15} />
          Tải file
        </button>
        <button
          type="button"
          className={tab === "text" ? "selected" : ""}
          onClick={() => setTab("text")}
        >
          <FileText size={15} />
          Dán nội dung
        </button>
      </div>
      {tab === "file" ? (
        <>
          <label className="file-drop">
            <span className="upload-icon">
              <ArrowDownLeft size={25} />
            </span>
            <strong>{file ? file.name : "Chọn file sao kê của bạn"}</strong>
            <span>Email .eml, PDF hoặc .txt · Tối đa 8 MB</span>
            <input
              type="file"
              accept=".eml,.pdf,.txt"
              aria-label="File sao kê"
              onChange={(e) => { setPassword(""); setFile(e.target.files?.[0] ?? null); }}
            />
          </label>
          <label>
            Mật khẩu PDF (nếu có)
            <input
              type="password"
              autoComplete="off"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Chỉ dùng cho lần đọc này"
            />
          </label>
          <p className="helper">
            Mật khẩu không được lưu. PDF scan chưa hỗ trợ OCR; bạn có thể nhập
            sao kê thủ công.
          </p>
        </>
      ) : (
        <>
          <label>
            Nội dung email hoặc sao kê
            <textarea
              required
              rows={9}
              maxLength={100000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                "Dán phần có ngày sao kê, hạn thanh toán, tổng tiền và bốn số cuối của thẻ…"
              }
            />
          </label>
          {demo && (
            <button
              type="button"
              className="text-button"
              onClick={() =>
                setText(
                  `Thẻ: ****6418\nNgày sao kê: ${formatDate(today)}\nHạn thanh toán: ${formatDate(today)}\nTổng dư nợ cuối kỳ: 3.000.000 VND\nThanh toán tối thiểu: 150.000 VND`,
                )
              }
            >
              Điền nội dung minh họa
            </button>
          )}
        </>
      )}
      {localError && (
        <p className="error-text" role="alert">
          {localError}
        </p>
      )}
      <div className="import-note">
        <ShieldCheck size={18} />
        <span>
          Kết quả được đưa vào bản nháp để bạn kiểm tra. Chưa tạo khoản phải trả
          cho đến khi xác nhận.
        </span>
      </div>
      <button className="button primary full" disabled={busy}>
        {busy ? (
          <span className="processing-dot" aria-hidden="true" />
        ) : (
          <FileText size={17} />
        )}
        {busy ? "Đang đọc sao kê…" : "Đọc sao kê"}
      </button>
    </form>
  );
}
function PaymentForm({
  source,
  statement: s,
  today,
  busy,
  submit,
  onVoid,
}: {
  source?: Draft;
  statement: Statement;
  today: string;
  busy: boolean;
  submit: (value: unknown) => Promise<boolean>;
  onVoid: (id: string) => Promise<boolean>;
}) {
  const [amount, setAmount] = useState(String(s.remaining)),
    [paidOn, setPaidOn] = useState(today),
    [note, setNote] = useState("");
  const [payments, setPayments] = useState<Payment[]>([]),
    [historyError, setHistoryError] = useState(""),
    [undo, setUndo] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  useEffect(() => {
    api<Payment[]>(`/statements/${s.id}/payments`)
      .then(setPayments)
      .catch((e) => setHistoryError(e.message));
  }, [s.id, s.paid]);
  function submitPayment(e: FormEvent) {
    e.preventDefault();
    void submit({
      amount: Number(amount),
      paidOn,
      note,
      requestId: requestId.current ??= paymentKey(),
    });
  }
  // A changed payload is a new intent; retain the key on an unchanged network retry.
  const newIntent = () => {
    requestId.current = null;
  };
  return (
    <div className="dialog-body">
      <div className="payment-summary">
        <BankMark bank={s.bank} />
        <div>
          <strong>
            {s.bank} · ••{s.last4}
          </strong>
          <small>Hạn trả {formatDate(s.dueDate)}</small>
        </div>
        <strong>
          {money(s.remaining)}
          <small>còn phải trả</small>
        </strong>
      </div>
      <div className="balance-detail">
        <p>Sao kê ngày {formatDate(s.statementDate)}</p>
        <dl>
          <div><dt>Tổng sao kê</dt><dd>{money(s.amount)}</dd></div>
          <div><dt>Trừ đã trả</dt><dd>{money(s.paid)}</dd></div>
          <div><dt>Còn phải trả</dt><dd>{money(s.remaining)}</dd></div>
        </dl>
        {s.minimum !== null && <p>Tối thiểu trên sao kê gốc {money(s.minimum)}</p>}
        {source ? (
          <details className="source-details">
            <summary><FileText size={17} />Đối chiếu nguồn</summary>
            <span className="source-caption">{source.title}</span>
            <pre>{source.sourceText || "Không đọc được văn bản. Hãy kiểm tra file gốc."}</pre>
          </details>
        ) : <p>Nguồn nhập thủ công</p>}
      </div>
      {s.remaining > 0 && (
        <form onSubmit={submitPayment}>
          <label>
            Số tiền đã trả (VND)
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max={s.remaining}
              step="1"
              required
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                newIntent();
              }}
            />
          </label>
          <label>
            Ngày thanh toán
            <input
              type="date"
              required
              min={s.statementDate}
              max={today}
              value={paidOn}
              onChange={(e) => {
                setPaidOn(e.target.value);
                newIntent();
              }}
            />
          </label>
          <label>
            Ghi chú (tùy chọn)
            <input
              value={note}
              maxLength={300}
              onChange={(e) => {
                setNote(e.target.value);
                newIntent();
              }}
              placeholder="Ví dụ: Thanh toán đợt 1"
            />
          </label>
          {Number(amount) > 0 && Number(amount) <= s.remaining && Number.isInteger(Number(amount)) && (
            <p className="impact">Sau khi ghi {money(Number(amount))}, còn {money(s.remaining - Number(amount))}.</p>
          )}
          <p className="helper">
            Chỉ ghi sổ. Ứng dụng không chuyển tiền.
          </p>
          <button className="button primary full" disabled={busy}>
            <CheckCheck size={17} />
            Lưu khoản đã trả
          </button>
        </form>
      )}
      <h3 className="history-title">Lịch sử thanh toán</h3>
      {historyError && (
        <p className="error-text" role="alert">
          {historyError}
        </p>
      )}
      {payments.length
        ? payments.map((p) => (
            <div
              className={`payment-history ${p.voidedAt ? "voided" : ""}`}
              key={p.id}
            >
              <div>
                <strong>{money(p.amount)}</strong>
                <small>
                  {formatDate(p.paidOn)}
                  {p.note ? ` · ${p.note}` : ""}
                </small>
              </div>
              {p.voidedAt ? (
                <span className="badge neutral">Đã hoàn tác</span>
              ) : undo === p.id ? (
                <button
                  className="text-button danger"
                  disabled={busy}
                  onClick={async () => {
                    if (await onVoid(p.id)) {
                      setUndo(null);
                      setAmount(String(s.remaining + p.amount));
                      newIntent();
                    }
                  }}
                >
                  Xác nhận hoàn tác · Còn {money(s.remaining + p.amount)}
                </button>
              ) : (
                <button
                  className="text-button muted"
                  disabled={busy}
                  onClick={() => setUndo(p.id)}
                >
                  Hoàn tác
                </button>
              )}
            </div>
          ))
        : !historyError && (
            <p className="subtle">Chưa ghi nhận khoản thanh toán nào.</p>
          )}
    </div>
  );
}
