import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/login-workspace', { recursive: true });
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
      await context.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
          : path.endsWith('/tenant-workspaces')
            ? { data: [{ tenant: { id: 1, name: 'Audit workspace 1' } }, { tenant: { id: 2, name: 'Audit workspace 2' } }], pagination: { total: 2, current_page: 1, per_page: 20, last_page: 1 }, selected_workspace: null }
            : null;
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(baseURL + '/auth/login');
        const submit = page.locator('app-auth-submit-button button');
        await submit.click();
        await page.locator('#login-identity[aria-invalid="true"]').waitFor({ state: 'visible' });
        await page.waitForTimeout(50);
        const focusedId = await page.evaluate(() => document.activeElement?.id ?? null);
        const focusedTag = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 160) ?? null);
        const invalidFocused = await page.evaluate(() => document.activeElement?.id === 'login-identity');
        await page.getByRole('link', { name: /forgot|نسيت/i }).click();
        await page.waitForTimeout(100);
        const forgotPath = new URL(page.url()).pathname;
        const forgotNavigation = forgotPath === '/auth/forgot-password';
        await page.evaluate(() => localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 })));
        await page.goto(baseURL + '/auth/select-workspace');
        const choose = page.getByRole('button', { name: /Audit workspace 2/i });
        await choose.waitFor({ state: 'visible' });
        await choose.click();
        await page.waitForURL('**/dashboard');
        const selected = await page.evaluate(() => localStorage.getItem('vendor.auth.workspace.7') === '2');
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ width, language, appearance, focusedId, focusedTag, invalidFocused, forgotPath, forgotNavigation, selected, ...state, errors,
          ok: invalidFocused && forgotNavigation && selected && state.overflow <= 2 && state.lang === language &&
            state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, ok: false, error: String(error), errors });
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync('qa-artifacts/login-workspace/results.json', JSON.stringify(results, null, 2));
await browser.close();
