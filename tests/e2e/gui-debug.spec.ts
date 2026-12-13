import { test, _electron as electron, type ElectronApplication } from '@playwright/test';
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

test('dump DOM and console to diagnose workbench missing', async () => {
  const window = await app.firstWindow();

  // Collect console messages
  const logs: string[] = [];
  window.on('console', msg => logs.push(`[${msg.type()}] ${msg.text()}`));
  window.on('pageerror', err => logs.push(`[PAGE_ERROR] ${err.message}`));

  await window.waitForLoadState('domcontentloaded');
  await window.waitForTimeout(5000);

  // Dump full HTML
  const html = await window.content();
  console.log('\n=== PAGE HTML (first 3000 chars) ===');
  console.log(html.slice(0, 3000));

  console.log('\n=== CONSOLE LOGS ===');
  for (const l of logs) console.log(l);

  // Check what selectors exist
  const checks = await window.evaluate(() => {
    return {
      hasWorkbench: !!document.querySelector('.workbench'),
      hasApp: !!document.querySelector('.app'),
      hasRoot: !!document.querySelector('#root'),
      bodyChildren: document.body.children.length,
      rootChildren: document.getElementById('root')?.children.length ?? -1,
      title: document.title,
      scripts: Array.from(document.querySelectorAll('script')).map(s => s.src || '(inline)'),
    };
  });

  console.log('\n=== SELECTOR CHECKS ===');
  console.log(JSON.stringify(checks, null, 2));

  // Screenshot for visual inspection
  await window.screenshot({ path: path.join(__dirname, '..', '..', 'test-screenshots', 'debug-dom.png') });
  console.log('\nScreenshot saved to test-screenshots/debug-dom.png');
});
