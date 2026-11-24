import { chromium, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const routes = ['/refunds/1', '/commissions/1', '/settlements/1', '/payouts/1',
  '/invoices/1', '/taxes/1', '/notifications/inbox/1'];
mkdirSync('qa-artifacts/readonly-details', { recursive: true });
const sample = { id: 1, tenant_id: 1, vendor_id: 1, name: 'Sample record', title: 'Sample notification',
  body: 'A sample notification body', description: 'Sample description', status: 1, status_label: 'Pending',
  order_id: 1, order_number: 'ORD-1', payment_id: 1, settlement_id: 1, invoice_number: 'INV-1',
  code: 'CODE-1', rate: '10.00', amount: '12.00', total: '12.00', subtotal: '12.00',
  grand_total: '12.00', currency_code: 'USD', currency: { id: 1, code: 'USD', symbol: '$' },
  series: 'standard', pdf_ready: false, tax_rate: '0.00',
  vendor_totals: { subtotal: '12.00', discount_total: '0.00', tax_total: '0.00', shipping_total: '0.00', grand_total: '12.00' },
  buyer: { name: 'Sample buyer', address_line_1: null, address_line_2: null, city: null, state: null, country: null, postal_code: null },
  issuer_snapshot: null,
  period_start: '2026-01-01', period_end: '2026-01-31',
  items: [], payments: [], shipments: [], lines: [], orders: [], details: [],
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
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
            : /\/1$/.test(path) ? sample : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      for (const route of routes) {
        const errors = [];
        const onError = (error) => errors.push(error.message);
        page.on('pageerror', onError);
        try {
          await page.goto(baseURL + route);
          await page.waitForFunction(() => document.querySelector('main')?.innerText.trim().length > 100, null, { timeout: 5_000 });
          const tabs = page.getByRole('tab');
          const tabCount = await tabs.count();
          for (let index = 0; index < tabCount; index++) {
            await tabs.nth(index).click();
            await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
          }
          let printCount = null;
          if (route === '/invoices/1') {
            await page.evaluate(() => {
              window.auditPrintCount = 0;
              window.print = () => { window.auditPrintCount++; };
            });
            await page.getByTestId('invoice-print').click();
            await page.getByTestId('invoice-download').click();
            printCount = await page.evaluate(() => window.auditPrintCount);
          }
          const backButton = page.locator('app-detail-header app-action-button:has(.ri-arrow-go-back-line) button, [data-testid="notification-back"]').first();
          let back = false;
          if (await backButton.isVisible()) {
            await backButton.click();
            await page.waitForURL((url) => url.pathname !== route);
            back = true;
          }
          const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
            lang: document.documentElement.lang, dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme') }));
          results.push({ route, width, language, appearance, tabCount, printCount, back, ...state, errors,
            ok: (route !== '/invoices/1' || printCount === 2) && state.overflow <= 2 && state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') &&
              state.dark === (appearance === 'dark') && errors.length === 0 });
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
writeFileSync('qa-artifacts/readonly-details/results.json', JSON.stringify(results, null, 2));
await browser.close();
