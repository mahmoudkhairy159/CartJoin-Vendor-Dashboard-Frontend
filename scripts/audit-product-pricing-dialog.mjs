import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/pricing-dialog', { recursive: true });
const browser = await chromium.launch();
const results = [];
const product = { id: 1, tenant_id: 1, vendor_id: 1, brand_id: null, type: 1, status: 1,
  sku: 'SKU-1', slug: 'sample-product', image: null, image_url: null, image_variants: [],
  sort_order: 1, is_featured: false, weight: null, weight_unit: null, width: null, height: null,
  depth: null, dimension_unit: null, tax_class_id: null, published_at: null,
  name: 'Sample product', description: 'Description', translations: {}, categories: [], images: [],
  variants: [{ id: 1, sku: 'VAR-1', name: 'Sample variant', price: 12, compare_at_price: null, is_active: true, sort_order: 1 }] };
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
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
          : path.endsWith('/tenant-workspaces')
            ? { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { ...pagination, total: 1 }, selected_workspace: null }
            : path.endsWith('/product/products/1') ? product : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(baseURL + '/products/1?tab=pricing');
        const trigger = page.getByTestId('create-product-price');
        await trigger.waitFor({ state: 'visible' });
        await trigger.click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement), null, { timeout: 3_000 });
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        const focusReturned = await trigger.evaluate((element) => element === document.activeElement);
        results.push({ width, language, appearance, focusReturned, ...state, errors,
          ok: focusReturned && state.overflow <= 2 && state.lang === language &&
            state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, ok: false, error: String(error), errors });
        console.error(`${width} ${language} ${appearance}: ${String(error)}`);
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync('qa-artifacts/pricing-dialog/results.json', JSON.stringify(results, null, 2));
await browser.close();
