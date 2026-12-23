import { execSync } from 'node:child_process';

const asarPath = 'C:/Users/J1/AppData/Local/Programs/minitok-desktop/resources/app.asar';
const out = execSync(`asar list "${asarPath}"`, { encoding: 'utf8', maxBuffer: 80 * 1024 * 1024 });
const lines = out.split(/\r?\n/).filter(Boolean);
console.log('count', lines.length);

const mains = lines.filter((l) => /electronMain|out[\\/]main/i.test(l));
console.log('main-ish:\n' + mains.slice(0, 20).join('\n'));

const web = lines.filter((l) => /web-absorb/i.test(l));
console.log('web-absorb entries:', web.length ? '\n' + web.join('\n') : '(none)');

const intel = lines.filter((l) => /minitok-cli[\\/]src[\\/](pipeline[\\/]intel|utils[\\/]web-absorb)/i.test(l));
console.log('cli intel/web-absorb:', intel.length ? '\n' + intel.join('\n') : '(none)');

const selftest = lines.filter((l) => /selftest/i.test(l));
console.log('selftest files:', selftest.length ? '\n' + selftest.slice(0, 10).join('\n') : '(none)');
