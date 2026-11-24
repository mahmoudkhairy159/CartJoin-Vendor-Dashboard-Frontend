import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const routes = [...new Set(readFileSync('docs/vendor-dashboard-ui-audit.md', 'utf8').split('\n')
  .filter((line) => line.startsWith('| /') && line.includes(':id') && line.includes('| audited |'))
  .map((line) => line.split('|')[1].trim()))];
mkdirSync('qa-artifacts/populated-details', { recursive: true });
const sample = { id: 1, tenant_id: 1, vendor_id: 1, name: 'Sample record', title: 'Sample record',
  email: 'sample@example.test', phone: null, status: 1, status_label: 'Pending', is_active: true,
  is_owner: false, role_id: 4, role: { id: 4, name: 'Sample role', permission_type: 1, permissions: null },
  order_number: 'ORD-1', sku: 'SKU-1', slug: 'sample-record', code: 'CODE-1', number: 'NUM-1',
  amount: '12.00', total: '12.00', subtotal: '12.00', grand_total: '12.00',
  currency: { id: 1, code: 'USD', symbol: '$' }, currency_code: 'USD',
  description: 'Sample description', translations: { en: { name: 'Sample record', title: 'Sample record' }, ar: { name: 'سجل تجريبي', title: 'سجل تجريبي' } },
  items: [], payments: [], shipments: [], variants: [], images: [], categories: [], status_history: [],
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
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
            : path.endsWith('/permissions') ? {}
              : /\/1$/.test(path) ? sample : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      for (const route of routes) {
        const path = route.replace(':id', '1');
        const errors = [];
        const onError = (error) => errors.push(error.message);
        page.on('pageerror', onError);
        try {
          await page.goto(baseURL + path);
          await page.waitForFunction(() => document.body.innerText.trim().length > 60, null, { timeout: 5_000 });
          await page.waitForTimeout(150);
          const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
            lang: document.documentElement.lang, dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme'),
            content: (document.querySelector('main')?.innerText ?? document.body.innerText).trim().slice(0, 300),
            errorState: !!document.querySelector('app-error-state'), loading: !!document.querySelector('app-loading-block') }));
          results.push({ route, width, language, appearance, ...state, errors,
            ok: !state.errorState && !state.loading && state.overflow <= 2 && state.lang === language &&
              state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
        } catch (error) {
          results.push({ route, width, language, appearance, ok: false, error: String(error), errors });
        }
        page.off('pageerror', onError);
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/${routes.length}`);
    }
  }
}
writeFileSync(`qa-artifacts/populated-details/${process.env.AUDIT_MODE ? `results-${process.env.AUDIT_MODE}` : 'results'}.json`, JSON.stringify(results, null, 2));
await browser.close();
