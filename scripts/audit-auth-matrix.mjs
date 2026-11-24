import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const output = 'qa-artifacts/auth-matrix';
mkdirSync(output, { recursive: true });
const browser = await chromium.launch();
const results = [];

for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) {
    for (const appearance of ['light', 'dark']) {
      for (const workspaceCount of [null, 0, 2]) {
        const context = await browser.newContext({ viewport: { width, height } });
        await context.addInitScript(({ language, appearance, authenticated }) => {
          localStorage.setItem('ui.language', JSON.stringify(language));
          localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
          if (authenticated) localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 }));
        }, { language, appearance, authenticated: workspaceCount !== null });
        await context.route('**/api/**', async (route) => {
          const path = new URL(route.request().url()).pathname;
          const actor = { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1,
            role: { id: 1, permission_type: 1, permissions: null } };
          const pagination = { total: workspaceCount ?? 0, current_page: 1, per_page: 20, last_page: 1, from: workspaceCount ? 1 : null, to: workspaceCount || null };
          const spaces = Array.from({ length: workspaceCount ?? 0 }, (_, index) => ({ tenant: { id: index + 1, name: `Audit workspace ${index + 1}` } }));
          const data = path.endsWith('/auth/get-info') ? actor : path.endsWith('/tenant-workspaces')
            ? { data: spaces, pagination, selected_workspace: null } : null;
          await route.fulfill({ json: { success: true, statusCode: 200, data } });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        const paths = workspaceCount === null
          ? ['/auth/login', '/auth/forgot-password', '/auth/accept-invite']
          : workspaceCount === 0 ? ['/auth/no-workspace'] : ['/auth/select-workspace'];
        for (const path of paths) {
          errors.length = 0;
          await page.goto(baseURL + path, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(250);
          const state = await page.evaluate(() => ({ lang: document.documentElement.lang,
            dir: document.documentElement.dir, dark: document.body.classList.contains('dark-theme'),
            overflow: document.documentElement.scrollWidth - innerWidth, bodyText: document.body.innerText.trim().length }));
          const actual = new URL(page.url()).pathname;
          const result = { path, actual, width, language, appearance, workspaceCount, ...state, errors: [...errors],
            ok: actual === path && state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') &&
              state.dark === (appearance === 'dark') && state.overflow <= 2 && state.bodyText > 30 && errors.length === 0 };
          results.push(result);
          if (!result.ok) await page.screenshot({ path: join(output, `${width}-${language}-${appearance}-${path.slice(1).replaceAll('/', '_')}.png`), fullPage: true });
        }
        await context.close();
      }
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/5`);
    }
  }
}
writeFileSync(join(output, 'results.json'), JSON.stringify(results, null, 2));
await browser.close();
