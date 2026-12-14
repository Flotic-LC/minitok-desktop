import { describe, expect, it } from 'vitest';
import { canTalk, PHASE_LABEL, pickVoice, type LiveVoicePhase } from '../../src/renderer/lib/liveVoice';

describe('liveVoice helpers', () => {
  it('labels every phase', () => {
    const phases: LiveVoicePhase[] = ['idle', 'listening', 'transcribing', 'thinking', 'speaking', 'error'];
    for (const phase of phases) expect(PHASE_LABEL[phase]).toBeTruthy();
  });

  it('allows talking only while idle or listening', () => {
    expect(canTalk('idle')).toBe(true);
    expect(canTalk('listening')).toBe(true);
    expect(canTalk('transcribing')).toBe(false);
    expect(canTalk('thinking')).toBe(false);
    expect(canTalk('speaking')).toBe(false);
    expect(canTalk('error')).toBe(false);
  });

  it('picks an exact language match first', () => {
    const voices = [{ lang: 'en-US' }, { lang: 'ko-KR' }];
    expect(pickVoice('ko-KR', voices)?.lang).toBe('ko-KR');
  });

  it('falls back to the same base language', () => {
    const voices = [{ lang: 'en-US' }, { lang: 'ko-KR' }];
    expect(pickVoice('ko', voices)?.lang).toBe('ko-KR');
    expect(pickVoice('fr-FR', voices)).toBeNull();
  });

  it('returns null when no voices exist', () => {
    expect(pickVoice('ko-KR', [])).toBeNull();
  });
});
