import { chromium, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
mkdirSync('qa-artifacts/team-details', { recursive: true });
const role = { id: 4, vendor_id: 1, name: 'Fulfilment', description: 'Operations team',
  permission_type: 2, permissions: ['products.index'], admins_count: 2,
  translations: { en: { name: 'Fulfilment', description: 'Operations team' }, ar: { name: 'فريق التنفيذ', description: 'العمليات' } } };
const staff = { id: 1, vendor_id: 1, role_id: 4, name: 'Sample colleague', email: 'colleague@example.test',
  phone: null, is_active: true, is_owner: false, image_url: null, role,
  profile: null, address: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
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
        const pagination = { total: 0, current_page: 1, per_page: 15, last_page: 1, from: null, to: null };
        const data = path.endsWith('/auth/get-info')
          ? { id: 7, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } }
          : path.endsWith('/tenant-workspaces')
            ? { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { ...pagination, total: 1 }, selected_workspace: null }
            : path.endsWith('/permissions') ? {}
              : path.endsWith('/vendor-roles/4') ? role
                : path.endsWith('/vendor-staff/1') ? staff : { data: [], pagination };
        await route.fulfill({ json: { success: true, statusCode: 200, data } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(baseURL + '/vendor-roles/4');
        const roleTabs = page.getByTestId('vendor-role-detail-tabs').getByRole('tab');
        await roleTabs.first().waitFor({ state: 'visible' });
        const roleTabCount = await roleTabs.count();
        for (let index = 0; index < roleTabCount; index++) {
          await roleTabs.nth(index).click();
          await expect(roleTabs.nth(index)).toHaveAttribute('aria-selected', 'true');
        }
        const roleDelete = page.getByTestId('vendor-role-delete-4');
        await roleDelete.click();
        await page.getByRole('dialog').waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
        const roleFocusReturned = await roleDelete.evaluate((element) => element === document.activeElement);
        await page.getByTestId('vendor-role-edit-4').click();
        await page.waitForURL('**/vendor-roles/4/edit');
        await page.getByTestId('save-vendor-role').waitFor({ state: 'visible' });
        await page.goto(baseURL + '/vendor-staff/1');
        const staffTabs = page.getByTestId('vendor-staff-detail-tabs').getByRole('tab');
        await staffTabs.first().waitFor({ state: 'visible' });
        const staffTabCount = await staffTabs.count();
        for (let index = 0; index < staffTabCount; index++) {
          await staffTabs.nth(index).click();
          await expect(staffTabs.nth(index)).toHaveAttribute('aria-selected', 'true');
        }
        let focusReturned = true;
        for (const testId of ['vendor-staff-toggle-1', 'vendor-staff-delete-1', 'vendor-staff-transfer-1']) {
          const trigger = page.getByTestId(testId);
          if (!(await trigger.isVisible())) continue;
          await trigger.click();
          const dialog = page.getByRole('dialog');
          await dialog.waitFor({ state: 'visible' });
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'hidden' });
          focusReturned &&= await trigger.evaluate((element) => element === document.activeElement);
        }
        await page.getByTestId('vendor-staff-edit-1').click();
        await page.waitForURL('**/vendor-staff/1/edit');
        await page.getByTestId('staff-name').waitFor({ state: 'visible' });
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          dark: document.body.classList.contains('dark-theme') }));
        results.push({ width, language, appearance, roleTabCount, staffTabCount, roleFocusReturned, focusReturned, ...state, errors,
          ok: roleTabCount >= 2 && staffTabCount >= 1 && roleFocusReturned && focusReturned && state.overflow <= 2 &&
            state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') &&
            state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, ok: false, error: String(error), errors });
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync('qa-artifacts/team-details/results.json', JSON.stringify(results, null, 2));
await browser.close();
