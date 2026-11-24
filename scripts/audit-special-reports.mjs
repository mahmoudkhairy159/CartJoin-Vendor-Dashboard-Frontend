import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const routes = ['/reports/customer-cohorts', '/reports/shopping-funnel',
  '/reports/order-operations', '/reports/merchant-lifecycle'];
mkdirSync('qa-artifacts/special-reports', { recursive: true });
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
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
          : path.endsWith('/tenant-workspaces')
            ? { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { ...pagination, total: 1 }, selected_workspace: null }
            : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      for (const route of routes) {
        const errors = [];
        const onError = (error) => errors.push(error.message);
        page.on('pageerror', onError);
        try {
          await page.goto(baseURL + route);
          const form = page.locator('form.filters');
          await form.waitFor({ state: 'visible' });
          await form.locator('button[type="submit"]').click();
          await form.locator('button[type="button"]').click();
          const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
            lang: document.documentElement.lang, dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme') }));
          results.push({ route, width, language, appearance, ...state, errors,
            ok: state.overflow <= 2 && state.lang === language &&
              state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
        } catch (error) {
          results.push({ route, width, language, appearance, ok: false, error: String(error), errors });
        }
        page.off('pageerror', onError);
      }
      const errors = [];
      const onError = (error) => errors.push(error.message);
      page.on('pageerror', onError);
      try {
        await page.goto(baseURL + '/reports/export-history');
        const select = page.locator('app-report-export-operations select').first();
        await select.waitFor({ state: 'visible' });
        await select.selectOption('queued');
        await page.locator('app-report-export-operations button').first().click();
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ route: '/reports/export-history', width, language, appearance, ...state, errors,
          ok: state.overflow <= 2 && state.lang === language &&
            state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ route: '/reports/export-history', width, language, appearance, ok: false, error: String(error), errors });
      }
      page.off('pageerror', onError);
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/5`);
    }
  }
}
writeFileSync('qa-artifacts/special-reports/results.json', JSON.stringify(results, null, 2));
await browser.close();
