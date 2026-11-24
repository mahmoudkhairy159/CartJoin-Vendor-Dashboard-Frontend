import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const baseURL = process.env.DASHBOARD_E2E_URL ?? 'http://localhost:4213';
const output = 'qa-artifacts/recovery-matrix';
mkdirSync(output, { recursive: true });
const browser = await chromium.launch();
const results = [];
for (const [width, height] of [[390, 844], [820, 1024], [1440, 900]]) {
  for (const language of ['en', 'ar']) {
    for (const appearance of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(({ language, appearance }) => {
        localStorage.setItem('ui.language', JSON.stringify(language));
        localStorage.setItem('ui.theme', JSON.stringify({ appearance }));
      }, { language, appearance });
      await context.route('**/api/**', async (route) => route.fulfill({ json: { success: true, statusCode: 200, data: null } }));
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(baseURL + '/auth/forgot-password');
        await page.locator('form button[type="submit"]').click();
        await page.locator('#recovery-email[aria-invalid="true"]').waitFor({ state: 'visible' });
        const forgotFocus = await page.evaluate(() => document.activeElement?.id === 'recovery-email');
        await page.locator('#recovery-email').fill('audit@example.test');
        await page.locator('form button[type="submit"]').click();
        await page.waitForURL('**/auth/verify-code');
        const verify = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          text: document.body.innerText.trim().length }));
        await page.locator('form button[type="submit"]').first().click();
        await page.locator('#recovery-code[aria-invalid="true"]').waitFor({ state: 'visible' });
        const verifyFocus = await page.evaluate(() => document.activeElement?.id === 'recovery-code');
        await page.locator('#recovery-code').fill('123456');
        await page.locator('form button[type="submit"]').first().click();
        await page.waitForURL('**/auth/reset-password');
        const reset = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth,
          text: document.body.innerText.trim().length }));
        await page.locator('form button[type="submit"]').first().click();
        const resetFocus = await page.evaluate(() => document.activeElement?.closest('app-password-field')?.getAttribute('formcontrolname') === 'password');
        results.push({ width, language, appearance, forgotFocus, verifyFocus, resetFocus, verify, reset, errors,
          ok: forgotFocus && verifyFocus && resetFocus && verify.overflow <= 2 && reset.overflow <= 2 &&
            verify.text > 30 && reset.text > 30 && errors.length === 0 });
      } catch (error) {
        results.push({ width, language, appearance, ok: false, error: String(error), errors });
        await page.screenshot({ path: join(output, `${width}-${language}-${appearance}.png`), fullPage: true });
      }
      await context.close();
      console.log(`${width} ${language} ${appearance}: ${results.at(-1).ok}`);
    }
  }
}
writeFileSync(join(output, 'results.json'), JSON.stringify(results, null, 2));
await browser.close();
