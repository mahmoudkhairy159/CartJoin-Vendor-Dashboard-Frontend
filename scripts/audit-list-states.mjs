import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/list-states', { recursive: true });
const browser = await chromium.launch();
const results = [];
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) {
    for (const appearance of ['light', 'dark']) {
      for (const mode of ['loading-empty', 'filtered-empty', 'error-retry']) {
        const context = await browser.newContext({ viewport: { width, height } });
        await context.addInitScript(({ language, appearance }) => {
          localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 }));
          localStorage.setItem('ui.language', JSON.stringify(language));
          localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
        }, { language, appearance });
        let productRequests = 0;
        await context.route('**/api/**', async (route) => {
          const path = new URL(route.request().url()).pathname;
          const pagination = { total: 0, current_page: 1, per_page: 15, last_page: 1, from: null, to: null };
          if (path.endsWith('/product/products')) {
            productRequests++;
            if (mode === 'loading-empty' && productRequests === 1) await new Promise((resolve) => setTimeout(resolve, 800));
            if (mode === 'error-retry' && productRequests === 1) {
              await route.fulfill({ status: 500, json: { success: false, statusCode: 500, message: 'Fixture error' } });
              return;
            }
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
          await page.goto(baseURL + (mode === 'filtered-empty' ? '/products?search=Unmatched' : '/products'), { waitUntil: 'domcontentloaded' });
          let loading = false;
          if (mode === 'loading-empty') {
            await page.locator('app-loading-block').first().waitFor({ state: 'visible', timeout: 3_000 });
            loading = true;
          }
          const target = mode === 'filtered-empty' ? page.getByTestId('products-filtered-empty')
            : mode === 'error-retry' ? page.locator('app-error-state') : page.getByTestId('products-empty');
          await target.waitFor({ state: 'visible' });
          const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
            lang: document.documentElement.lang, dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme') }));
          let interaction = true;
          if (mode === 'filtered-empty') {
            await target.locator('button').click();
            await page.waitForURL((url) => !url.searchParams.has('search'));
          } else if (mode === 'error-retry') {
            await target.locator('button').click();
            await page.getByTestId('products-empty').waitFor({ state: 'visible' });
          } else interaction = loading;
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
writeFileSync('qa-artifacts/list-states/results.json', JSON.stringify(results, null, 2));
await browser.close();
