import { defineConfig } from '@playwright/test';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
export default defineConfig({
 testDir: './tests/e2e', workers: 1, fullyParallel: false,
 use: { baseURL: 'http://localhost:4312', trace: 'retain-on-failure', launchOptions: process.env.SYSTEM_CHROMIUM ? { executablePath: process.env.SYSTEM_CHROMIUM } : {} },
 webServer: [
  { command: 'node --import tsx server/main.ts', cwd: resolve(process.env.BACKEND_DIR || '../card-credit-be'), url: 'http://localhost:4311/api/health', reuseExistingServer: false,
    env: { HOST: '127.0.0.1', PORT: '4311', CARD_CREDIT_ACCESS_KEY: 'synthetic-test-key-not-a-production-secret', COOKIE_SECURE: 'false', DATABASE_PATH: join(tmpdir(), `card-credit-e2e-${randomUUID()}.sqlite`) } },
  { command: 'npm run preview -- --host 127.0.0.1 --port 4312 --strictPort', url: 'http://localhost:4312', reuseExistingServer: false, env: { API_PROXY_TARGET: 'http://127.0.0.1:4311' } }
 ]
});
