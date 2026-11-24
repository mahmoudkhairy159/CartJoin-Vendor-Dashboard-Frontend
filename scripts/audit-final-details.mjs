import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const browser = await chromium.launch(); const results = [];
mkdirSync('qa-artifacts/final-details', { recursive: true });
const stamp = '2026-11-24T00:00:00Z';
const packing = { order_id: 1, tenant_id: 1, vendor_id: 1, order_number: 'ORD-1', items: [{ id: 11, vendor_id: 1, sku: 'SKU-1', product_name: 'Sample product', quantity: 1, refunded_quantity: 0, required_quantity: 1 }], parcels: [], allocations: [], status: 1, revision: 1, sealed_revision: null, sealed_at: null, content_fingerprint: 'fixture', readiness_errors: [], complete: false, order_ready: false, order_blocked_reason: null, can_save: true, can_seal: false, can_reopen: false, can_void: false, can_create_parcel: true, events: [], history_before_id: null };
const returned = { id: 1, tenant_id: 1, order_id: 1, order: { id: 1, order_number: 'ORD-1' }, return_number: 'RET-1', status: 1, status_label: 'Requested', approved_at: null, received_at: null, items: [{ id: 12, order_item_id: 11, product_id: 22, product_name: 'Sample product', variant_name: 'Size M', sku: 'SKU-1', variant_id: 33, quantity_requested: 1, quantity_received: null, condition: null, condition_label: null, restock: null, vendor_recommendation: null, vendor_recommendation_label: null, inspection_notes: null, inspected_at: null, restocked_at: null }], created_at: stamp, updated_at: stamp };
const shipment = { id: 1, order_id: 1, status: 1, status_label: 'Pending', carrier: null, tracking_number: null, tracking_url: null, shipping_method_id: null, shipped_at: null, delivered_at: null, manual_status_options: [2], order: { id: 1, order_number: 'ORD-1' }, events: [], created_at: stamp, updated_at: stamp };
const review = { id: 1, product_id: 22, product: { id: 22, name: 'Sample product', sku: 'SKU-1', slug: 'sample-product' }, has_vendor_response: false, rating: 4, title: 'Good item', body: 'Works well', status: 1, status_label: 'Published', is_verified_purchase: true, helpful_count: 2, images: [], responses: [], created_at: stamp, updated_at: stamp };
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) for (const appearance of ['light', 'dark']) {
    if (process.env.AUDIT_MODE && process.env.AUDIT_MODE !== `${width}-${language}-${appearance}`) continue;
    const context = await browser.newContext({ viewport: { width, height } });
    await context.addInitScript(({ language, appearance }) => {
      localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 }));
      localStorage.setItem('ui.language', JSON.stringify(language));
      localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
    }, { language, appearance });
    await context.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      const pagination = { total: 0, current_page: 1, per_page: 15, last_page: 1, from: null, to: null };
      let data = { data: [], pagination };
      if (path.endsWith('/auth/get-info')) data = { id: 7, tenant_id: 1, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } };
      else if (path.endsWith('/tenant-workspaces')) data = { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { ...pagination, total: 1 }, selected_workspace: null };
      else if (path.endsWith('/feature-access')) data = { actions: [], quotas: {} };
      else if (path.endsWith('/permissions')) data = {};
      else if (path.endsWith('/shipping/orders/1/packing')) data = packing;
      else if (path.endsWith('/returns/1')) data = returned;
      else if (path.endsWith('/shipments/1')) data = shipment;
      else if (path.endsWith('/reviews/1')) data = review;
      else if (path.endsWith('/shipping/orders/1/packing/history')) data = { items: [], next_before_id: null };
      await route.fulfill({ json: { success: true, statusCode: 200, data } });
    });
    const page = await context.newPage(); page.setDefaultTimeout(5000);
    for (const path of ['/fulfillment/orders/1', '/returns/1', '/shipping/1', '/reviews/1']) {
      const errors = []; const onError = e => errors.push(e.message); page.on('pageerror', onError);
      try {
        await page.goto(baseURL + path);
        if (path.startsWith('/fulfillment')) {
          await page.getByText('ORD-1').and(page.locator(':visible')).first().waitFor();
          await page.locator('button').filter({ hasText: /refresh|تحديث/i }).first().click();
        } else if (path.startsWith('/returns')) {
          await page.getByText('RET-1').and(page.locator(':visible')).first().waitFor();
          await page.getByTestId('return-item-12').first().waitFor();
          await page.getByTestId('return-inspect-submit').click();
          await page.getByTestId('return-inspect-form__summary').waitFor();
          await page.getByTestId('return-item-12-notes').fill('Inspected locally');
          await page.getByTestId('return-inspect-submit').click();
          await page.getByRole('dialog').waitFor();
          await page.keyboard.press('Escape');
        } else if (path.startsWith('/shipping')) {
          await page.getByText('ORD-1').and(page.locator(':visible')).first().waitFor();
          await page.getByTestId('shipment-events-empty').waitFor();
          await page.locator('#tracking-url').fill('invalid-url');
          await page.getByTestId('tracking-submit').click();
          await page.locator('#tracking-url[aria-invalid="true"]').waitFor();
          await page.getByTestId('event-submit').click();
        } else {
          await page.getByText('Good item').and(page.locator(':visible')).first().waitFor();
          await page.getByTestId('review-reply-access').waitFor();
          if (await page.getByTestId('review-reply-refresh-access').isVisible()) await page.getByTestId('review-reply-refresh-access').click();
        }
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, lang: document.documentElement.lang, dir: document.documentElement.dir, dark: document.body.classList.contains('dark-theme') }));
        results.push({ path, width, language, appearance, ...state, errors, ok: state.overflow <= 2 && state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (e) { results.push({ path, width, language, appearance, ok: false, error: String(e), errors }); }
      page.off('pageerror', onError);
    }
    await context.close(); console.log(`${width} ${language} ${appearance}: ${results.filter(r => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/4`);
  }
}
writeFileSync('qa-artifacts/final-details/results.json', JSON.stringify(results, null, 2));
await browser.close();
