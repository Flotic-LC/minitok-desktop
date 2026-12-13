import { test, expect, _electron as electron, type ElectronApplication } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let app: ElectronApplication;
const outDir = path.join(__dirname, '..', '..', 'test-screenshots');

test.beforeAll(async () => {
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const mainJs = path.join(__dirname, '..', '..', 'dist', 'main', 'boot.js');
  app = await electron.launch({ args: [mainJs] });
});

test.afterAll(async () => {
  await app?.close();
});

test('measure all sector sizes and capture screenshots', async () => {
  const window = await app.firstWindow();
  await window.waitForLoadState('domcontentloaded');
  // Wait for workbench to render
  await window.waitForSelector('.workbench', { timeout: 15000 });
  // Dismiss onboarding overlay if present (first-run)
  const skip = window.locator('.onboarding-skip');
  if (await skip.isVisible()) { await skip.click(); await window.waitForTimeout(300); }
  await window.waitForTimeout(2000); // let layout settle

  // Measure sectors
  const measurements = await window.evaluate(() => {
    const rect = (sel: string) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { width: Math.round(r.width), height: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) };
    };
    return {
      window: { width: window.innerWidth, height: window.innerHeight },
      activityBar: rect('.workbench-activity-bar'),
      sidebar: rect('.workbench-sidebar'),
      main: rect('.workbench-main'),
      titleBar: rect('.tb-drag') || rect('.titlebar'),
      dynamicIsland: rect('.dynamic-island'),
      desktopPet: rect('.desktop-pet'),
    };
  });

  console.log('\n=== SECTOR MEASUREMENTS ===');
  console.log(JSON.stringify(measurements, null, 2));

  // Validate expected sizes
  expect(measurements.activityBar?.width).toBeGreaterThanOrEqual(40);
  expect(measurements.activityBar?.width).toBeLessThanOrEqual(56);
  expect(measurements.main?.width).toBeGreaterThan(600);

  // Screenshot full window
  await window.screenshot({ path: path.join(outDir, '01-full-window.png') });

  // Switch to search panel and screenshot
  const searchBtn = window.locator('.activity-btn[title*="Search"]');
  if (await searchBtn.isVisible()) {
    await searchBtn.click();
    await window.waitForTimeout(500);
    await window.screenshot({ path: path.join(outDir, '02-search-panel.png') });
  }

  // Switch to editor/explorer and screenshot
  const editorBtn = window.locator('.activity-btn[title*="Explorer"]');
  if (await editorBtn.isVisible()) {
    await editorBtn.click();
    await window.waitForTimeout(500);
    await window.screenshot({ path: path.join(outDir, '03-editor-explorer.png') });
  }

  // Switch to chat and screenshot
  const chatBtn = window.locator('.activity-btn[title*="Chat"]');
  if (await chatBtn.isVisible()) {
    await chatBtn.click();
    await window.waitForTimeout(500);
    await window.screenshot({ path: path.join(outDir, '04-chat-panel.png') });
  }

  // Switch to terminal and screenshot
  const termBtn = window.locator('.activity-btn[title*="Terminal"]');
  if (await termBtn.isVisible()) {
    await termBtn.click();
    await window.waitForTimeout(500);
    await window.screenshot({ path: path.join(outDir, '05-terminal.png') });
  }

  // Switch to settings and screenshot
  const settingsBtn = window.locator('.activity-btn[title*="Settings"]');
  if (await settingsBtn.isVisible()) {
    await settingsBtn.click();
    await window.waitForTimeout(500);
    await window.screenshot({ path: path.join(outDir, '06-settings.png') });
  }

  // Open command palette and screenshot
  await window.keyboard.press('Control+Shift+P');
  await window.waitForTimeout(800);
  await window.screenshot({ path: path.join(outDir, '07-command-palette.png') });
  await window.keyboard.press('Escape');
  await window.waitForTimeout(300);

  // Open keyboard shortcuts overlay
  await window.keyboard.press('Control+/');
  await window.waitForTimeout(800);
  await window.screenshot({ path: path.join(outDir, '08-shortcuts-overlay.png') });
  await window.keyboard.press('Escape');

  // Activity bar button sizes audit
  const btnSizes = await window.evaluate(() => {
    const btns = document.querySelectorAll('.activity-btn');
    return Array.from(btns).slice(0, 5).map(b => {
      const r = b.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    });
  });
  console.log('\n=== ACTIVITY BTN SIZES (first 5) ===');
  console.log(JSON.stringify(btnSizes, null, 2));

  // Verify all buttons are same size
  if (btnSizes.length > 1) {
    const first = btnSizes[0];
    for (const s of btnSizes) {
      expect(s.w).toBe(first.w);
      expect(s.h).toBe(first.h);
    }
  }

  // Write measurement report
  const report = `# GUI Visual Verification Report\n\n## Window: ${measurements.window.width}x${measurements.window.height}\n\n## Sector Sizes\n| Sector | Width | Height | X | Y |\n|--------|-------|--------|---|---|\n| Activity Bar | ${measurements.activityBar?.width ?? 'N/A'} | ${measurements.activityBar?.height ?? 'N/A'} | ${measurements.activityBar?.x ?? 'N/A'} | ${measurements.activityBar?.y ?? 'N/A'} |\n| Sidebar | ${measurements.sidebar?.width ?? 'hidden'} | ${measurements.sidebar?.height ?? 'N/A'} | ${measurements.sidebar?.x ?? 'N/A'} | ${measurements.sidebar?.y ?? 'N/A'} |\n| Main | ${measurements.main?.width ?? 'N/A'} | ${measurements.main?.height ?? 'N/A'} | ${measurements.main?.x ?? 'N/A'} | ${measurements.main?.y ?? 'N/A'} |\n| TitleBar | ${measurements.titleBar?.width ?? 'N/A'} | ${measurements.titleBar?.height ?? 'N/A'} | ${measurements.titleBar?.x ?? 'N/A'} | ${measurements.titleBar?.y ?? 'N/A'} |\n\n## Activity Button Sizes\n${JSON.stringify(btnSizes, null, 2)}\n\n## Screenshots\nSaved to: ${outDir}\n`;
  fs.writeFileSync(path.join(outDir, 'report.md'), report);
  console.log('\nReport saved to:', path.join(outDir, 'report.md'));
});
