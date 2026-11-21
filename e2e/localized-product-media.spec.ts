import { expect, test, type Locator, type Page } from '@playwright/test';

const english = 'Canvas tote';
const arabic = 'حقيبة قماشية';
const imageUrl = '/localized-product-preview.svg';
const unavailableVariant = '/unavailable-preview-variant.svg';

async function mockCatalog(page: Page): Promise<void> {
  await page.addInitScript((guard) => {
    localStorage.setItem(
      `${guard}.auth.credential`,
      JSON.stringify({ token: 'demo', expiresAt: Date.now() + 900_000 }),
    );
  }, 'vendor');
  await page.route('**' + imageUrl, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#a57948"/></svg>',
    }),
  );
  await page.route('**' + unavailableVariant, (route) => route.fulfill({ status: 404 }));

  const pagination = { total: 1, current_page: 1, per_page: 15, last_page: 1, from: 1, to: 1 };
  const actor = { id: 7, tenant_id: 1, vendor_id: 1, name: 'Demo', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } };
  await page.route('**/api/**', async (route) => {
    const { pathname: path } = new URL(route.request().url());
    const requestedLanguage = route.request().headers()['accept-language'];
    const product = {
      id: 1,
      sku: 'SKU-1',
      name: requestedLanguage === 'ar' ? arabic : english,
      type: 1,
      status: 1,
      image_url: imageUrl,
      image_variants: [{ width: 320, url: unavailableVariant }],
      description: requestedLanguage === 'ar' ? 'وصف من الخادم' : 'Description from the server',
      images: [{ id: 11, url: imageUrl, alt_text: null, is_primary: true, sort_order: 0 }],
      variants: [],
      translations: {},
    };
    let data: unknown = { data: [], pagination: { ...pagination, total: 0, from: null, to: null } };
    if (path.endsWith('/auth/get-info')) {
      data = actor;
    } else if (path.endsWith('/tenant-workspaces')) {
      data = { data: [{ tenant: { id: 1, name: 'Demo store' } }], pagination, selected_workspace: null };
    } else if (path.endsWith('/feature-access')) {
      data = { actions: [], quotas: {} };
    } else if (path.endsWith('/product/products/1')) {
      data = product;
    } else if (path.endsWith('/product/products')) {
      data = { data: [product], pagination };
    } else if (path.endsWith('/brands') || path.endsWith('/category/categories')) {
      data = {
        data: [{
          id: 1,
          name: 'Canvas مصر',
          slug: 'canvas',
          image_url: imageUrl,
          icon_url: null,
          parent_id: null,
          website_url: null,
          sort_order: 0,
        }],
        pagination,
      };
    }
    await route.fulfill({ json: { success: true, statusCode: 200, data } });
  });
}

async function switchLanguage(page: Page, language: 'en' | 'ar'): Promise<void> {
  const toggle = page.getByTestId('language-toggle');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('lang', language);
  await expect(toggle).not.toHaveAttribute('aria-busy', 'true');
}

async function expectImageColumn(button: Locator, direction: 'ltr' | 'rtl'): Promise<void> {
  await expect(button).toBeVisible();
  const alignment = await button.evaluate((thumbnail, expectedDirection) => {
    const cell = thumbnail.closest('td.mat-column-image');
    if (cell) {
      const previous = cell.previousElementSibling;
      const next = cell.nextElementSibling;
      if (!previous?.classList.contains('mat-column-id') ||
        !next?.classList.contains('mat-column-name')) return false;
      const image = cell.getBoundingClientRect();
      const name = next.getBoundingClientRect();
      return expectedDirection === 'rtl' ? image.left >= name.right : image.right <= name.left;
    }

    const field = thumbnail.closest('.tagus-table-card-value')?.parentElement;
    const label = field?.querySelector('.tagus-table-card-label');
    return !!field && getComputedStyle(field).direction === expectedDirection &&
      field.parentElement?.children[1] === field &&
      label?.textContent?.trim() === (expectedDirection === 'rtl' ? 'الصورة' : 'Image');
  }, direction);
  expect(alignment).toBe(true);
}

test('updates localized product data in place and opens image previews separately from navigation', async ({ page }) => {
  await mockCatalog(page);
  await page.goto('/products?search=Canvas');
  const englishPreview = page.getByRole('button', { name: `Preview image of ${english}` });
  await expectImageColumn(englishPreview, 'ltr');
  await englishPreview.hover();
  const hover = page.locator('.preview-hover');
  await expect(hover).toBeVisible();
  await expect.poll(() => hover.locator('img').evaluate((element: HTMLImageElement) =>
    element.naturalWidth > 0 ? new URL(element.currentSrc).pathname : '',
  )).toBe(imageUrl);
  expect((await hover.boundingBox())?.width).toBeGreaterThan(200);
  await hover.hover();
  await expect(hover).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(hover).toHaveCount(0);

  await englishPreview.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible();
  await expect(dialog.getByRole('img', { name: english })).toHaveAttribute('src', imageUrl);
  await expect.poll(() => dialog.getByRole('img', { name: english }).evaluate(
    (element) => (element as HTMLImageElement).naturalWidth,
  )).toBe(640);
  await expect(page).toHaveURL(/\/products\?search=Canvas$/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(englishPreview).toBeFocused();

  const initialDocument = await page.evaluate(() => performance.timeOrigin);
  await switchLanguage(page, 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expectImageColumn(page.locator('button.app-image-preview:visible'), 'rtl');
  const productLink = page.getByRole('link', { name: arabic, exact: true });
  await expect(productLink).toBeVisible();
  await expect(page).toHaveURL(/\/products\?search=Canvas$/);
  await productLink.click();
  const title = page.locator('app-detail-header').getByRole('heading', { name: arabic });
  await expect(title).toBeVisible();

  const overviewPreview = page.locator('.entity-detail__media button.app-image-preview').first();
  await overviewPreview.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('img', { name: arabic })).toHaveAttribute('src', imageUrl);
  await dialog.getByRole('button', { name: 'إغلاق', exact: true }).click();

  await switchLanguage(page, 'en');
  await expect(page.locator('app-detail-header').getByRole('heading', { name: english })).toBeVisible();
  await expect(page).toHaveURL(/\/products\/1(?:\?.*)?$/);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(initialDocument);
});

test.describe('touch list previews', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('keeps images first in Arabic and opens a viewport-sized preview from the card', async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/products');
    await switchLanguage(page, 'ar');

    for (const path of ['/products', '/brands', '/categories']) {
      await page.goto(path);
      const thumbnail = page.locator('.tagus-table-card button.app-image-preview:visible');
      await expectImageColumn(thumbnail, 'rtl');
      const hitArea = await thumbnail.boundingBox();
      expect(hitArea?.width).toBeGreaterThanOrEqual(44);
      expect(hitArea?.height).toBeGreaterThanOrEqual(44);
      await thumbnail.tap();
      await expect(page.locator('.preview-hover')).toHaveCount(0);
      const dialog = page.getByRole('dialog');
      const image = dialog.getByRole('img');
      await expect(image).toBeVisible();
      const imageBox = await image.boundingBox();
      expect(imageBox?.width).toBeGreaterThan(250);
      expect(imageBox!.x + imageBox!.width).toBeLessThan(390);
      expect(imageBox!.y + imageBox!.height).toBeLessThan(844);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await dialog.getByRole('button', { name: 'إغلاق', exact: true }).tap();
      await expect(dialog).toHaveCount(0);
    }
  });
});
