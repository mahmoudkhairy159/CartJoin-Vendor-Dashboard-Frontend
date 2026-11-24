import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/permission-matrix', { recursive: true });
const browser = await chromium.launch();
const results = [];
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) {
    for (const appearance of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(({ language, appearance }) => {
        localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 }));
        localStorage.setItem('ui.language', JSON.stringify(language));
        localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
      }, { language, appearance });
      await context.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Limited vendor', is_owner: 0, role: { id: 2, permission_type: 2, permissions: [] } }
          : path.endsWith('/tenant-workspaces')
            ? { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { total: 1, current_page: 1, per_page: 20, last_page: 1 }, selected_workspace: null }
            : null;
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      await page.goto(baseURL + '/products');
      await page.waitForURL('**/forbidden');
      const state = await page.evaluate(() => ({ lang: document.documentElement.lang,
        dir: document.documentElement.dir, dark: document.body.classList.contains('dark-theme'),
        text: document.body.innerText.trim().length, overflow: document.documentElement.scrollWidth - innerWidth }));
      results.push({ width, language, appearance, ...state,
        ok: state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') &&
          state.dark === (appearance === 'dark') && state.text > 30 && state.overflow <= 2 });
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync('qa-artifacts/permission-matrix/results.json', JSON.stringify(results, null, 2));
await browser.close();
