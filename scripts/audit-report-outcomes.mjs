import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const browser = await chromium.launch();
const results = []; const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const jobId = '11111111-1111-4111-8111-111111111111';
mkdirSync('qa-artifacts/report-outcomes', { recursive: true });
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) for (const appearance of ['light', 'dark']) {
    if (process.env.AUDIT_MODE && process.env.AUDIT_MODE !== `${width}-${language}-${appearance}`) continue;
    const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
    await context.addInitScript(({ language, appearance }) => {
      localStorage.setItem('vendor.auth.credential', JSON.stringify({ token: 'audit', expiresAt: Date.now() + 900_000 }));
      localStorage.setItem('ui.language', JSON.stringify(language));
      localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
    }, { language, appearance });
    let outcome = 'ready';
    await context.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      const pagination = { total: 0, current_page: 1, per_page: 15, last_page: 1, from: null, to: null };
      let data = { data: [], pagination };
      if (path.endsWith('/auth/get-info')) data = { id: 7, tenant_id: 1, vendor_id: 1, name: 'Audit vendor', is_owner: 1, role: { id: 1, permission_type: 1, permissions: null } };
      else if (path.endsWith('/tenant-workspaces')) data = { data: [{ tenant: { id: 1, name: 'Audit workspace' } }], pagination: { ...pagination, total: 1 }, selected_workspace: null };
      else if (path.endsWith('/feature-access')) data = { actions: [], quotas: {} };
      else if (path.endsWith('/permissions')) data = {};
      else if (path.endsWith('/reports/revenue') && route.request().method() === 'GET') data = { report_type: 'revenue', available: true, generated_at: '2026-11-24T00:00:00Z', period_start: '2026-11-24', period_end: '2026-11-24', data: { total: '123.45', orders: [{ id: 'ORD-1', amount: '123.45' }], notes: { source: 'fixture' } } };
      else if (path.endsWith('/reports/revenue/export')) data = { job_id: jobId };
      else if (path.endsWith(`/reports/exports/${jobId}`)) data = { status: outcome, reason: outcome === 'failed' ? 'definition_changed' : null, expires_at: outcome === 'ready' ? '2026-11-25T00:00:00Z' : null };
      else if (path.endsWith(`/reports/exports/${jobId}/download`)) { await route.fulfill({ body: '{}', contentType: 'application/json' }); return; }
      await route.fulfill({ json: { success: true, statusCode: 200, data } });
    });
    const page = await context.newPage(); page.setDefaultTimeout(5000);
    for (const expected of ['ready', 'failed']) {
      outcome = expected;
      const errors = []; const onError = e => errors.push(e.message); page.on('pageerror', onError);
      try {
        await page.goto(baseURL + '/reports/revenue');
        await page.getByText('ORD-1').and(page.locator(':visible')).first().waitFor();
        await page.getByTestId('export-report').click();
        await page.getByTestId('report-export-status').waitFor();
        if (expected === 'failed') await page.getByTestId('report-export-status').locator('.app-alert--danger').waitFor({ timeout: 7000 });
        else await page.getByTestId('report-export-download').waitFor({ timeout: 7000 });
        if (expected === 'ready') await page.getByTestId('report-export-download').click();
        const state = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, lang: document.documentElement.lang, dir: document.documentElement.dir, dark: document.body.classList.contains('dark-theme') }));
        results.push({ expected, width, language, appearance, ...state, errors, ok: state.overflow <= 2 && state.lang === language && state.dir === (language === 'ar' ? 'rtl' : 'ltr') && state.dark === (appearance === 'dark') && errors.length === 0 });
      } catch (e) { results.push({ expected, width, language, appearance, ok: false, error: String(e), errors }); }
      page.off('pageerror', onError);
    }
    await context.close(); console.log(`${width} ${language} ${appearance}: ${results.filter(r => r.width === width && r.language === language && r.appearance === appearance && r.ok).length}/2`);
  }
}
writeFileSync('qa-artifacts/report-outcomes/results.json', JSON.stringify(results, null, 2));
await browser.close();
