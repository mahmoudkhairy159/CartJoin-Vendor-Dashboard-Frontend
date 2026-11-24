import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/account-workflows', { recursive: true });
const browser = await chromium.launch();
const results = [];
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) {
    for (const appearance of ['light', 'dark']) {
      if (process.env.AUDIT_MODE && process.env.AUDIT_MODE !== `${width}-${language}-${appearance}`) continue;
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(({ language, appearance }) => {
        localStorage.setItem('ui.language', JSON.stringify(language));
        localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
      }, { language, appearance });
      let workspaceCount = 0;
      await context.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        const pagination = { total: workspaceCount, current_page: 1, per_page: 20, last_page: 1,
          from: workspaceCount ? 1 : null, to: workspaceCount || null };
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Audit vendor', email: 'audit@example.test', phone: null, is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
          : path.endsWith('/tenant-workspaces')
            ? { data: workspaceCount ? [{ tenant: { id: 1, name: 'Audit workspace' } }] : [], pagination, selected_workspace: null }
            : null;
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(baseURL + '/auth/accept-invite?token=audit-token');
        await page.locator('form button[type="submit"]').click();
        await page.locator('#accept-invite-name[aria-invalid="true"]').waitFor({ state: 'visible' });
        const inviteFocus = await page.evaluate(() => document.activeElement?.id === 'accept-invite-name');
        await page.locator('#accept-invite-name').fill('Audit colleague');
        const passwords = page.locator('app-password-field input');
        await passwords.nth(0).fill('StrongPass1!');
        await passwords.nth(1).fill('StrongPass1!');
        await page.locator('form button[type="submit"]').click();
        await page.waitForURL('**/auth/login');

        await page.evaluate(() => localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 })));
        await page.goto(baseURL + '/auth/no-workspace');
        const checkAgain = page.locator('app-empty-state button');
        await checkAgain.waitFor({ state: 'visible' });
        await checkAgain.click();
        await checkAgain.waitFor({ state: 'visible' });
        await page.getByTestId('no-workspace-sign-out').click();
        await page.waitForURL('**/auth/login');

        workspaceCount = 1;
        await page.evaluate(() => localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 })));
        await page.goto(baseURL + '/profile');
        const submit = page.locator('mat-card form button[type="submit"]');
        await submit.waitFor({ state: 'visible' });
        await submit.click();
        await page.getByTestId('account-settings-summary').waitFor({ state: 'visible' });
        const profileFocus = await page.evaluate(() => document.activeElement?.closest('app-password-field')?.getAttribute('formcontrolname') === 'old_password');
        const deleteAccount = page.getByTestId('delete-account');
        await deleteAccount.click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        const focusReturned = await deleteAccount.evaluate((element) => element === document.activeElement);
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ width, language, appearance, inviteFocus, profileFocus, focusReturned, ...state, errors,
          ok: inviteFocus && profileFocus && focusReturned && state.overflow <= 2 && state.lang === language &&
            state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, ok: false, error: String(error), errors });
        console.error(`${width} ${language} ${appearance}: ${String(error)}`);
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync('qa-artifacts/account-workflows/results.json', JSON.stringify(results, null, 2));
await browser.close();
