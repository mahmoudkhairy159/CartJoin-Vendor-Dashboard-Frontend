import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const browser = await chromium.launch();
const results = [];
const routes = ['/dashboard', '/discovery', '/marketplace-operations', '/settings-overview', '/store-configuration', '/workspace-terms', '/notifications/preferences'];
mkdirSync('qa-artifacts/remaining-static', { recursive: true });
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) for (const appearance of ['light', 'dark']) {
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
        ? { id: 7, tenant_id: 1, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
        : path.endsWith('/tenant-workspaces')
          ? { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { ...pagination, total: 1 }, selected_workspace: null }
          : path.endsWith('/feature-access') ? { actions: [], quotas: {} }
          : path.endsWith('/permissions') ? {}
          : { data: [], pagination };
      await route.fulfill({ json: { success: true, statusCode: 200, data } });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(3000);
    for (const route of routes) {
      const errors = []; const onError = e => errors.push(e.message); page.on('pageerror', onError);
      try {
        await page.goto(baseURL + route);
        await page.locator('main').first().waitFor({ state: 'visible' });
        if (route === '/dashboard') {
          await page.getByTestId('dashboard-period-7d').click();
          await page.getByTestId('dashboard-refresh').click();
        } else if (route === '/discovery') {
          await page.locator('.discovery-heading button').click();
          await page.locator('.discovery-card mat-checkbox').first().click();
          await page.locator('.discovery-card button[type="submit"]').click();
        } else if (route === '/marketplace-operations') {
          await page.locator('button').filter({ hasText: /refresh|تحديث/i }).first().click();
          const tabs = page.locator('.operations-tabs button');
          for (let i = 0; i < await tabs.count(); i++) await tabs.nth(i).click();
        } else if (route === '/settings-overview') {
          if (await page.locator('mat-card a').count() === 0) throw new Error('No settings links');
        } else if (route === '/store-configuration') {
          const tabs = page.getByTestId('core-config-tabs').locator('[role="tab"]');
          for (let i = 0; i < await tabs.count(); i++) await tabs.nth(i).click();
        }
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, lang: document.documentElement.lang, dir: document.documentElement.dir, dark: document.body.classList.contains('dark-theme') }));
        results.push({ route, width, language, appearance, ...state, errors, ok: state.overflow <= 2 && state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (e) { results.push({ route, width, language, appearance, ok: false, error: String(e), errors }); }
      page.off('pageerror', onError);
    }
    await context.close();
    console.log(`${width} ${language} ${appearance}: ${results.filter(r => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/${routes.length}`);
  }
}
writeFileSync('qa-artifacts/remaining-static/results.json', JSON.stringify(results, null, 2));
await browser.close();
