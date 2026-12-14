import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let app: ElectronApplication;
const outDir = path.join(__dirname, '..', '..', 'test-screenshots');

async function ready(page: Page) {
  await page.waitForSelector('.workbench', { timeout: 15000 });
  const skip = page.locator('.onboarding-skip');
  if (await skip.isVisible()) {
    await skip.click();
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(1000);
}

test.beforeAll(async () => {
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const mainJs = path.join(__dirname, '..', '..', 'dist', 'main', 'boot.js');
  app = await electron.launch({ args: [mainJs] });
});

test.afterAll(async () => {
  await app?.close();
});

test('custom Select: open, keyboard nav, click select, width audit', async () => {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await ready(page);

  // --- Search panel selects ---
  await page.locator('.activity-btn[title*="Search"]').click();
  await page.waitForSelector('.search-scope.mt-select', { timeout: 5000 });
  await page.waitForTimeout(400);

  const widths = await page.evaluate(() => {
    const measure = (sel: string) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const trigger = el.querySelector('.mt-select-trigger') as HTMLElement | null;
      const tr = trigger?.getBoundingClientRect();
      return {
        wrapper: { w: Math.round(r.width), h: Math.round(r.height) },
        trigger: tr ? { w: Math.round(tr.width), h: Math.round(tr.height) } : null,
        overflowX: (el as HTMLElement).scrollWidth > Math.ceil(r.width) + 1,
      };
    };
    return {
      scope: measure('.search-scope.mt-select'),
      context: measure('.search-context.mt-select'),
      toolbar: (() => {
        const el = document.querySelector('.search-options');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), scrollW: el.scrollWidth };
      })(),
    };
  });
  console.log('\n=== SEARCH SELECT WIDTHS ===');
  console.log(JSON.stringify(widths, null, 2));

  expect(widths.scope, 'scope select exists').not.toBeNull();
  expect(widths.context, 'context select exists').not.toBeNull();
  // Compact toolbar controls: height ~22-30px, not inflated by double padding
  expect(widths.scope!.wrapper.h).toBeLessThanOrEqual(32);
  expect(widths.context!.wrapper.h).toBeLessThanOrEqual(32);
  // No horizontal overflow of toolbar content
  expect(widths.toolbar!.scrollW).toBeLessThanOrEqual(widths.toolbar!.w + 2);

  await page.screenshot({ path: path.join(outDir, 'select-01-search-closed.png') });

  // --- Open scope select, verify menu ---
  const scopeTrigger = page.locator('.search-scope.mt-select .mt-select-trigger');
  await scopeTrigger.click();
  await page.waitForSelector('.search-scope.mt-select .mt-select-menu', { timeout: 3000 });
  const menuVisible = await page.locator('.search-scope.mt-select .mt-select-menu').isVisible();
  expect(menuVisible).toBe(true);
  await page.screenshot({ path: path.join(outDir, 'select-02-search-open.png') });

  // Keyboard: ArrowDown then Enter selects second option (All Roots)
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  const scopeLabel = await scopeTrigger.locator('.mt-select-value').textContent();
  expect(scopeLabel?.trim()).toBe('All Roots');
  // Menu closed after selection
  expect(await page.locator('.search-scope.mt-select .mt-select-menu').count()).toBe(0);

  // Reopen and click an option with pointer
  await scopeTrigger.click();
  await page.waitForSelector('.search-scope.mt-select .mt-select-menu');
  await page.locator('.search-scope.mt-select .mt-select-option', { hasText: 'Active Root' }).click();
  await page.waitForTimeout(200);
  expect((await scopeTrigger.locator('.mt-select-value').textContent())?.trim()).toBe('Active Root');

  // Escape closes without changing
  await scopeTrigger.click();
  await page.waitForSelector('.search-scope.mt-select .mt-select-menu');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  expect(await page.locator('.search-scope.mt-select .mt-select-menu').count()).toBe(0);

  // Context select: value round-trip (number <-> string)
  const ctxTrigger = page.locator('.search-context.mt-select .mt-select-trigger');
  await ctxTrigger.click();
  await page.waitForSelector('.search-context.mt-select .mt-select-menu');
  await page.locator('.search-context.mt-select .mt-select-option', { hasText: '±2 lines' }).click();
  await page.waitForTimeout(200);
  expect((await ctxTrigger.locator('.mt-select-value').textContent())?.trim()).toBe('±2 lines');
  await page.screenshot({ path: path.join(outDir, 'select-03-search-changed.png') });

  // --- Git branch select ---
  await page.locator('.activity-btn[title*="Source"]').click();
  await page.waitForTimeout(600);
  const gitSelect = page.locator('.git-branch-select.mt-select');
  if (await gitSelect.count()) {
    await gitSelect.locator('.mt-select-trigger').click();
    await page.waitForSelector('.git-branch-select.mt-select .mt-select-menu', { timeout: 3000 });
    await page.screenshot({ path: path.join(outDir, 'select-04-git-branch-open.png') });
    await page.keyboard.press('Escape');
  }

  // --- Issues priority select ---
  await page.locator('.activity-btn[title*="Issues"]').click();
  await page.waitForTimeout(600);
  const priTrigger = page.locator('.issue-form-row .mt-select .mt-select-trigger');
  await expect(priTrigger.first()).toBeVisible();
  await priTrigger.first().click();
  await page.waitForSelector('.issue-form-row .mt-select .mt-select-menu', { timeout: 3000 });
  await page.screenshot({ path: path.join(outDir, 'select-05-issues-priority-open.png') });
  await page.keyboard.press('Escape');

  // --- Settings selects ---
  await page.locator('.activity-btn[title*="Settings"]').click();
  await page.waitForTimeout(600);
  const memTrigger = page.locator('.settings-panel .search-scope.mt-select .mt-select-trigger');
  if (await memTrigger.count()) {
    await memTrigger.first().click();
    await page.waitForSelector('.settings-panel .search-scope.mt-select .mt-select-menu', { timeout: 3000 });
    await page.screenshot({ path: path.join(outDir, 'select-06-settings-scope-open.png') });
    await page.keyboard.press('Escape');
  }

  // --- Chat model select ---
  await page.locator('.activity-btn[title*="Chat"]').click();
  await page.waitForTimeout(600);
  const modelTrigger = page.locator('.chat-model-select .mt-select-trigger');
  if (await modelTrigger.count()) {
    await modelTrigger.click();
    await page.waitForSelector('.chat-model-select .mt-select-menu', { timeout: 3000 });
    await page.screenshot({ path: path.join(outDir, 'select-07-chat-model-open.png') });
    await page.keyboard.press('Escape');
  }

  console.log('\nSELECT_INTERACTION_OK');
});
