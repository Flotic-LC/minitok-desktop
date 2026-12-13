import { createRequire } from 'module';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join, resolve } from 'path';

const require = createRequire(import.meta.url);
let asar;
try {
  asar = require('@electron/asar');
} catch {
  asar = require(join(process.cwd(), '..', '..', 'node_modules', '@electron', 'asar'));
}

const resourcesDir = process.argv[2] || '.';
const asarPath = resolve(resourcesDir, 'app.asar');

console.log(`[verify-asar] Checking: ${asarPath}`);

const list = asar.listPackage(asarPath);

// Trading modules must be ZERO in shipped asar
const tradingPatterns = [
  /trading/i,
  /exchange/i,
  /broker/i,
  /order-execution/i,
  /market-data/i,
  /live-trade/i,
];
const tradingFiles = list.filter(f => tradingPatterns.some(p => p.test(f)));
console.log(`TRADING_MODULES ${tradingFiles.length}`, JSON.stringify(tradingFiles));

// node-pty win32-x64 prebuilds should exist
const ptyX64 = list.filter(f => f.includes('node-pty') && f.includes('win32-x64'));
console.log(`PTY_WIN32_X64 ${ptyX64.length}`);

// Key renderer chunks should exist
const hasAgentHistory = list.some(f => f.includes('agent-history'));
const hasMonacoChunk = list.some(f => /monaco.*\.js$/.test(f));
const hasDocsChunk = list.some(f => /docs.*\.js$/.test(f));
const hasPdfChunk = list.some(f => /pdf.*\.js$/.test(f));
const hasXtermChunk = list.some(f => /xterm.*\.js$/.test(f));
const hasReactChunk = list.some(f => /react.*\.js$/.test(f));
const hasVendorChunk = list.some(f => /vendor.*\.js$/.test(f));

console.log(`CHUNKS agentHistory=${hasAgentHistory} monaco=${hasMonacoChunk} docs=${hasDocsChunk} pdf=${hasPdfChunk} xterm=${hasXtermChunk} react=${hasReactChunk} vendor=${hasVendorChunk}`);

if (tradingFiles.length > 0) {
  console.error('FAIL: Trading modules found in asar!');
  process.exit(1);
}

console.log('VERIFY_ASAR_OK');
