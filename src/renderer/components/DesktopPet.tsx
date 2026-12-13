import { useEffect, useState } from 'react';
import { onStatus } from '../lib/statusBus';

type Mood = 'idle' | 'happy' | 'thinking' | 'sleepy';

const FACE: Record<Mood, string> = {
  idle: '(=^･ω･^=)',
  happy: '(=^･‿･^=)',
  thinking: '(=^‥^=)',
  sleepy: '(=^-ω-^=)',
};

function moodFor(agentRunning: boolean | undefined): Mood {
  if (agentRunning) return 'thinking';
  const hour = new Date().getHours();
  if (hour >= 0 && hour < 7) return 'sleepy';
  return 'idle';
}

export function DesktopPet() {
  const [mood, setMood] = useState<Mood>('idle');
  const [bounce, setBounce] = useState(false);

  useEffect(() => {
    return onStatus((s) => setMood(moodFor(s.agentRunning)));
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setBounce(true);
      window.setTimeout(() => setBounce(false), 700);
    }, 6000);
    return () => window.clearInterval(timer);
  }, []);

  const poke = () => {
    setMood((m) => (m === 'happy' ? 'idle' : 'happy'));
    setBounce(true);
    window.setTimeout(() => setBounce(false), 700);
  };

  return (
    <button
      type="button"
      className={`desktop-pet ${bounce ? 'bounce' : ''}`}
      onClick={poke}
      title="Desktop pet — click to poke"
      aria-label="Desktop pet"
    >
      <span className="pet-face">{FACE[mood]}</span>
    </button>
  );
}
