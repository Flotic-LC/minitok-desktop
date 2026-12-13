type DiffListener = (path: string) => void;

const listeners = new Set<DiffListener>();

export function openDiff(path: string): void {
  for (const listener of listeners) listener(path);
}

export function onOpenDiff(listener: DiffListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
