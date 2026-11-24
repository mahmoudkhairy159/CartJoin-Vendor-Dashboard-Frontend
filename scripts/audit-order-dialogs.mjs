import { chromium, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/order-dialogs', { recursive: true });
const browser = await chromium.launch();
const results = [];
const order = { id: 1, tenant_id: 1, vendor_id: 1, order_number: 'ORD-1', status: 'pending',
  status_label: 'Pending', payment_status: null, payment_status_label: null,
  shipping_status: null, shipping_status_label: null, subtotal: '12.00', discount_total: '0.00',
  coupon_discount: '0.00', coupon_code: null, tax_total: '0.00', shipping_total: '0.00',
  grand_total: '12.00', payable_total: '12.00', gift_card_total: '0.00', wallet_total: '0.00',
  external_payment_due: '12.00', refunded_total: '0.00', paid_at: null, currency_id: null,
  placed_at: '2026-01-01T00:00:00Z', buyer_name: 'Sample buyer', shipping_address: null,
  items: [], payments: [], invoice_id: null, status_history: [], created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z' };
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
            : path.endsWith('/orders/1') ? order : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const checks = [];
      try {
        await page.goto(baseURL + '/orders/1');
        const tabs = page.getByTestId('order-detail-tabs').getByRole('tab');
        await tabs.first().waitFor({ state: 'visible' });
        const tabCount = await tabs.count();
        for (let index = 0; index < tabCount; index++) {
          await tabs.nth(index).click();
          await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
        }
        for (const [name, testId] of [['status', 'order-status-action'], ['shipment', 'create-shipment-button']]) {
          const trigger = page.getByTestId(testId);
          await trigger.waitFor({ state: 'visible' });
          await trigger.click();
          const dialog = page.getByRole('dialog');
          await dialog.waitFor({ state: 'visible' });
          await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement), null, { timeout: 3_000 });
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'hidden' });
          const focusReturned = await trigger.evaluate((element) => element === document.activeElement);
          checks.push({ name, focusReturned, ok: focusReturned });
        }
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ width, language, appearance, tabCount, checks, ...state, errors,
          ok: tabCount >= 5 && checks.length === 2 && checks.every((check) => check.ok) && state.overflow <= 2 &&
            state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') &&
            state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, checks, ok: false, error: String(error), errors });
        console.error(`${width} ${language} ${appearance}: ${String(error)}`);
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync('qa-artifacts/order-dialogs/results.json', JSON.stringify(results, null, 2));
await browser.close();
