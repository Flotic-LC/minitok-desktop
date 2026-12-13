import { shell } from 'electron';
export function normalizeBrowserUrl(input) {
    const raw = (input ?? '').trim();
    if (!raw)
        return null;
    if (/^https?:\/\/[^\s]+$/i.test(raw))
        return raw;
    if (/^localhost(:\d+)?([/?#].*)?$/i.test(raw))
        return `http://${raw}`;
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw))
        return null;
    if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(raw))
        return `https://${raw}`;
    return null;
}
export async function openExternalUrl(url) {
    const normalized = normalizeBrowserUrl(url);
    if (!normalized)
        return { ok: false, error: 'Only http/https URLs can be opened' };
    try {
        await shell.openExternal(normalized);
        return { ok: true };
    }
    catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
}
//# sourceMappingURL=browser.js.map