# Card Credit frontend

Node 24.12+, npm ci and npm run dev with the sibling backend on port 4310.
A Vietnamese mobile-first owner ledger with quick capture for personal
expenses, purchases on behalf, reimbursements, actual cashback, card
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
