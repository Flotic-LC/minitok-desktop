export type UiCommand =
  | 'view:chat'
  | 'view:search'
  | 'view:editor'
  | 'view:terminal'
  | 'view:extensions'
  | 'view:settings'
  | 'view:git'
  | 'view:goals'
  | 'view:issues'
  | 'view:plugins'
  | 'view:browser'
  | 'view:archives'
  | 'view:mobile'
  | 'view:discussions'
  | 'view:team'
  | 'search-focus'
  | 'quick-open'
  | 'toggle-sidebar'
  | 'shortcuts'
  | 'command-palette';

type Listener = (cmd: UiCommand) => void;

const listeners = new Set<Listener>();

export function emitUiCommand(cmd: UiCommand): void {
  for (const listener of listeners) listener(cmd);
}

export function onUiCommand(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
