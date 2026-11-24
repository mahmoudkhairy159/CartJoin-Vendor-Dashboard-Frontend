import { chromium, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/product-tabs-edit', { recursive: true });
const product = { id: 1, tenant_id: 1, vendor_id: 1, brand_id: null, type: 1, status: 1,
  sku: 'SKU-1', slug: 'sample-product', image: null, image_url: null, image_variants: [],
  sort_order: 1, is_featured: false, weight: null, weight_unit: null, width: null, height: null,
  depth: null, dimension_unit: null, tax_class_id: null, published_at: null,
  name: 'Sample product', description: 'Description',
  translations: { en: { name: 'Sample product' }, ar: { name: 'منتج تجريبي' } },
  categories: [], images: [], variants: [{ id: 1, sku: 'VAR-1', name: 'Sample variant', price: 12,
    compare_at_price: null, is_active: true, sort_order: 1 }] };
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
        await page.goto(baseURL + '/products/1');
        const tabGroup = page.getByTestId('product-detail-tabs');
        await tabGroup.waitFor({ state: 'visible' });
        const tabs = tabGroup.getByRole('tab');
        const tabCount = await tabs.count();
        let selectedCount = 0;
        for (let index = 0; index < tabCount; index++) {
          await tabs.nth(index).click();
          await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
          selectedCount++;
        }
        await page.getByTestId('product-edit-1').click();
        await page.waitForURL('**/products/1/edit');
        await page.locator('[data-form-group="en"] [data-form-control="name"]').waitFor({ state: 'visible' });
        const englishValue = await page.locator('[data-form-group="en"] [data-form-control="name"]').inputValue();
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ width, language, appearance, tabCount, selectedCount, englishValue, ...state, errors,
          ok: tabCount >= 5 && selectedCount === tabCount && englishValue === 'Sample product' &&
            state.overflow <= 2 && state.lang === language &&
            state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, ok: false, error: String(error), errors });
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync('qa-artifacts/product-tabs-edit/results.json', JSON.stringify(results, null, 2));
await browser.close();
