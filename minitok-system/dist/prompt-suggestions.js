import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
const DEFAULTS = [
    '이 프로젝트 구조를 요약해줘',
    '최근 변경사항을 분석해줘',
    '테스트를 실행하고 결과를 요약해줘',
    '이 파일의 버그 가능성을 찾아줘',
    '코드 리뷰를 진행해줘',
];
function file() {
    return path.join(app.getPath('userData'), 'prompt-suggestions.json');
}
function load() {
    try {
        const raw = JSON.parse(fs.readFileSync(file(), 'utf8'));
        return Array.isArray(raw) ? raw.map(String) : [...DEFAULTS];
    }
    catch {
        return [...DEFAULTS];
    }
}
function save(list) {
    try {
        fs.writeFileSync(file(), JSON.stringify(list, null, 2), 'utf8');
    }
    catch { /* ignore */ }
}
export function registerPromptSuggestionsIpc() {
    ipcMain.handle('prompt-suggestions:get', () => load());
    ipcMain.handle('prompt-suggestions-set', (_e, list) => {
        const next = Array.isArray(list) ? list.map(String).filter(Boolean).slice(0, 20) : [];
        save(next);
        return next;
    });
    ipcMain.handle('prompt-suggestions:report-click', () => true);
}
//# sourceMappingURL=prompt-suggestions.js.map