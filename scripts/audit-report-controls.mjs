import { chromium, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const reportTypes = ['revenue', 'orders', 'inventory', 'coupons', 'payments', 'shipping', 'products', 'users', 'refunds', 'profit'];
mkdirSync('qa-artifacts/report-controls', { recursive: true });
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
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(baseURL + '/reports/revenue');
        const type = page.getByTestId('report-type');
        await type.waitFor({ state: 'visible' });
        let selectedTypes = 0;
        for (let index = 0; index < reportTypes.length; index++) {
          await type.click();
          await page.getByRole('option').nth(index).click();
          await page.waitForURL(`**/reports/${reportTypes[index]}`);
          await page.waitForTimeout(250);
          selectedTypes++;
        }
        const period = page.getByTestId('report-period');
        await period.click();
        await page.getByRole('option', { name: language === 'ar' ? 'أسبوعي' : 'Weekly' }).click();
        await expect(period).toContainText(language === 'ar' ? 'أسبوعي' : 'Weekly');
        const empty = page.locator('app-empty-state');
        await empty.waitFor({ state: 'visible' });
        await empty.getByRole('button').click();
        await page.goto(baseURL + '/reports/unknown-type');
        await type.waitFor({ state: 'visible' });
        await expect(type).toContainText(language === 'ar' ? 'الإيرادات' : 'Revenue');
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ width, language, appearance, selectedTypes, ...state, errors,
          ok: selectedTypes === reportTypes.length && state.overflow <= 2 && state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') &&
            state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, ok: false, error: String(error), errors });
        console.error(`${width} ${language} ${appearance}: ${String(error)}`);
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync('qa-artifacts/report-controls/results.json', JSON.stringify(results, null, 2));
await browser.close();
