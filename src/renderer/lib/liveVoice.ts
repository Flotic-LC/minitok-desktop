export type LiveVoicePhase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error';

export const PHASE_LABEL: Record<LiveVoicePhase, string> = {
  idle: '말을 걸어보세요',
  listening: '듣는 중…',
  transcribing: '변환 중…',
  thinking: '생각 중…',
  speaking: '답변 중…',
  error: '오류',
};

export function canTalk(phase: LiveVoicePhase): boolean {
  return phase === 'idle' || phase === 'listening';
}

export function pickVoice<T extends { lang: string }>(lang: string, voices: T[]): T | null {
  if (voices.length === 0) return null;
  const want = lang.replace('_', '-').toLowerCase();
  const base = want.split('-')[0] ?? '';
  return (
    voices.find((v) => v.lang.replace('_', '-').toLowerCase() === want)
    ?? voices.find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(base))
    ?? null
  );
}

export function emitLiveVoiceToggle(): void {
  window.dispatchEvent(new CustomEvent('minitok:live-voice-toggle'));
}
