const TRANSIENT_PATTERNS = [
    /ETIMEDOUT/i,
    /ECONNREFUSED/i,
    /ECONNRESET/i,
    /socket hang up/i,
    /network/i,
    /timeout/i,
    /rate.?limit/i,
    /429/i,
    /503/i,
];
const PERMISSION_PATTERNS = [
    /EACCES/i,
    /EPERM/i,
    /permission denied/i,
    /access denied/i,
    /not authorized/i,
];
export function analyzeFailure(tool, error, hasCheckpoint) {
    const msg = error || '';
    for (const pat of TRANSIENT_PATTERNS) {
        if (pat.test(msg)) {
            return {
                action: 'retry',
                summary: 'Transient error detected — retry may succeed.',
                detail: `Matched ${pat.source} in: ${msg.slice(0, 200)}`,
            };
        }
    }
    for (const pat of PERMISSION_PATTERNS) {
        if (pat.test(msg)) {
            return {
                action: 'manual',
                summary: 'Permission error — manual intervention required.',
                detail: `Matched ${pat.source} in: ${msg.slice(0, 200)}`,
            };
        }
    }
    if (hasCheckpoint && (tool === 'write_file' || tool === 'run_command')) {
        return {
            action: 'rollback',
            summary: 'Checkpoint available — consider restoring to pre-agent state.',
            detail: `Tool ${tool} failed after checkpoint. Use restore_checkpoint to undo changes.`,
        };
    }
    return {
        action: 'manual',
        summary: 'Unrecoverable error — review and adjust manually.',
        detail: msg.slice(0, 500),
    };
}
//# sourceMappingURL=failure-analysis.js.map