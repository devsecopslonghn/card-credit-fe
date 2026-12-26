# Card Credit frontend v2

Personal statement/payment desk: outstanding balance by due month, next due date,
statement inbox and source review, partial/full payment records, cards and email settings.
Vietnamese UI, self-hosted Geist fonts, desktop/mobile layouts. See DESIGN.md.

## Development

Node 24.12–24.x. npm ci, then npm run dev. Run the sibling card-credit-be on 4310
with APP_ORIGIN=http://localhost:5173. The frontend proxies /api through Vite.
There is no Node backend inside the production FE container; Nginx serves on 8080.
BACKEND_UPSTREAM defaults to card-credit-backend:4310; the v2 Helm chart sets it to
the matching backend Service. Keep FE and BE v2 together (the v1 API is incompatible).

## Checks

Clone card-credit-be beside this repo and npm ci there. npm ci here, then
npx playwright install chromium. Run ./.agent/gates/verify.sh. BACKEND_DIR can point
to another backend checkout. Tests start a dedicated seeded BE on 4311 and built FE
on 4312, compare the shared schema and exercise the HTTP proxy, confirmations,
payments/undo, login retry and 320–1440px layouts. Demo seed never reaches live data.

## Release

CI validates browsers, scans and publishes the exact scanned image on master push.
Use the release-metadata artifact (SHA/digest) in the v2/ chart directory of
card-credit-helm-chart. The root chart is historical. Neither publication nor local acceptance restores a retired application.
