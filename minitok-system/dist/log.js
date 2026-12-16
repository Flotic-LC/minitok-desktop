import { ipcMain, app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
const MAX_LINES = 2000;
function logFile() {
    return path.join(app.getPath('userData'), 'renderer.log');
}
export function registerLogIpc() {
    ipcMain.handle('log:renderer', (_e, entry) => {
        try {
            const level = String(entry?.level ?? 'info').slice(0, 10);
            const message = String(entry?.message ?? '').slice(0, 2000);
            const at = typeof entry?.at === 'number' ? entry.at : Date.now();
            const line = `${new Date(at).toISOString()} [${level}] ${message}\n`;
            const p = logFile();
            fs.appendFileSync(p, line, 'utf8');
            // trim if oversized
            const st = fs.statSync(p);
            if (st.size > 512 * 1024) {
                const lines = fs.readFileSync(p, 'utf8').split('\n');
                fs.writeFileSync(p, lines.slice(-MAX_LINES).join('\n'), 'utf8');
            }
            return true;
        }
        catch {
            return false;
        }
    });
    ipcMain.handle('log:renderer-read', () => {
        try {
            return { ok: true, text: fs.readFileSync(logFile(), 'utf8') };
        }
        catch {
            return { ok: true, text: '' };
        }
    });
}
//# sourceMappingURL=log.js.map