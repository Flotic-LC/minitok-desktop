export function normalizeBrowserUrl(input: string): string | null {
  const raw = (input ?? '').trim();
  if (!raw) return null;
  if (/^https?:\/\/[^\s]+$/i.test(raw)) return raw;
  if (/^localhost(:\d+)?([/?#].*)?$/i.test(raw)) return `http://${raw}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
  if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(raw)) return `https://${raw}`;
  return null;
}
