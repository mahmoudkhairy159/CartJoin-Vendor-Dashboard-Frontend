import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/product-detail-states', { recursive: true });
const browser = await chromium.launch();
const results = [];
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) {
    for (const appearance of ['light', 'dark']) {
      for (const mode of ['loading-ready', 'not-found', 'error-retry']) {
        const context = await browser.newContext({ viewport: { width, height } });
        await context.addInitScript(({ language, appearance }) => {
          localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 }));
          localStorage.setItem('ui.language', JSON.stringify(language));
          localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
        }, { language, appearance });
        let detailRequests = 0;
        await context.route('**/api/**', async (route) => {
          const path = new URL(route.request().url()).pathname;
          const pagination = { total: 0, current_page: 1, per_page: 15, last_page: 1, from: null, to: null };
          if (path.endsWith('/product/products/1')) {
            detailRequests++;
            if (mode === 'loading-ready' && detailRequests === 1) await new Promise((resolve) => setTimeout(resolve, 800));
            if (mode === 'not-found' || (mode === 'error-retry' && detailRequests === 1)) {
              const status = mode === 'not-found' ? 404 : 500;
              await route.fulfill({ status, json: { success: false, statusCode: status, message: 'Fixture error' } });
              return;
            }
            const data = { id: 1, sku: 'SKU-1', name: language === 'ar' ? 'منتج تجريبي' : 'Sample product',
              type: 1, status: 1, image_url: null, image_variants: [], description: 'Description',
              images: [], variants: [], translations: {} };
            await route.fulfill({ json: { success: true, statusCode: 200, data } });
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
          await page.goto(baseURL + '/products/1', { waitUntil: 'domcontentloaded' });
          const detail = page.locator('app-detail-page');
          let loading = false;
          if (mode === 'loading-ready') {
            await detail.locator('cj-skeleton').first().waitFor({ state: 'visible' });
            loading = true;
          }
          const target = mode === 'not-found' ? detail.locator('app-not-found-state')
            : mode === 'error-retry' ? detail.locator('app-error-state') : detail.locator('app-detail-header');
          await target.waitFor({ state: 'visible' });
          let interaction = true;
          if (mode === 'error-retry') {
            await target.locator('button').click();
            await detail.locator('app-detail-header').waitFor({ state: 'visible' });
          } else if (mode === 'not-found') {
            await target.locator('button').click();
            await page.waitForURL('**/products');
          } else interaction = loading;
          const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
            lang: document.documentElement.lang, dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme') }));
          results.push({ width, language, appearance, mode, loading, interaction, ...state, errors,
            ok: interaction && state.overflow <= 2 && state.lang === language &&
              state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
        } catch (error) {
          results.push({ width, language, appearance, mode, ok: false, error: String(error), errors });
        }
        await context.close();
      }
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/3`);
    }
  }
}
writeFileSync('qa-artifacts/product-detail-states/results.json', JSON.stringify(results, null, 2));
await browser.close();
