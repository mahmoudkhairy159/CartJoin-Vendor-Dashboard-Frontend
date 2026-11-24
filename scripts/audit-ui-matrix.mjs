import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const rows = readFileSync('docs/vendor-dashboard-ui-audit.md', 'utf8')
  .split('\n')
  .filter((line) => line.startsWith('| /'))
  .map((line) => line.split('|')[1].trim())
  .filter((route) => !route.includes(':') && !route.includes('*') && !route.startsWith('/auth/') && route !== '/forbidden');
const routes = [...new Set(rows)];
const output = 'qa-artifacts/ui-matrix';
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
        let data = { data: [], pagination };
        if (path.endsWith('/auth/get-info')) {
          data = { id: 7, tenant_id: 1, vendor_id: 1, name: 'Audit vendor', is_owner: 1,
            role: { id: 1, permission_type: 1, permissions: null } };
        } else if (path.endsWith('/tenant-workspaces')) {
          data = { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { ...pagination, total: 1 }, selected_workspace: null };
        } else if (path.endsWith('/feature-access')) {
          data = { actions: [], quotas: {} };
        } else if (path.endsWith('/permissions')) {
          data = {};
        }
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      for (const route of routes) {
        const errors = [];
        const onPageError = (error) => errors.push(error.message);
        page.on('pageerror', onPageError);
        let result;
        try {
          await page.goto(baseURL + route, { waitUntil: 'domcontentloaded', timeout: 20_000 });
          await page.waitForFunction(() => document.body.innerText.trim().length > 30, null, { timeout: 5_000 });
          await page.locator('app-loading-block').first().waitFor({ state: 'hidden', timeout: 3_000 }).catch(() => {});
          await page.waitForTimeout(100);
          const state = await page.evaluate(() => ({
            title: document.title,
            lang: document.documentElement.lang,
            dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme'),
            bodyText: document.body.innerText.trim().length,
            content: (document.querySelector('main')?.innerText ?? document.body.innerText).trim().slice(0, 500),
            overflow: document.documentElement.scrollWidth - innerWidth,
          }));
          const destination = new URL(page.url()).pathname;
          const redirected = destination !== route && !(
            (route === '/reports' && destination === '/reports/revenue') ||
            (route === '/notifications' && destination === '/notifications/inbox')
          );
          result = { route, width, language, appearance, ...state, redirected, errors,
            ok: !redirected && state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') &&
              state.dark === (appearance === 'dark') && state.bodyText > 30 && state.overflow <= 2 && errors.length === 0 };
          if (!result.ok) {
            const slug = route.replaceAll('/', '_');
            await page.screenshot({ path: join(output, `${width}-${language}-${appearance}-${slug}.png`), fullPage: true });
          }
          if (process.env.AUDIT_CAPTURE === '1') {
            const slug = route.replaceAll('/', '_');
            await page.screenshot({ path: join(output, `${width}-${language}-${appearance}-${slug}-capture.png`), fullPage: true });
          }
        } catch (error) {
          result = { route, width, language, appearance, ok: false, error: String(error) };
        }
        results.push(result);
        page.off('pageerror', onPageError);
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/${routes.length}`);
    }
  }
}
writeFileSync(join(output, process.env.AUDIT_MODE ? `results-${process.env.AUDIT_MODE}.json` : 'results.json'), JSON.stringify(results, null, 2));
await browser.close();
console.log(`Wrote ${results.length} route-mode observations to ${output}/results.json`);
