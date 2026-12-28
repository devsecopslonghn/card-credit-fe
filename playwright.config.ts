import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';
export default defineConfig({
 testDir: './tests/e2e', workers: 1, fullyParallel: false,
 use: { baseURL: 'http://localhost:4312', trace: 'retain-on-failure', launchOptions: process.env.SYSTEM_CHROMIUM ? { executablePath: process.env.SYSTEM_CHROMIUM } : {} },
 webServer: [
  { command: 'node --import tsx tests/browser.ts', cwd: resolve(process.env.BACKEND_DIR || '../card-credit-be'), url: 'http://localhost:4311/api/health', reuseExistingServer: false,
  },
  { command: 'npm run preview -- --host 127.0.0.1 --port 4312 --strictPort', url: 'http://localhost:4312', reuseExistingServer: false, env: { API_PROXY_TARGET: 'http://127.0.0.1:4311' } }
 ]
});
