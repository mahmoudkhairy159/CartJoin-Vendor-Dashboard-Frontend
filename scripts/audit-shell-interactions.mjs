import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const output = 'qa-artifacts/shell-matrix';
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
const results = [];
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) {
    for (const appearance of ['light', 'dark']) {
      if (process.env.AUDIT_MODE && process.env.AUDIT_MODE !== `${width}-${language}-${appearance}`) continue;
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(({ language, appearance }) => {
        localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 }));
        localStorage.setItem('vendor.auth.workspace.7', '1');
        localStorage.setItem('ui.language', JSON.stringify(language));
        localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
      }, { language, appearance });
      await context.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        const pagination = { total: 2, current_page: 1, per_page: 20, last_page: 1, from: 1, to: 2 };
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
          : path.endsWith('/tenant-workspaces')
            ? { data: [{ tenant: { id: 1, name: 'Audit workspace one' } }, { tenant: { id: 2, name: 'Audit workspace two' } }], pagination, selected_workspace: null }
            : { data: [], pagination: { ...pagination, total: 0, from: null, to: null } };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      try {
        await page.goto(baseURL + '/products');
        const nav = page.locator('#app-sidebar-panel');
        const toggle = page.locator('#header-sidebar-toggle');
        const mobile = width < 1200;
        if (mobile) {
          await toggle.click();
          await nav.waitFor({ state: 'visible' });
        }
        await nav.locator('a.active[aria-current="page"]').first().waitFor();
        const active = await nav.locator('a.active[aria-current="page"]').count();
        const firstLink = nav.locator('a.sidebar-menu-link').first();
        await firstLink.focus();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Shift+Tab');
        const focusVisible = await firstLink.evaluate((element) =>
          document.activeElement === element && getComputedStyle(element).outlineStyle !== 'none');
        if (mobile) {
          await page.locator('.sidebar-scrim').click({ position: { x: language === 'ar' ? 20 : width - 20, y: 100 } });
          await page.locator('.sidebar-scrim').waitFor({ state: 'hidden' });
        }
        const workspaceBefore = await page.getByTestId('header-store-name').innerText();
        await page.getByTestId('header-store-name').click();
        await page.getByTestId('workspace-menu-item-2').click();
        await page.getByTestId('header-store-name').getByText('Audit workspace two').waitFor();
        let collapsed = null;
        if (!mobile) {
          await toggle.click();
          await page.waitForFunction(() => {
            const sidebar = document.querySelector('#app-sidebar-panel');
            return sidebar?.classList.contains('active') && sidebar.getBoundingClientRect().width <= 80;
          });
          collapsed = await nav.evaluate((element) =>
            element.classList.contains('active') && element.getBoundingClientRect().width <= 80);
        }
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth }));
        results.push({ width, language, appearance, active, workspaceBefore, ...state, collapsed,
          focusVisible, ok: active === 1 && workspaceBefore.includes('Audit workspace one') && focusVisible &&
            (mobile || collapsed) && state.overflow <= 2 });
      } catch (error) {
        results.push({ width, language, appearance, ok: false, error: String(error) });
        await page.screenshot({ path: join(output, `${width}-${language}-${appearance}.png`), fullPage: true });
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync(join(output, process.env.AUDIT_MODE ? `results-${process.env.AUDIT_MODE}.json` : 'results.json'), JSON.stringify(results, null, 2));
await browser.close();
if (!results.length || results.some((result) => !result.ok)) process.exitCode = 1;
