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
  await page.goto('/products?search=Previous');
  const views = page.locator('cj-saved-views');
  const search = page.locator('app-filter-bar').getByRole('searchbox');
  await expect(search).toHaveValue('Previous');
  await views.locator('summary').click();
  await views.getByRole('textbox').fill('Catalog shortlist');
  await views.getByRole('button', { name: 'Save current view' }).evaluate((button) => {
    const searchInput = document.querySelector<HTMLInputElement>('.filter-bar__search-input')!;
    // Save before the Products URL can reflect the debounced search.
    searchInput.value = 'Sample';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    (button as HTMLButtonElement).click();
  });
  await page.goto('/products');
  await views.locator('summary').click();
  await views.getByRole('button', { name: 'Catalog shortlist', exact: true }).click();
  await expect(page).toHaveURL(/search=Sample/);
  await expect(search).toHaveValue('Sample');

  await views.locator('summary').click();
  await views.getByRole('button', { name: 'Catalog shortlist', exact: true }).evaluate((button) => {
    const searchInput = document.querySelector<HTMLInputElement>('.filter-bar__search-input')!;
    searchInput.value = 'Unsent draft';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    (button as HTMLButtonElement).click();
  });
  await expect(search).toHaveValue('Sample');
  await expect(page).toHaveURL(/search=Sample/);

  const documentId = await page.evaluate(() => performance.timeOrigin);
  await page.getByTestId('language-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(views).toContainText('طرق العرض المحفوظة');
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentId);

  await page.setViewportSize({ width: 390, height: 844 });
  await views.locator('summary').click();
  await expect.poll(async () => {
    const box = await views.locator('.menu').boundingBox();
    return (
      !!box && box.x >= 0 && box.x + box.width <= 390 && box.y >= 0 && box.y + box.height <= 844
    );
  }).toBe(true);
  await views.getByRole('textbox').fill('عرض الجوال');
  await views.getByRole('button', { name: 'حفظ طريقة العرض الحالية' }).click();
  await expect(views.getByRole('button', { name: 'عرض الجوال', exact: true })).toBeVisible();
});
