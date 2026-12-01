// Reuses the root Playwright 1.65.1 installation (not modified). The app is served from the production build with `vite preview`.
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', timeout: 30000, fullyParallel: false, workers: 1, retries: 0, reporter: [['list']],
  // The original suites assert the Spanish wording: they run with the stored preference 'es'. Specs about the default language and the selector (e2e/i18n.spec.ts) override this.
  use: { baseURL: 'http://127.0.0.1:4173', headless: true, viewport: { width: 1280, height: 900 }, trace: 'off', storageState: { cookies: [], origins: [{ origin: 'http://127.0.0.1:4173', localStorage: [{ name: 'pd.locale', value: 'es' }] }] } },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: { command: 'npm run preview', url: 'http://127.0.0.1:4173', reuseExistingServer: false, timeout: 30000 },
});
