import { chromium, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/scoped-products', { recursive: true });
const browser = await chromium.launch();
const results = [];
const brand = { id: 1, name: 'Sample brand', slug: 'sample-brand', image_url: null,
  website_url: null, description: null, sort_order: 1 };
const category = { id: 1, parent_id: null, parent: null, name: 'Sample category', slug: 'sample-category',
  description: null, image_url: null, icon_url: null, sort_order: 1, children: [] };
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
            : path.endsWith('/brands/1') ? brand : path.endsWith('/category/categories/1') ? category
              : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      for (const route of ['/brands/1', '/categories/1']) {
        try {
          await page.goto(baseURL + route + '?tab=products');
          const tab = page.getByRole('tab').filter({ hasText: language === 'ar' ? 'المنتجات' : 'Products' }).first();
          await tab.waitFor({ state: 'visible' });
          const tabs = page.getByRole('tab');
          const tabCount = await tabs.count();
          for (let index = 0; index < tabCount; index++) {
            await tabs.nth(index).click();
            await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
          }
          await tab.click();
          await expect(tab).toHaveAttribute('aria-selected', 'true');
          const selected = await tab.getAttribute('aria-selected');
          const scoped = await page.locator('app-scoped-products-tab').isVisible();
          const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
            lang: document.documentElement.lang, dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme') }));
          await page.locator('app-detail-header app-action-button button').click();
          await page.waitForURL(route.startsWith('/brands') ? '**/brands' : '**/categories');
          const back = new URL(page.url()).pathname === (route.startsWith('/brands') ? '/brands' : '/categories');
          results.push({ route, width, language, appearance, tabCount, selected, scoped, back, ...state, errors: [...errors],
            ok: tabCount >= 2 && selected === 'true' && scoped && back && state.overflow <= 2 && state.lang === language &&
              state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
        } catch (error) {
          results.push({ route, width, language, appearance, ok: false, error: String(error), errors: [...errors] });
          console.error(`${width} ${language} ${appearance} ${route}: ${String(error)}`);
        }
        errors.length = 0;
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/2`);
    }
  }
}
writeFileSync('qa-artifacts/scoped-products/results.json', JSON.stringify(results, null, 2));
await browser.close();
