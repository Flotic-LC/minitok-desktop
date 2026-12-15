import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { onStatus } from '../lib/statusBus';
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
  const [agentRunning, setAgentRunning] = useState(false);
  const [happy, setHappy] = useState(false);
  const [sizePct, setSizePct] = useState(100);
  const happyTimer = useRef<number | null>(null);

  useEffect(() => onStatus((s) => setAgentRunning(s.agentRunning === true)), []);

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

  const state: PetState = happy ? 'happy' : agentRunning ? 'working' : 'idle';
  const label = state === 'working' ? 'Desktop pet — agent is working' : 'Desktop pet — click to play';

  return (
    <button
      type="button"
      className="desktop-pet"
      data-pet-state={state}
      style={{ ...SPRITE_VARS, '--pet-scale': String(sizePct / 100) } as CSSProperties}
      onClick={poke}
      title={label}
      aria-label={label}
    >
      <span className="pet-sprite" aria-hidden="true" />
    </button>
  );
}
