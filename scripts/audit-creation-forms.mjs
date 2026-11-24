import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const forms = [
  { route: '/vendor-roles/new', submit: 'save-vendor-role', summary: 'vendor-role-form__summary',
    focused: '[data-form-group="en"] [data-form-control="name"]', cancel: 'cancel-vendor-role', back: '/vendor-roles' },
  { route: '/vendor-roles/1/edit', submit: 'save-vendor-role', summary: 'vendor-role-form__summary',
    focused: '[data-form-group="en"] [data-form-control="name"]', cancel: 'cancel-vendor-role', back: '/vendor-roles', clear: true },
  { route: '/vendor-staff/new', submit: 'save-vendor-staff', summary: 'vendor-admin-form__summary',
    focused: '#staff-name', cancel: 'cancel-vendor-staff', back: '/vendor-staff' },
  { route: '/vendor-staff/1/edit', submit: 'save-vendor-staff', summary: 'vendor-admin-form__summary',
    focused: '#staff-name', cancel: 'cancel-vendor-staff', back: '/vendor-staff', clear: true },
  { route: '/inventory/adjust', submit: 'save-adjustment', summary: 'inventory-adjustment-form__summary',
    focused: '#adjustment-reason', cancel: 'cancel-adjustment', back: '/inventory/adjustments' },
];
mkdirSync('qa-artifacts/creation-forms', { recursive: true });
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
            : path.endsWith('/permissions') ? {}
              : path.endsWith('/vendor-roles/1')
                ? { id: 1, vendor_id: 1, name: 'Sample role', description: null, permission_type: 1,
                    permissions: [], admins_count: 1, translations: { en: { name: 'Sample role' }, ar: { name: 'دور تجريبي' } } }
                : path.endsWith('/vendor-staff/1')
                  ? { id: 1, vendor_id: 1, role_id: 1, name: 'Sample colleague', email: 'colleague@example.test',
                      phone: '+201012345678', is_active: true, is_owner: false, image_url: null, profile: null,
                      address: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }
              : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      for (const form of forms) {
        try {
          await page.goto(baseURL + form.route);
          const submit = page.getByTestId(form.submit);
          await submit.waitFor({ state: 'visible' });
          if (form.clear) await page.locator(form.focused).fill('');
          await submit.click();
          await page.getByTestId(form.summary).waitFor({ state: 'visible' });
          const focus = await page.locator(form.focused).evaluate((element) => element === document.activeElement);
          const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
            lang: document.documentElement.lang, dir: document.documentElement.dir,
            dark: document.body.classList.contains('dark-theme') }));
          const cancel = page.getByTestId(form.cancel);
          await cancel.click();
          if (form.clear) {
            const dialog = page.getByRole('dialog');
            await dialog.waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            await cancel.click();
            await dialog.waitFor({ state: 'visible' });
            await dialog.locator('mat-dialog-actions button').last().click();
          }
          await page.waitForURL(`**${form.back}`);
          results.push({ route: form.route, width, language, appearance, focus, ...state, errors: [...errors],
            ok: focus && state.overflow <= 2 && state.lang === language &&
              state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
        } catch (error) {
          results.push({ route: form.route, width, language, appearance, ok: false, error: String(error), errors: [...errors] });
        }
        errors.length = 0;
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.filter((r) => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/${forms.length}`);
    }
  }
}
writeFileSync('qa-artifacts/creation-forms/results.json', JSON.stringify(results, null, 2));
await browser.close();
