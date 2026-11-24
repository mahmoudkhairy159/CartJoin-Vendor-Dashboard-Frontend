import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/error-matrix', { recursive: true });
const browser = await chromium.launch();
const results = [];
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) {
    for (const appearance of ['light', 'dark']) {
      for (const authenticated of [false, true]) {
        const context = await browser.newContext({ viewport: { width, height } });
        await context.addInitScript(({ language, appearance, authenticated }) => {
          localStorage.setItem('ui.language', JSON.stringify(language));
          localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
          if (authenticated) localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 }));
        }, { language, appearance, authenticated });
        await context.route('**/api/**', async (route) => {
          const path = new URL(route.request().url()).pathname;
          const data = path.endsWith('/auth/get-info')
            ? { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
            : path.endsWith('/tenant-workspaces')
              ? { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { total: 1, current_page: 1, per_page: 20, last_page: 1 }, selected_workspace: null }
              : null;
          await route.fulfill({ json: { success: true, statusCode: 200, data } });
        });
        const page = await context.newPage();
        for (const path of authenticated ? ['/forbidden', '/route-that-does-not-exist', '/auth/logout'] : ['/route-that-does-not-exist']) {
          await page.goto(baseURL + path, { waitUntil: 'domcontentloaded' });
          if (path === '/auth/logout') await page.waitForURL('**/auth/login');
          await page.waitForFunction(() => document.body.innerText.trim().length > 30);
          const state = await page.evaluate(() => ({ lang: document.documentElement.lang,
            dir: document.documentElement.dir, dark: document.body.classList.contains('dark-theme'),
            text: document.body.innerText.trim().length, overflow: document.documentElement.scrollWidth - innerWidth }));
          const actual = new URL(page.url()).pathname;
          results.push({ path, authenticated, width, language, appearance, actual, ...state,
            ok: state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') &&
              state.dark === (appearance === 'dark') && state.text > 30 && state.overflow <= 2 &&
              (path !== '/auth/logout' || actual === '/auth/login') });
        }
        await context.close();
      }
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/4`);
    }
  }
}
writeFileSync('qa-artifacts/error-matrix/results.json', JSON.stringify(results, null, 2));
await browser.close();
