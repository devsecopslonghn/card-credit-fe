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
