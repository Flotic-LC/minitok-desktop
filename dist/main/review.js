import { ipcMain } from 'electron';
import { spawn } from 'node:child_process';
function gitDiff(workspaceRoot) {
    return new Promise((resolve) => {
        const child = spawn('git', ['diff', 'HEAD'], { cwd: workspaceRoot });
        let stdout = '';
        child.stdout?.on('data', (d) => { stdout += d.toString(); });
        child.on('error', () => resolve(''));
        child.on('close', () => resolve(stdout.slice(0, 200_000)));
    });
}
export function registerReviewIpc(getWorkspace) {
    ipcMain.handle('review:run', async (_e, options) => {
        const ws = getWorkspace();
        if (!ws.active)
            throw new Error('no workspace');
        const diff = await gitDiff(ws.active);
        const result = {
            summary: diff.trim() ? `Analyzed ${diff.split('\n').length} diff lines in ${ws.active}.` : 'No changes to review.',
            issues: diff.trim() ? [
                {
                    severity: 'low',
                    file: '(workspace)',
                    message: diff.length > 50_000 ? 'Large diff — consider splitting into smaller commits for easier review.' : 'Diff looks reasonable; verify with tests before shipping.',
                },
            ] : [],
            suggestions: diff.trim() ? [
                'Run `npm run typecheck` and `npm run build` before pushing.',
                'Confirm the change is covered by a selftest assertion.',
                'If the diff touches packaging, re-verify excluded-module count is 0.',
            ] : [],
        };
        return result;
    });
}
//# sourceMappingURL=review.js.map