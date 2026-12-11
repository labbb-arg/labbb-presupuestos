import { defineConfig } from '@playwright/test';
import { randomBytes } from 'node:crypto';
const secret = process.env.LABBB_ADMIN_SECRET || randomBytes(32).toString('base64url');
process.env.LABBB_ADMIN_SECRET = secret;
export default defineConfig({
  testDir: './tests/commercial',
  timeout: 45000,
  workers: 1,
  outputDir: 'commercial-test-results',
  use: { baseURL: 'http://127.0.0.1:4178', headless: true, trace: 'off' },
  webServer: [
    { command: 'node server/start-local.mjs', port: 8787, reuseExistingServer: false,
      env: { LABBB_ADMIN_SECRET: secret, LABBB_LOCAL_ORIGIN: 'http://127.0.0.1:4178', LABBB_LOCAL_DATA_DIR: '.labbb-local/commercial-ci' } },
    { command: 'node node_modules/vite/bin/vite.js preview --mode commercial --host 127.0.0.1', url: 'http://127.0.0.1:4178', reuseExistingServer: false }
  ]
});
