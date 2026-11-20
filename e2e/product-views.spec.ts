import { expect, test } from '@playwright/test';

test('a product view restores its filters after navigation and a language switch', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem(
    'vendor.auth.credential', JSON.stringify({ token: 'demo', expiresAt: Date.now() + 900_000 }),
  ));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path.endsWith('/auth/get-info')) {
      data = { id: 7, tenant_id: 1, vendor_id: 1, name: 'Demo', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } };
    } else if (path.endsWith('/tenant-workspaces')) {
      data = {
        data: [{ tenant: { id: 1, name: 'Demo store' } }],
        pagination: { total: 1, current_page: 1, per_page: 20, last_page: 1, from: 1, to: 1 },
        selected_workspace: null,
      };
    } else if (path.endsWith('/product/products')) {
      data = { data: [{ id: 1, name: 'Sample', sku: 'SKU-1', type: 1, status: 1, status_label: 'Draft' }],
        pagination: { total: 1, current_page: 1, per_page: 15, last_page: 1, from: 1, to: 1 } };
    }
    await route.fulfill({ json: { success: true, statusCode: 200, data } });
  });
  await page.goto('/products?search=Sample');
  const views = page.locator('cj-saved-views');
  await views.locator('summary').click();
  await views.getByRole('textbox').fill('Catalog shortlist');
  await views.getByRole('button', { name: 'Save current view' }).click();
  await page.goto('/products');
  await views.locator('summary').click();
  await views.getByRole('button', { name: 'Catalog shortlist', exact: true }).click();
  await expect(page).toHaveURL(/search=Sample/);
  const documentId = await page.evaluate(() => performance.timeOrigin);
  await page.getByTestId('language-trigger').click();
  await page.locator('bdi[lang="ar"]').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(views).toContainText('طرق العرض المحفوظة');
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentId);
});
