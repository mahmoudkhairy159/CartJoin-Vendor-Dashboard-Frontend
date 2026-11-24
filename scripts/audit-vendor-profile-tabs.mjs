import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/vendor-profile-matrix', { recursive: true });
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
            : path.endsWith('/vendors/me')
              ? { id: 1, name: 'Audit vendor store', slug: 'audit-vendor', email: 'audit@example.test',
                  phone: null, logo_url: null, website: null, is_active: true, description: null,
                  translations: [{ locale: 'en', name: 'Audit vendor store', description: null }, { locale: 'ar', name: 'متجر تجريبي', description: null }],
                  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }
              : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const checks = [];
      try {
        await page.goto(baseURL + '/vendor-profile');
        const tabs = page.getByTestId('vendor-profile-tabs').getByRole('tab');
        await tabs.first().waitFor({ state: 'visible' });
        const name = page.locator('[data-form-group="en"] [data-form-control="name"]');
        const originalName = await name.inputValue();
        await name.fill('');
        await page.getByTestId('save-vendor-profile').click();
        await page.getByTestId('vendor-profile-form__summary').waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.activeElement?.closest('[data-form-control="name"]') !== null);
        const invalidFocused = await name.evaluate((element) => element === document.activeElement);
        await name.fill(originalName);
        checks.push({ tab: 'profile', invalidFocused, ok: invalidFocused });
        for (const [index, id, testId] of [[1, 'addresses', 'create-vendor-address'], [2, 'documents', 'upload-vendor-document'], [3, 'payout-accounts', 'create-vendor-payout-account']]) {
          await tabs.nth(index).click();
          await page.waitForURL((url) => url.searchParams.get('tab') === id);
          const trigger = page.getByTestId(testId);
          await trigger.waitFor({ state: 'visible' });
          await trigger.click();
          const dialog = page.getByRole('dialog');
          await dialog.waitFor({ state: 'visible' });
          await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement), null, { timeout: 3_000 });
          const focusInside = await dialog.evaluate((element) => element.contains(document.activeElement));
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'hidden' });
          const focusReturned = await trigger.evaluate((element) => element === document.activeElement);
          checks.push({ tab: id, focusInside, focusReturned, ok: focusInside && focusReturned });
        }
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ width, language, appearance, checks, ...state, errors,
          ok: checks.every((check) => check.ok) && state.overflow <= 2 && state.lang === language &&
            state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, checks, ok: false, error: String(error), errors });
        console.error(String(error));
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync(`qa-artifacts/vendor-profile-matrix/${process.env.AUDIT_MODE ? `results-${process.env.AUDIT_MODE}` : 'results'}.json`, JSON.stringify(results, null, 2));
await browser.close();
