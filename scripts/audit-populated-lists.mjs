import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const routes = ['/orders', '/inventory', '/inventory/adjustments', '/returns', '/refunds', '/shipping',
  '/vendor-staff/invites', '/vendor-staff', '/vendor-roles', '/commissions', '/commissions/adjustments',
  '/settlements', '/payouts', '/invoices', '/reviews', '/questions', '/taxes', '/faqs', '/brands',
  '/categories', '/notifications/inbox'];
mkdirSync('qa-artifacts/populated-lists', { recursive: true });
const sample = { id: 1, tenant_id: 1, vendor_id: 1, name: 'Sample record', title: 'Sample record',
  email: 'sample@example.test', phone: null, status: 1, status_label: 'Pending', is_active: true,
  is_owner: false, role_id: 4, role: { id: 4, name: 'Sample role', permission_type: 1, permissions: null },
  order_id: 1, order_number: 'ORD-1', invoice_number: 'INV-1', sku: 'SKU-1', slug: 'sample-record',
  code: 'CODE-1', number: 'NUM-1', amount: '12.00', total: '12.00', subtotal: '12.00',
  grand_total: '12.00', currency_code: 'USD', description: 'Sample description',
  series: 'standard', pdf_ready: false, tax_rate: '0.00',
  vendor_totals: { subtotal: '12.00', discount_total: '0.00', tax_total: '0.00', shipping_total: '0.00', grand_total: '12.00' },
  buyer: { name: 'Sample buyer', address_line_1: null, address_line_2: null, city: null, state: null, country: null, postal_code: null },
  translations: { en: { name: 'Sample record', title: 'Sample record' }, ar: { name: 'سجل تجريبي', title: 'سجل تجريبي' } },
  items: [], payments: [], shipments: [], variants: [], images: [], categories: [],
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
        const pagination = { total: 1, current_page: 1, per_page: 15, last_page: 1, from: 1, to: 1 };
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
          : path.endsWith('/tenant-workspaces')
            ? { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination, selected_workspace: null }
            : path.endsWith('/permissions') ? {}
              : { data: [sample], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      for (const route of routes) {
        const errors = [];
        const onError = (error) => errors.push(error.message);
        page.on('pageerror', onError);
        try {
          await page.goto(baseURL + route);
          await page.waitForFunction(() => document.querySelector('main')?.innerText.trim().length > 40, null, { timeout: 5_000 });
          await page.waitForTimeout(150);
          const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
            lang: document.documentElement.lang, dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme'),
            content: (document.querySelector('main')?.innerText ?? document.body.innerText).trim().slice(0, 280),
            rowCount: document.querySelectorAll('app-data-table tbody tr').length,
            errorState: !!document.querySelector('app-error-state') }));
          const rowLink = page.locator('app-data-table tbody tr a[href]').first();
          let navigated = null;
          if (await rowLink.isVisible()) {
            const target = await rowLink.getAttribute('href');
            await rowLink.click();
            await page.waitForURL((url) => url.pathname !== route);
            navigated = { target, actual: new URL(page.url()).pathname };
          }
          results.push({ route, width, language, appearance, ...state, navigated, errors,
            ok: !state.errorState && state.overflow <= 2 && state.lang === language &&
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
writeFileSync(`qa-artifacts/populated-lists/${process.env.AUDIT_MODE ? `results-${process.env.AUDIT_MODE}` : 'results'}.json`, JSON.stringify(results, null, 2));
await browser.close();
