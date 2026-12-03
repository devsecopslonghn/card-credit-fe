# Card Credit v2 frontend

Own React/Vite UI, self-hosted fonts, design system and unprivileged Nginx image.
Do not put persistence or backend services in this repo. shared/domain.ts mirrors
the BE HTTP DTO/schema; keep it identical to card-credit-be/shared/domain.ts.
Follow DESIGN.md. Run npm ci, install the sibling BE dependencies, then
./.agent/gates/verify.sh. Browser tests use a disposable SQLite DB via BACKEND_DIR;
they never alter the preview or production data. Node 24.12–24.x.
Nginx serves on 8080 and proxies /api to BACKEND_UPSTREAM. Public APP_ORIGIN is
configured in the BE. CI publishes/scans the image and records immutable release
metadata; chart version changes go through a separate PR, never a legacy auto-update.
