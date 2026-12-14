import { describe, expect, it, vi } from 'vitest';

// Minimal window shim — stickers.ts dispatches CustomEvents via window.dispatchEvent.
// Node 24 has CustomEvent globally; only `window` needs to be provided.
if (typeof (globalThis as { window?: unknown }).window === 'undefined') {
  const listeners = new Map<string, Set<EventListener>>();
  (globalThis as { window: unknown }).window = {
    addEventListener(type: string, fn: EventListener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: EventListener) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event: Event) {
      const fns = listeners.get(event.type);
      if (fns) for (const fn of fns) fn(event);
      return true;
    },
  };
}

import { STICKERS, STICKER_EVENT, tryEarnSticker, dispatchSticker, type StickerId } from '../../src/renderer/lib/stickers';

const IDS: StickerId[] = [
  'desktopPetFirstUse',
  'voiceFirstUse',
  'quickNoteFirstUse',
  'onboardingComplete',
  'companionFirstActivity',
  'chatFirstSend',
];

describe('stickers', () => {
  it('defines every sticker id with title, description, icon', () => {
    for (const id of IDS) {
      const def = STICKERS[id];
      expect(def, id).toBeTruthy();
      expect(def.id).toBe(id);
      expect(def.title.length).toBeGreaterThan(0);
      expect(def.description.length).toBeGreaterThan(0);
      expect(def.icon.length).toBeGreaterThan(0);
    }
    expect(Object.keys(STICKERS).sort()).toEqual([...IDS].sort());
  });

  it('tryEarnSticker commits once and dispatches the sticker event', async () => {
    const earned = new Set<string>();
    const commit = vi.fn(async (id: string) => { earned.add(id); });
    const listener = vi.fn();
    window.addEventListener(STICKER_EVENT, listener);

    const first = await tryEarnSticker('voiceFirstUse', (id) => earned.has(id), commit);
    const second = await tryEarnSticker('voiceFirstUse', (id) => earned.has(id), commit);

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect((listener.mock.calls[0][0] as CustomEvent).detail.id).toBe('voiceFirstUse');

    window.removeEventListener(STICKER_EVENT, listener);
  });

  it('tryEarnSticker ignores unknown ids without committing', async () => {
    const commit = vi.fn(async () => {});
    const ok = await tryEarnSticker('nope' as StickerId, () => false, commit);
    expect(ok).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  it('dispatchSticker emits detail matching the definition', () => {
    const listener = vi.fn();
    window.addEventListener(STICKER_EVENT, listener);
    dispatchSticker(STICKERS.chatFirstSend);
    expect(listener).toHaveBeenCalledTimes(1);
    const detail = (listener.mock.calls[0][0] as CustomEvent).detail;
    expect(detail.id).toBe('chatFirstSend');
    expect(detail.icon).toBe(STICKERS.chatFirstSend.icon);
    window.removeEventListener(STICKER_EVENT, listener);
  });
});
