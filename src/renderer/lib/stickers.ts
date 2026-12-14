export type StickerId =
  | 'desktopPetFirstUse'
  | 'voiceFirstUse'
  | 'quickNoteFirstUse'
  | 'onboardingComplete'
  | 'companionFirstActivity'
  | 'chatFirstSend';

export interface StickerDef {
  id: StickerId;
  title: string;
  description: string;
  icon: string;
}

export const STICKERS: Record<StickerId, StickerDef> = {
  desktopPetFirstUse: {
    id: 'desktopPetFirstUse',
    title: '첫 만남',
    description: '데스크톱 펫을 열었어요',
    icon: '🐾',
  },
  voiceFirstUse: {
    id: 'voiceFirstUse',
    title: '목소리 친구',
    description: '라이브 보이스를 한 번 열었어요',
    icon: '🎙️',
  },
  quickNoteFirstUse: {
    id: 'quickNoteFirstUse',
    title: '메모장 수집가',
    description: '첫 퀵 노트를 작성했어요',
    icon: '📝',
  },
  onboardingComplete: {
    id: 'onboardingComplete',
    title: '출발 준비 완료',
    description: '온보딩을 마쳤어요',
    icon: '🚀',
  },
  companionFirstActivity: {
    id: 'companionFirstActivity',
    title: '첫 활동',
    description: '컴패니언 활동을 받았어요',
    icon: '✨',
  },
  chatFirstSend: {
    id: 'chatFirstSend',
    title: '첫 대화',
    description: 'AI에게 첫 메시지를 보냈어요',
    icon: '💬',
  },
};

const EVENT = 'minitok:sticker-earned';

export function dispatchSticker(sticker: StickerDef): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: sticker }));
}

/**
 * Earn a sticker once. Returns true when newly earned.
 * `has`/`commit` are injected so the same logic works from settings IPC
 * and from local-only callers.
 */
export function tryEarnSticker(
  id: StickerId,
  has: (id: string) => boolean,
  commit: (id: string) => Promise<void>,
): Promise<boolean> {
  const def = STICKERS[id];
  if (!def || has(id)) return Promise.resolve(false);
  return commit(id).then(() => {
    dispatchSticker(def);
    return true;
  });
}

export const STICKER_EVENT = EVENT;

/** Earn once via settings; dispatches toast event when newly earned. */
export async function earnSticker(id: StickerId): Promise<boolean> {
  const def = STICKERS[id];
  if (!def) return false;
  try {
    const st = await window.minitok.settings.get();
    const list = Array.isArray(st.earnedStickers) ? st.earnedStickers : [];
    if (list.includes(id)) return false;
    await window.minitok.settings.set({ earnedStickers: [...list, id] });
    dispatchSticker(def);
    return true;
  } catch {
    return false;
  }
}
