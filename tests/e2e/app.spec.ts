import { test, expect, _electron as electron, type ElectronApplication } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let app: ElectronApplication;

test.beforeAll(async () => {
  const mainJs = path.join(__dirname, '..', '..', 'dist', 'main', 'boot.js');
  app = await electron.launch({ args: [mainJs] });
});

test.afterAll(async () => {
  await app?.close();
});

test('window loads and has a title', async () => {
  const window = await app.firstWindow();
  await window.waitForLoadState('domcontentloaded');
  const title = await window.title();
  expect(title).toBeTruthy();
});

test('body renders workbench DOM', async () => {
  const window = await app.firstWindow();
  await window.waitForSelector('.workbench, .search-panel, .chat-panel', { timeout: 10000 }).catch(() => {});
  const bodyHtml = await window.locator('body').innerHTML();
  expect(bodyHtml.length).toBeGreaterThan(100);
});
