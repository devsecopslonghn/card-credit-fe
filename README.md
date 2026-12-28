# Card Credit frontend

Node 24.12+, npm ci and npm run dev with the sibling backend on port 4310.
A Vietnamese mobile-first credit fund with quick capture for owner-funded
purchases, purchases on behalf, reimbursements, actual cashback, card
payments, and fees. Opening balances are snapshots; use adjustments rather
than rewriting snapshots when reconciling later. The dashboard shows cash
after reserving all known card debt; receivables are separate until collected.
Payment amounts/dates are manually confirmed bank observations, not inferred
from card spending. Export a private JSON backup and rehearse restore before
entering real data. No bank credentials, card numbers, or AI service needed.
Run ./.agent/gates/verify.sh with Playwright Chromium installed.
Publish each scanned image via master CI; promote exact digests in a separate
chart PR only after authentication and backup acceptance in the target.

VNĐ fields accept whole digits or Vietnamese thousands separators, with a
live formatted preview. Enter only the remaining net opening receivable once.
Use distinct notes for different purchases with the same card and amount.
A merchant refund links to a purchase and reverses the relevant spending in
the month posted. Specify any cancelled commission. Refunds cannot leave a
purchase over-collected. Payments leave the last bank observation unchanged.

Private exports contain the latest revision, ledger and a SHA-256 checksum
for accidental corruption. They are unencrypted. Keep them on a trusted
device. Restore checks the schema and checksum before asking to replace the
whole ledger, using the current destination revision. Legacy plain API
exports remain readable with an explicit warning. A conflict closes stale
editors and loads the newer record. Inspect it before entering changes again.

## Product references and private MCP

Under **Thiết lập → Thẻ tín dụng**, use **Tìm thẻ** or edit a card and
expand **Hồ sơ sản phẩm (tùy chọn)**. Store a public product name, terms
and a link to official sample artwork. Include the public source and date
checked. Never enter payment credentials, personal card photographs, signed
URLs or account details. Links open only on an explicit click. No product
website is contacted to calculate rewards.

Nginx proxies /mcp and both protected-resource discovery paths to the same
backend without the web cookie. The MCP server requires separate external
OAuth configuration. There is no OAuth secret or permanent integration
token in this app. The pin in CI is for synthetic tests only. Roll out
compatible clients together before saving profiles and refresh old tabs.
Keep a private current export before restoring an older file without profiles.

### iPhone quick view (no sign-in prompt)

Once both compatible images are deployed, sign in to the main site and open
**Thiết lập → Dashboard iPhone → Tạo link riêng**. Copy the URL once, open
it in Safari on the iPhone, then use Share → Add to Home Screen. Keep the
full link including its fragment. The fragment is not sent in HTTP URLs;
the read-only API receives it in an Authorization header, with cookies
omitted. The dashboard refreshes on reopen, manually, and once a minute
while visible. It does not cache financial data for offline viewing.

Anyone holding this link can see the quick-view balances. If it is lost or
shared accidentally, the owner can rotate or revoke it in Settings; the old
link then stops working. The link cannot access the normal ledger, make
MCP calls, or record transactions. Actual add-to-home-screen behavior must be
checked on an iPhone; the browser integration tests exercise the mobile layout
and private-link flow in Chromium.

### Cashback tracking

Open **Cashback** to view each card's reviewed policy version, conditions and
bank source. Set the actual cycle dates and a verified end-of-day baseline
for cap usage/eligible spend; leave fields unknown where the historical
record is missing. A marked full baseline permits blank bucket values to
mean zero. Do not use debt/used credit limit to reconstruct earlier rewards.
For an existing card purchase add confirmed posting date, actual MCC,
bank-classified category, eligibility, min-spend status and relevant
channel/day selection/order. A purchase on another person's behalf is not
assumed eligible. The calculator previews the next transaction without
writing it. Actual cashback and clawbacks remain financial transactions;
points and estimates are separate. A verified bank observation may be
updated without touching money. The quick-view dashboard shows only
aggregate estimates for complete direct-cashback cycles, separately from
actual accounting. Net ledger assets include cash, receivables and card
credit less debt; they are not distributable profit or a separate personal
wallet. No existing balances are reclassified automatically.


## Credit fund, not a household budget

The overview prioritizes net assets, available cash after reserving debt,
third-party receivables, owner funding due and retained actual profit.
Chờ bù separates who owes the fund: other people or the owner’s debit
account. Record purchases for yourself, actual debit top-ups and returns of
excess funding after a refund. Capital contributions/withdrawals and realised
profit withdrawals have separate entries, never personal spending categories.
Legacy personal entries and budgets remain preserved for historical compatibility.
The private iPhone glance uses the same aggregate calculations; reward
estimates and points are not treated as cash or withdrawable profit.

Card focus combines each card's debt, nominal statement schedule, confirmed
statement amount/date or calendar estimate, and owner-reported reward
progress. A full or zero report is dated and never credits money. It expires
when the known reward cycle ends or later relevant activity makes it stale.
Bank observations keep their verification date. Complete reward calculations
show actual cap usage per bucket without summing overlapping caps.
