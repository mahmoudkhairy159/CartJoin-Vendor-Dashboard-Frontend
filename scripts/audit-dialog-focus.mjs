import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/dialog-matrix', { recursive: true });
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
            : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(baseURL + '/dev/style-guide');
        const trigger = page.getByRole('button', { name: 'Open confirm dialog' });
        await trigger.click();
        const dialog = page.locator('mat-dialog-container');
        await dialog.waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.querySelector('mat-dialog-container')?.contains(document.activeElement), null, { timeout: 3_000 });
        const role = await dialog.getAttribute('role');
        const accessibleDialog = await page.getByRole('dialog').count();
        const dialogDebug = await dialog.evaluate((element) => ({
          outer: element.outerHTML.slice(0, 400),
          active: document.activeElement?.outerHTML.slice(0, 300),
        }));
        const focusInside = await dialog.evaluate((element) => element.contains(document.activeElement));
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        const focusReturned = await trigger.evaluate((element) => element === document.activeElement);
        results.push({ width, language, appearance, role, accessibleDialog, dialogDebug, focusInside, focusReturned, ...state, errors,
          ok: accessibleDialog === 1 && focusInside && focusReturned && state.overflow <= 2 && state.lang === language &&
            state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, ok: false, error: String(error), errors });
        console.error(String(error));
        console.error(await page.evaluate(() => ({
          active: document.activeElement?.outerHTML.slice(0, 220),
          dialog: document.querySelector('mat-dialog-container')?.outerHTML.slice(0, 700),
          roles: [...document.querySelectorAll('.cdk-overlay-container [role]')].map((element) => element.getAttribute('role')),
        })));
        await page.screenshot({ path: `qa-artifacts/dialog-matrix/${width}-${language}-${appearance}.png`, fullPage: true });
        console.error(errors);
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync(`qa-artifacts/dialog-matrix/${process.env.AUDIT_MODE ? `results-${process.env.AUDIT_MODE}` : 'results'}.json`, JSON.stringify(results, null, 2));
await browser.close();
