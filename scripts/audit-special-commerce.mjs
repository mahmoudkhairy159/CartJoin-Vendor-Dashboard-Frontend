import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const browser = await chromium.launch();
const results = [];
mkdirSync('qa-artifacts/special-commerce', { recursive: true });
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) for (const appearance of ['light', 'dark']) {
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
      if (path.endsWith('/auth/get-info')) data = { id: 7, tenant_id: 1, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } };
      else if (path.endsWith('/tenant-workspaces')) data = { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { ...pagination, total: 1 }, selected_workspace: null };
      else if (path.endsWith('/feature-access')) data = { actions: [], quotas: {} };
      else if (path.endsWith('/permissions')) data = {};
      else if (path.endsWith('/flash-sales')) data = { data: [{ id: 31, name: 'Autumn offers', starts_at: '2026-11-01T00:00:00Z', ends_at: '2026-12-01T00:00:00Z', phase: 'active', accepts_vendor_proposals: true, buyer_release_available: false }], pagination: { ...pagination, total: 1 } };
      else if (path.endsWith('/flash-sales/31/proposals')) data = { data: [], pagination };
      else if (path.endsWith('/flash-sales/31/report')) data = { items: [], totals: [] };
      else if (path.endsWith('/price-list-agreements')) data = { data: [{ id: 42, variant_id: 123, state: 1, unit_floor: '12.50', funding_owner: 1, tenant_funding_per_unit: '0.00', allow_stacking: false, terms: { currency_id: 1, currency_code: 'EGP', company_id: null, location_id: null, user_group_id: null, channel_id: null, valid_from: '2026-11-01T00:00:00Z', valid_to: '2026-12-01T00:00:00Z', tiers: [] } }], pagination: { ...pagination, total: 1 } };
      await route.fulfill({ json: { success: true, statusCode: 200, data } });
    });
    const page = await context.newPage(); page.setDefaultTimeout(4000);
    for (const path of ['/flash-sales', '/price-list-agreements']) {
      const errors = []; const onError = e => errors.push(e.message); page.on('pageerror', onError);
      try {
        await page.goto(baseURL + path);
        if (path === '/flash-sales') {
          await page.getByText('Autumn offers').and(page.locator(':visible')).first().waitFor();
          await page.locator('app-data-table app-action-button:visible').first().click();
          await page.getByTestId('vendor-flash-sales-proposals-empty').waitFor();
          await page.locator('app-entity-card').last().locator('app-action-button:visible').last().click();
        } else {
          await page.getByText('#123').and(page.locator(':visible')).first().waitFor();
          await page.locator('app-data-table app-action-button:visible').first().click();
        }
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, lang: document.documentElement.lang, dir: document.documentElement.dir, dark: document.body.classList.contains('dark-theme') }));
        results.push({ path, width, language, appearance, ...state, errors, ok: state.overflow <= 2 && state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (e) { results.push({ path, width, language, appearance, ok: false, error: String(e), errors }); }
      page.off('pageerror', onError);
    }
    await context.close(); console.log(`${width} ${language} ${appearance}: ${results.filter(r => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/2`);
  }
}
writeFileSync('qa-artifacts/special-commerce/results.json', JSON.stringify(results, null, 2));
await browser.close();
