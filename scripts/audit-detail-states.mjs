import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const routes = [...new Set(readFileSync('docs/vendor-dashboard-ui-audit.md', 'utf8').split('\n')
  .filter((line) => line.startsWith('| /') && line.includes(':id'))
  .map((line) => line.split('|')[1].trim()))];
const output = 'qa-artifacts/detail-matrix';
mkdirSync(output, { recursive: true });
const browser = await chromium.launch();
const results = [];
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) {
    for (const appearance of ['light', 'dark']) {
      if (process.env.AUDIT_MODE && process.env.AUDIT_MODE !== `${width}-${language}-${appearance}`) continue;
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(({ language, appearance }) => {
        localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 }));
        localStorage.setItem('ui.language', JSON.stringify(language));
        localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
      }, { language, appearance });
      await context.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        const pagination = { total: 0, current_page: 1, per_page: 15, last_page: 1, from: null, to: null };
        if (/\/1$/.test(path)) {
          await route.fulfill({ status: 404, json: { success: false, statusCode: 404, message: 'Not found' } });
          return;
        }
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
          : path.endsWith('/tenant-workspaces')
            ? { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { ...pagination, total: 1 }, selected_workspace: null }
            : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      for (const route of routes) {
        const path = route.replace(':id', '1');
        const errors = [];
        const onError = (error) => errors.push(error.message);
        page.on('pageerror', onError);
        try {
          await page.goto(baseURL + path, { waitUntil: 'domcontentloaded' });
          await page.waitForFunction(() => document.body.innerText.trim().length > 30, null, { timeout: 5_000 });
          const state = await page.evaluate(() => ({ lang: document.documentElement.lang,
            dir: document.documentElement.dir, dark: document.body.classList.contains('dark-theme'),
            overflow: document.documentElement.scrollWidth - innerWidth, bodyText: document.body.innerText.trim().length }));
          const result = { route, path, width, language, appearance, ...state,
            actual: new URL(page.url()).pathname, errors,
            ok: new URL(page.url()).pathname === path && state.lang === language &&
              state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') &&
              state.overflow <= 2 && state.bodyText > 30 && errors.length === 0 };
          results.push(result);
          if (!result.ok) await page.screenshot({ path: join(output, `${width}-${language}-${appearance}-${path.replaceAll('/', '_')}.png`), fullPage: true });
        } catch (error) {
          results.push({ route, path, width, language, appearance, ok: false, error: String(error) });
        }
        page.off('pageerror', onError);
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/${routes.length}`);
    }
  }
}
writeFileSync(join(output, process.env.AUDIT_MODE ? `results-${process.env.AUDIT_MODE}.json` : 'results.json'), JSON.stringify(results, null, 2));
await browser.close();
