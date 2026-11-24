import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/special-lists', { recursive: true });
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
        const pagination = { total: 1, current_page: 1, per_page: 15, last_page: 1, from: 1, to: 1 };
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
          : path.endsWith('/tenant-workspaces')
            ? { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination, selected_workspace: null }
            : path.endsWith('/faq-categories')
              ? { data: [{ id: 1, name: 'Shipping', slug: 'shipping', sort_order: 1 }], pagination }
              : path.endsWith('/faqs')
                ? { data: [{ id: 1, faq_category_id: 1, question: 'How is this shipped?',
                    answer: 'A sample answer.', sort_order: 1, faq_category: { id: 1, name: 'Shipping' } }], pagination }
                : { data: [{ id: 1, name: 'Sample record', status: 1, quantity: 4,
                    created_at: '2026-01-01T00:00:00Z' }], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const checks = [];
      try {
        await page.goto(baseURL + '/inventory');
        await page.getByTestId('adjustment-history').click();
        await page.waitForURL('**/inventory/adjustments');
        checks.push('inventory-history');
        await page.getByTestId('new-adjustment').click();
        await page.waitForURL('**/inventory/adjust');
        checks.push('inventory-create');

        await page.goto(baseURL + '/vendor-staff/invites');
        const invite = page.getByTestId('invite-vendor-staff');
        await invite.click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        checks.push('invites-dialog');
        await page.getByTestId('vendor-staff-invites-back').click();
        await page.waitForURL('**/vendor-staff');
        checks.push('invites-back');

        await page.goto(baseURL + '/faqs');
        const faq = page.getByTestId('faq-1');
        await faq.waitFor({ state: 'visible' });
        await faq.locator('mat-expansion-panel-header').click();
        await faq.getByText('A sample answer.').waitFor({ state: 'visible' });
        checks.push('faq-accordion');
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ width, language, appearance, checks, ...state, errors,
          ok: checks.length === 5 && state.overflow <= 2 && state.lang === language &&
            state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, checks, ok: false, error: String(error), errors });
        console.error(`${width} ${language} ${appearance}: ${String(error)}`);
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync('qa-artifacts/special-lists/results.json', JSON.stringify(results, null, 2));
await browser.close();
