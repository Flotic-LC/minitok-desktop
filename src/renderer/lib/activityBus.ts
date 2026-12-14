export type ActivityKind = 'running' | 'done' | 'error';

export interface ActivityItem {
  id: string;
  text: string;
  kind: ActivityKind;
  at: number;
}

type Listener = (items: ActivityItem[]) => void;

const MAX_ITEMS = 8;
const listeners = new Set<Listener>();
let items: ActivityItem[] = [];

function notify(): void {
  for (const listener of listeners) {
    try {
      listener(items);
    } catch {
      /* ignore listener errors */
    }
  }
}

export function startActivity(text: string): string {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const item: ActivityItem = { id, text, kind: 'running', at: Date.now() };
  items = [item, ...items].slice(0, MAX_ITEMS);
  notify();
  return id;
}

export function finishActivity(id: string, kind: Exclude<ActivityKind, 'running'>): void {
  let changed = false;
  items = items.map((item) => {
    if (item.id !== id || item.kind !== 'running') return item;
    changed = true;
    return { ...item, kind, at: Date.now() };
  });
  if (changed) notify();
}

export function finishAllRunning(kind: Exclude<ActivityKind, 'running'>): void {
  if (!items.some((item) => item.kind === 'running')) return;
  const at = Date.now();
  items = items.map((item) => (item.kind === 'running' ? { ...item, kind, at } : item));
  notify();
}

export function onActivity(listener: Listener): () => void {
  listeners.add(listener);
  listener(items);
  return () => { listeners.delete(listener); };
}
