import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { onStatus, type AppStatus } from '../lib/statusBus';
import { earnSticker } from '../lib/stickers';
import idleUrl from '../assets/pet/idle.png';
import runUrl from '../assets/pet/run.png';
import walkUrl from '../assets/pet/walk.png';

type PetState = 'idle' | 'working' | 'happy';

const SPRITE_VARS = {
  '--pet-idle': `url(${idleUrl})`,
  '--pet-walk': `url(${walkUrl})`,
  '--pet-run': `url(${runUrl})`,
} as CSSProperties;

export function DesktopPet() {
  const [status, setStatus] = useState<AppStatus>({});
  const [happy, setHappy] = useState(false);
  const [sizePct, setSizePct] = useState(100);
  const [dragging, setDragging] = useState(false);
  const happyTimer = useRef<number | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => onStatus(setStatus), []);

  useEffect(() => {
    const apply = (s: AppSettings | null) => {
      if (s && typeof s.desktopPetSizePercent === 'number') setSizePct(s.desktopPetSizePercent);
    };
    void window.minitok.settings.get?.().then(apply).catch(() => { /* ignore */ });
    const onChanged = (e: Event) => apply((e as CustomEvent<AppSettings>).detail ?? null);
    window.addEventListener('minitok:settings-changed', onChanged);
    return () => window.removeEventListener('minitok:settings-changed', onChanged);
  }, []);

  useEffect(() => {
    void earnSticker('desktopPetFirstUse');
  }, []);

  useEffect(() => () => {
    if (happyTimer.current !== null) window.clearTimeout(happyTimer.current);
  }, []);

  const poke = () => {
    setHappy(true);
    if (happyTimer.current !== null) window.clearTimeout(happyTimer.current);
    happyTimer.current = window.setTimeout(() => setHappy(false), 1800);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !window.minitok?.pet) return;
    dragRef.current = { pointerId: e.pointerId, startX: e.screenX, startY: e.screenY, moved: false };
    suppressClickRef.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    const pet = window.minitok?.pet;
    if (!drag || !pet || drag.pointerId !== e.pointerId) return;
    if (!drag.moved) {
      if (Math.hypot(e.screenX - drag.startX, e.screenY - drag.startY) < 4) return;
      drag.moved = true;
      setDragging(true);
      pet.dragStart(drag.startX, drag.startY);
    }
    pet.dragMove(e.screenX, e.screenY);
  };

  const endPointer = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (drag.moved) {
      suppressClickRef.current = true;
      setDragging(false);
      window.minitok?.pet?.dragEnd();
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    }
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  const handleClick = () => {
    if (suppressClickRef.current) return;
    poke();
  };

  const agentRunning = status.agentRunning === true;
  const phase = agentRunning ? status.phase ?? 'streaming' : 'idle';
  const bubble =
    phase === 'thinking' ? '생각 중…'
    : phase === 'tool' ? `${status.message ?? '도구'} 실행 중…`
    : phase === 'streaming' ? '작성 중…'
    : null;

  const state: PetState = happy ? 'happy' : agentRunning ? 'working' : 'idle';
  const label = state === 'working' ? 'Desktop pet — agent is working' : 'Desktop pet — drag to move, click to play';

  return (
    <button
      type="button"
      className="desktop-pet"
      data-pet-state={state}
      data-dragging={dragging ? 'true' : undefined}
      style={{ ...SPRITE_VARS, '--pet-scale': String(sizePct / 100) } as CSSProperties}
      onClick={handleClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      title={label}
      aria-label={label}
    >
      <span className="pet-sprite" aria-hidden="true" />
      {bubble && <span className="pet-bubble" role="status" aria-live="polite">{bubble}</span>}
    </button>
  );
}
