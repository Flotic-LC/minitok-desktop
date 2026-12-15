import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Headphones, Mic, MicOff, Square, Volume2, VolumeX, X } from 'lucide-react';
import { startRecording } from '../lib/recorder';
import type { RecordingHandle } from '../lib/recorder';
import { canTalk, PHASE_LABEL, pickVoice, type LiveVoicePhase } from '../lib/liveVoice';
import { emitUiCommand } from '../lib/uiBus';
import { earnSticker } from '../lib/stickers';
import idleUrl from '../assets/pet/idle.png';

interface VoiceTurn { role: 'user' | 'assistant'; content: string }

export function LiveVoiceOverlay() {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<LiveVoicePhase>('idle');
  const [userText, setUserText] = useState('');
  const [replyText, setReplyText] = useState('');
  const [muted, setMuted] = useState(false);
  const [micOff, setMicOff] = useState(false);
  const [error, setError] = useState('');
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const recRef = useRef<RecordingHandle | null>(null);
  const historyRef = useRef<VoiceTurn[]>([]);
  const replyRef = useRef('');
  const cleanupRef = useRef<Array<() => void>>([]);
  const mutedRef = useRef(false);
  const phaseRef = useRef<LiveVoicePhase>('idle');
  const langRef = useRef('ko');
  const ttsGuardRef = useRef<number | null>(null);
  const dragRef = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);

  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  const flushCleanup = useCallback(() => {
    for (const fn of cleanupRef.current.splice(0)) {
      try { fn(); } catch { /* ignore */ }
    }
  }, []);

  const speak = useCallback((text: string) => {
    const finish = () => setPhase((p) => (p === 'speaking' ? 'idle' : p));
    if (mutedRef.current || typeof window.speechSynthesis === 'undefined') {
      setPhase((p) => (p === 'speaking' || p === 'thinking' ? 'idle' : p));
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voice = pickVoice(langRef.current, window.speechSynthesis.getVoices());
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang ?? langRef.current;
      utter.onend = finish;
      utter.onerror = finish;
      window.speechSynthesis.speak(utter);
      if (ttsGuardRef.current !== null) window.clearTimeout(ttsGuardRef.current);
      ttsGuardRef.current = window.setTimeout(finish, 45_000);
    } catch {
      finish();
    }
  }, []);

  const askChat = useCallback(async (text: string) => {
    setPhase('thinking');
    replyRef.current = '';
    setReplyText('');
    try {
      const models = await window.minitok.chat.listModels();
      if (models.length === 0) throw new Error('AI provider가 설정되지 않았습니다');
      const st = await window.minitok.settings.get();
      const active = st.inference?.providers?.[st.inference.activeProviderId];
      const model =
        active?.defaultModel && models.some((m) => m.name === active.defaultModel)
          ? active.defaultModel
          : st.defaultModel && models.some((m) => m.name === st.defaultModel)
            ? st.defaultModel
            : models[0].name;

      let myId: string | null = null;
      const early = new Map<string, { text: string; done: boolean }>();
      const earlyErr = new Map<string, string>();
      let offs: Array<() => void> = [];
      const teardown = () => {
        for (const fn of offs) { try { fn(); } catch { /* ignore */ } }
        offs = [];
      };
      cleanupRef.current.push(teardown);

      const fail = (msg: string) => {
        teardown();
        setError(msg);
        setPhase('error');
      };
      const settle = () => {
        teardown();
        const reply = replyRef.current.trim();
        if (!reply) {
          setError('빈 답변을 받았습니다');
          setPhase('error');
          return;
        }
        setPhase('speaking');
        window.dispatchEvent(new CustomEvent('minitok:voice-transcript', { detail: { user: text, reply } }));
        speak(reply);
      };

      offs.push(window.minitok.chat.onChunk(({ messageId, delta, done }) => {
        if (myId === null) {
          const acc = early.get(messageId) ?? { text: '', done: false };
          acc.text += delta;
          acc.done = acc.done || done;
          early.set(messageId, acc);
          return;
        }
        if (messageId !== myId) return;
        replyRef.current += delta;
        setReplyText(replyRef.current);
        if (done) settle();
      }));
      offs.push(window.minitok.chat.onError(({ messageId, error: msg }) => {
        if (myId === null) {
          earlyErr.set(messageId, msg);
          return;
        }
        if (messageId === myId) fail(msg);
      }));

      const { messageId } = await window.minitok.chat.send({ model, messages: historyRef.current });
      myId = messageId;
      const earlyError = earlyErr.get(messageId);
      if (earlyError) {
        fail(earlyError);
        return;
      }
      const acc = early.get(messageId);
      if (acc) {
        replyRef.current = acc.text;
        setReplyText(acc.text);
        if (acc.done) settle();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase('error');
    }
  }, [speak]);

  const stopListening = useCallback(async () => {
    const handle = recRef.current;
    recRef.current = null;
    if (!handle) {
      setPhase('idle');
      return;
    }
    setPhase('transcribing');
    try {
      const wav = await handle.stop();
      const res = await window.minitok.stt.transcribe(wav);
      if (!res.ok || !res.text?.trim()) {
        setError(res.error || '음성을 인식하지 못했습니다');
        setPhase('error');
        return;
      }
      const text = res.text.trim();
      setUserText(text);
      historyRef.current = [...historyRef.current, { role: 'user' as const, content: text }].slice(-8);
      await askChat(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase('error');
    }
  }, [askChat]);

  const toggleTalk = useCallback(async () => {
    if (phase === 'listening') {
      await stopListening();
      return;
    }
    if (!canTalk(phase) || micOff) return;
    try {
      recRef.current = await startRecording();
      setReplyText('');
      setError('');
      setPhase('listening');
    } catch (err) {
      setError(err instanceof Error ? err.message : `마이크를 사용할 수 없습니다: ${String(err)}`);
      setPhase('error');
    }
  }, [phase, micOff, stopListening]);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const off = window.minitok?.liveVoice?.onToggle?.(() => setOpen((o) => !o));
    const onEvt = () => setOpen((o) => !o);
    window.addEventListener('minitok:live-voice-toggle', onEvt);
    return () => {
      off?.();
      window.removeEventListener('minitok:live-voice-toggle', onEvt);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    void earnSticker('voiceFirstUse');
  }, [open]);

  useEffect(() => {
    if (open) return;
    flushCleanup();
    recRef.current?.cancel();
    recRef.current = null;
    window.speechSynthesis?.cancel();
    if (ttsGuardRef.current !== null) {
      window.clearTimeout(ttsGuardRef.current);
      ttsGuardRef.current = null;
    }
    historyRef.current = [];
    replyRef.current = '';
    setUserText('');
    setReplyText('');
    setError('');
    setPhase('idle');
  }, [open, flushCleanup]);

  useEffect(() => {
    if (!open) return;
    void window.minitok.settings.get()
      .then((s) => { langRef.current = s.sttLanguage || 'ko'; })
      .catch(() => { /* keep default */ });
  }, [open]);

  useEffect(() => {
    if (phase !== 'error') return;
    const t = window.setTimeout(() => {
      setPhase('idle');
      setError('');
    }, 3200);
    return () => window.clearTimeout(t);
  }, [phase]);

  useEffect(() => () => {
    flushCleanup();
    recRef.current?.cancel();
    window.speechSynthesis?.cancel();
    if (ttsGuardRef.current !== null) window.clearTimeout(ttsGuardRef.current);
  }, [flushCleanup]);

  const toggleMute = () => {
    setMuted((m) => {
      const next = !m;
      if (next) {
        window.speechSynthesis?.cancel();
        if (phaseRef.current === 'speaking') setPhase('idle');
      }
      return next;
    });
  };

  const toggleMic = () => {
    if (recRef.current) {
      recRef.current.cancel();
      recRef.current = null;
    }
    setMicOff((v) => {
      const next = !v;
      if (next && phaseRef.current === 'listening') setPhase('idle');
      return next;
    });
  };

  const openChat = () => {
    emitUiCommand('view:chat');
    close();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: rect.left, oy: rect.top, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    setPos({ x: d.ox + dx, y: d.oy + dy });
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (!d.moved) void toggleTalk();
  };

  if (!open) return null;

  const status = error || PHASE_LABEL[phase];
  const containerStyle: CSSProperties | undefined = pos
    ? { left: pos.x, top: pos.y, bottom: 'auto', transform: 'none' }
    : undefined;

  return (
    <div
      className="live-voice-overlay"
      data-phase={phase}
      role="region"
      aria-label="Live voice"
      style={containerStyle}
    >
      {(userText || replyText) && (
        <div className="live-voice-caption">
          {userText && <div className="live-voice-cap-user">{userText}</div>}
          {replyText && <div className="live-voice-cap-reply">{replyText}</div>}
        </div>
      )}
      <div
        className="live-voice-orb"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { dragRef.current = null; }}
        role="button"
        tabIndex={0}
        aria-label={phase === 'listening' ? 'Stop listening' : 'Start listening'}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void toggleTalk(); } }}
      >
        <span className="live-voice-halo" aria-hidden="true" />
        <img src={idleUrl} alt="" width={80} height={68} draggable={false} />
      </div>
      <div className="live-voice-controls">
        <button
          type="button"
          className="live-voice-btn live-voice-btn--talk"
          onClick={() => void toggleTalk()}
          disabled={micOff || !canTalk(phase)}
          aria-label={phase === 'listening' ? 'Stop listening' : 'Start listening'}
          title={phase === 'listening' ? 'Stop' : 'Talk'}
        >
          {phase === 'listening' ? <Square size={16} /> : <Mic size={16} />}
        </button>
        <button
          type="button"
          className={`live-voice-btn ${micOff ? 'is-active-warn' : ''}`}
          onClick={toggleMic}
          aria-pressed={micOff}
          aria-label={micOff ? 'Enable microphone' : 'Disable microphone'}
          title={micOff ? 'Enable microphone' : 'Disable microphone'}
        >
          {micOff ? <MicOff size={16} /> : <Mic size={16} />}
        </button>
        <button
          type="button"
          className={`live-voice-btn ${muted ? 'is-active-warn' : ''}`}
          onClick={toggleMute}
          aria-pressed={muted}
          aria-label={muted ? 'Unmute voice' : 'Mute voice'}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
        <button
          type="button"
          className="live-voice-btn"
          onClick={openChat}
          aria-label="Open chat"
          title="Open chat"
        >
          <Headphones size={16} />
        </button>
        <button
          type="button"
          className="live-voice-btn"
          onClick={close}
          aria-label="Close live voice"
          title="Close (Ctrl+Alt+V)"
        >
          <X size={16} />
        </button>
      </div>
      <div className="live-voice-status" aria-live="polite">{status}</div>
    </div>
  );
}
