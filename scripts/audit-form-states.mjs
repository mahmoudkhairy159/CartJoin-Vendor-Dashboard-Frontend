import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/form-states', { recursive: true });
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
        const pagination = { total: 0, current_page: 1, per_page: 15, last_page: 1, from: null, to: null };
        if (path.endsWith('/product/products') && route.request().method() === 'POST') {
          await new Promise((resolve) => setTimeout(resolve, 800));
          await route.fulfill({ json: { success: true, statusCode: 201, data: { id: 1 } } });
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
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(baseURL + '/products/new');
        const submit = page.getByTestId('save-product');
        await submit.waitFor({ state: 'visible' });
        await submit.click();
        await page.getByTestId('product-form__summary').waitFor({ state: 'visible' });
        const invalid = await page.getByTestId('product-form__summary').count();
        const focusedInvalid = await page.evaluate(() => document.activeElement?.closest('[data-form-control="name"]') !== null);
        await page.locator('[data-form-group="en"] [data-form-control="name"]').fill('Sample product');
        const localeTabs = page.locator('app-translatable-input').getByRole('tab');
        await localeTabs.nth(1).click();
        await page.locator('[data-form-group="ar"] [data-form-control="name"]').fill('منتج تجريبي');
        await submit.click();
        await page.waitForFunction(() => document.querySelector('[data-testid="save-product"]')?.hasAttribute('disabled'), null, { timeout: 3_000 });
        const disabled = await submit.isDisabled();
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ width, language, appearance, invalid, focusedInvalid, disabled, ...state, errors,
          ok: invalid > 0 && focusedInvalid && disabled && state.overflow <= 2 &&
            state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') &&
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
writeFileSync('qa-artifacts/form-states/results.json', JSON.stringify(results, null, 2));
await browser.close();
