import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/workflow-dialogs', { recursive: true });
const browser = await chromium.launch();
const results = [];
const flows = [
  { route: '/vendor-staff', trigger: '[data-testid="invite-vendor-staff"]', name: 'staff invite' },
  { route: '/commissions', trigger: 'app-commission-list button:has(i.ri-download-2-line)', name: 'commission export' },
  { route: '/settlements', trigger: '[data-testid="settlement-export-open"]', name: 'settlement export' },
];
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
            : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      for (const flow of flows) {
        try {
          await page.goto(baseURL + flow.route);
          const trigger = page.locator(flow.trigger).first();
          await trigger.waitFor({ state: 'visible' });
          await trigger.click();
          const dialog = page.getByRole('dialog');
          await dialog.waitFor({ state: 'visible' });
          await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement), null, { timeout: 3_000 });
          const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
            lang: document.documentElement.lang, dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme') }));
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'hidden' });
          const focusReturned = await trigger.evaluate((element) => element === document.activeElement);
          results.push({ ...flow, width, language, appearance, focusReturned, ...state, errors: [...errors],
            ok: focusReturned && state.overflow <= 2 && state.lang === language &&
              state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
        } catch (error) {
          results.push({ ...flow, width, language, appearance, ok: false, error: String(error), errors: [...errors] });
        }
        errors.length = 0;
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/3`);
    }
  }
}
writeFileSync('qa-artifacts/workflow-dialogs/results.json', JSON.stringify(results, null, 2));
await browser.close();
