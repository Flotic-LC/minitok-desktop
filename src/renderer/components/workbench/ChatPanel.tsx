import { useCallback, useEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Send, Square, Bot, MessageSquare, Wrench, BookOpen, X, Mic, Loader2, Headphones, Paperclip, Plus } from 'lucide-react';
import { startRecording, RecordingHandle } from '../../lib/recorder';
import { onRunGoal, runGoal } from '../../lib/goalBus';
import { emitStatus } from '../../lib/statusBus';
import { startActivity, finishActivity } from '../../lib/activityBus';
import { emitLiveVoiceToggle } from '../../lib/liveVoice';
import { earnSticker } from '../../lib/stickers';
import { Select } from '../ui/Select';
import {
  AgentBlock,
  ChatAttachment,
  ChatMessage,
  ChatSession,
  DEFAULT_SESSION_TITLE,
  makeSession,
  newSessionId,
  parseSkillCommand,
  titleFrom,
  uid,
} from './chatSession';

type ActivityKind = 'done' | 'error';

export function ChatPanel() {
  const initialSessionIdRef = useRef<string>('');
  if (!initialSessionIdRef.current) initialSessionIdRef.current = newSessionId();
  const initialSessionRef = useRef<ChatSession | null>(null);
  if (!initialSessionRef.current) {
    initialSessionRef.current = makeSession(initialSessionIdRef.current);
  }

  const [sessions, setSessions] = useState<ChatSession[]>(() => [initialSessionRef.current as ChatSession]);
  const sessionsRef = useRef<ChatSession[]>(sessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(initialSessionIdRef.current);
  const activeSessionIdRef = useRef<string>(activeSessionId);

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerIndex, setPickerIndex] = useState(0);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  const preferredModelRef = useRef('');
  const recorderRef = useRef<RecordingHandle | null>(null);
  const recordingSessionRef = useRef<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const runOwnersRef = useRef<Map<string, string>>(new Map());
  const messageOwnersRef = useRef<Map<string, string>>(new Map());
  const pendingActivityRef = useRef<Map<string, Map<string, string[]>>>(new Map());

  const patchSession = useCallback(
    (id: string, patch: Partial<ChatSession> | ((session: ChatSession) => Partial<ChatSession>)) => {
      const current = sessionsRef.current;
      const index = current.findIndex((s) => s.id === id);
      if (index < 0) return;
      const resolved = typeof patch === 'function' ? patch(current[index]) : patch;
      const next = current.slice();
      next[index] = { ...current[index], ...resolved };
      sessionsRef.current = next;
      setSessions(next);
    },
    [],
  );

  const finishSessionActivities = useCallback((id: string, kind: ActivityKind) => {
    const pending = pendingActivityRef.current.get(id);
    if (!pending) return;
    for (const stack of pending.values()) {
      for (const activityId of stack) finishActivity(activityId, kind);
    }
    pendingActivityRef.current.delete(id);
  }, []);

  const selectSession = useCallback((id: string) => {
    activeSessionIdRef.current = id;
    setActiveSessionId(id);
  }, []);

  const createSession = useCallback((overrides: Partial<ChatSession> = {}, select = true): string => {
    const current = sessionsRef.current.find((s) => s.id === activeSessionIdRef.current) ?? sessionsRef.current[0];
    const id = newSessionId();
    const session = makeSession(id, {
      mode: current?.mode ?? 'agent',
      model: current?.model || preferredModelRef.current || '',
      allowWrite: current?.allowWrite ?? false,
      ...overrides,
    });
    const next = [...sessionsRef.current, session];
    sessionsRef.current = next;
    setSessions(next);
    if (select) {
      activeSessionIdRef.current = id;
      setActiveSessionId(id);
    }
    return id;
  }, []);

  const closeSession = useCallback((id: string) => {
    const current = sessionsRef.current;
    const index = current.findIndex((s) => s.id === id);
    if (index < 0) return;
    const target = current[index];
    if (target.streaming) {
      if (target.mode === 'chat') void window.minitok.chat.stop(id);
      else if (target.runId) void window.minitok.agent.stop(target.runId);
      if (target.runId) runOwnersRef.current.delete(target.runId);
      finishSessionActivities(id, 'done');
    }
    for (const [messageId, owner] of messageOwnersRef.current) {
      if (owner === id) messageOwnersRef.current.delete(messageId);
    }
    const remaining = current.filter((s) => s.id !== id);
    if (remaining.length === 0) {
      const fresh = makeSession(newSessionId(), {
        mode: target.mode,
        model: target.model || preferredModelRef.current || '',
        allowWrite: target.allowWrite,
      });
      sessionsRef.current = [fresh];
      setSessions([fresh]);
      activeSessionIdRef.current = fresh.id;
      setActiveSessionId(fresh.id);
      return;
    }
    sessionsRef.current = remaining;
    setSessions(remaining);
    if (activeSessionIdRef.current === id || !remaining.some((s) => s.id === activeSessionIdRef.current)) {
      const nextActive = remaining[Math.min(index, remaining.length - 1)] ?? remaining[remaining.length - 1];
      activeSessionIdRef.current = nextActive.id;
      setActiveSessionId(nextActive.id);
    }
  }, [finishSessionActivities]);

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  const {
    mode,
    messages,
    agentBlocks,
    input,
    model,
    streaming,
    thinking,
    toolLabel,
    allowWrite,
    pickedSkill,
    attachments,
  } = activeSession;

  const chatItems = mode === 'chat' ? messages : agentBlocks;
  const virtualizer = useVirtualizer({
    count: chatItems.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 80,
    overscan: 5,
  });

  useEffect(() => {
    if (chatItems.length > 0) {
      virtualizer.scrollToIndex(chatItems.length - 1, { align: 'end' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatItems.length, streaming, activeSessionId]);

  useEffect(() => () => { recorderRef.current?.cancel(); }, []);

  useEffect(() => {
    let alive = true;
    void window.minitok.agentHistory.get()
      .then((history) => {
        if (!alive || !Array.isArray(history)) return;
        const sid = initialSessionIdRef.current;
        const current = sessionsRef.current.find((s) => s.id === sid);
        if (current && current.agentHistory.length === 0) {
          patchSession(sid, { agentHistory: history });
        }
      })
      .catch(() => { /* keep empty history */ });
    return () => { alive = false; };
  }, [patchSession]);

  const refreshSkills = useCallback(async () => {
    try {
      setSkills(await window.minitok.skills.list());
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { void refreshSkills(); }, [refreshSkills]);

  const syncProviderModel = useCallback(async () => {
    try {
      const [ms, st] = await Promise.all([
        window.minitok.chat.listModels(),
        window.minitok.settings.get(),
      ]);
      setModels(ms);
      const activeProvider = st.inference?.providers?.[st.inference.activeProviderId];
      const preferred =
        ms.length === 0
          ? ''
          : activeProvider?.defaultModel && ms.some((m) => m.name === activeProvider.defaultModel)
            ? activeProvider.defaultModel
            : st.defaultModel && ms.some((m) => m.name === st.defaultModel)
              ? st.defaultModel
              : ms[0].name;
      preferredModelRef.current = preferred;
      const resolveModel = (prev: string): string => {
        if (ms.length === 0) return '';
        if (prev && ms.some((m) => m.name === prev)) {
          if (activeProvider?.defaultModel && prev === activeProvider.defaultModel) return prev;
          if (!activeProvider?.defaultModel) return prev;
          if (prev !== preferred && activeProvider.defaultModel) return preferred;
          return prev;
        }
        return preferred;
      };
      const current = sessionsRef.current;
      let changed = false;
      const next = current.map((s) => {
        const resolved = resolveModel(s.model);
        if (resolved === s.model) return s;
        changed = true;
        return { ...s, model: resolved };
      });
      if (changed) {
        sessionsRef.current = next;
        setSessions(next);
      }
    } catch { /* ignore refresh failures */ }
  }, []);

  useEffect(() => {
    void syncProviderModel();
    const onSettingsChanged = () => { void syncProviderModel(); };
    window.addEventListener('minitok:settings-changed', onSettingsChanged);

    const offChunk = window.minitok.chat.onChunk(({ messageId, sessionId, delta, done }) => {
      const sid = sessionId ?? messageOwnersRef.current.get(messageId);
      if (!sid) return;
      const current = sessionsRef.current.find((s) => s.id === sid);
      if (!current || !current.messages.some((m) => m.id === messageId)) return;
      patchSession(sid, (s) => ({
        messages: s.messages.map((m) => (m.id === messageId ? { ...m, content: m.content + delta } : m)),
        thinking: delta ? false : s.thinking,
        streaming: done ? false : s.streaming,
        updatedAt: done ? Date.now() : s.updatedAt,
      }));
      if (done) messageOwnersRef.current.delete(messageId);
    });

    const offError = window.minitok.chat.onError(({ messageId, sessionId, error }) => {
      const sid = sessionId ?? messageOwnersRef.current.get(messageId);
      if (!sid) return;
      const current = sessionsRef.current.find((s) => s.id === sid);
      if (!current) return;
      messageOwnersRef.current.delete(messageId);
      const hasMessage = current.messages.some((m) => m.id === messageId);
      patchSession(sid, (s) => ({
        messages: hasMessage
          ? s.messages.map((m) => (m.id === messageId ? { ...m, content: `${m.content}\n\n⚠ ${error}` } : m))
          : [...s.messages, { id: messageId, role: 'assistant', content: `⚠ ${error}` }],
        thinking: false,
        streaming: false,
        updatedAt: Date.now(),
      }));
    });

    const offAgent = window.minitok.agent.onEvent((ev) => {
      const sid = runOwnersRef.current.get(ev.runId);
      if (!sid) return;
      const current = sessionsRef.current.find((s) => s.id === sid);
      if (!current) {
        runOwnersRef.current.delete(ev.runId);
        finishSessionActivities(sid, 'done');
        return;
      }
      if (ev.type === 'text' && ev.delta) {
        const delta = ev.delta;
        patchSession(sid, (s) => ({
          thinking: false,
          textAccum: s.textAccum + delta,
          agentBlocks: s.agentBlocks.map((b) =>
            b.id === s.activeTextId ? { ...b, text: (b.text ?? '') + delta } : b,
          ),
        }));
      } else if (ev.type === 'tool-start') {
        const toolName = ev.tool ?? 'tool';
        const activityId = startActivity(`${toolName}${ev.args && ev.args !== '{}' ? ` ${ev.args.slice(0, 60)}` : ''}`);
        let pending = pendingActivityRef.current.get(sid);
        if (!pending) {
          pending = new Map();
          pendingActivityRef.current.set(sid, pending);
        }
        const stack = pending.get(toolName) ?? [];
        stack.push(activityId);
        pending.set(toolName, stack);
        patchSession(sid, (s) => ({
          thinking: false,
          toolLabel: toolName,
          updatedAt: Date.now(),
          agentBlocks: [...s.agentBlocks, { id: uid(), type: 'tool', tool: toolName, args: ev.args, running: true }],
        }));
      } else if (ev.type === 'tool-result') {
        const toolName = ev.tool ?? 'tool';
        const pending = pendingActivityRef.current.get(sid);
        const stack = pending?.get(toolName);
        if (stack && stack.length > 0) {
          const activityId = stack.shift()!;
          if (stack.length === 0) pending!.delete(toolName);
          finishActivity(activityId, ev.ok ? 'done' : 'error');
        }
        patchSession(sid, (s) => {
          const blocks = [...s.agentBlocks];
          for (let i = blocks.length - 1; i >= 0; i--) {
            const b = blocks[i];
            if (b.type === 'tool' && b.running && b.tool === toolName) {
              blocks[i] = { ...b, running: false, ok: ev.ok, result: ev.result };
              return { toolLabel: null, thinking: true, updatedAt: Date.now(), agentBlocks: blocks };
            }
          }
          return { toolLabel: null, thinking: true, updatedAt: Date.now() };
        });
      } else if (ev.type === 'error') {
        finishSessionActivities(sid, 'error');
        runOwnersRef.current.delete(ev.runId);
        patchSession(sid, (s) => ({
          agentBlocks: s.agentBlocks.map((b) =>
            b.id === s.activeTextId ? { ...b, text: `${b.text ?? ''}\n\n⚠ ${ev.error ?? 'error'}` } : b,
          ),
          thinking: false,
          toolLabel: null,
          streaming: false,
          runId: null,
          activeTextId: null,
          textAccum: '',
          updatedAt: Date.now(),
        }));
      } else if (ev.type === 'done') {
        finishSessionActivities(sid, 'done');
        runOwnersRef.current.delete(ev.runId);
        const text = current.textAccum.trim();
        const nextHistory = text
          ? [...current.agentHistory.slice(-7), { role: 'assistant' as const, content: text }]
          : current.agentHistory;
        patchSession(sid, (s) => ({
          streaming: false,
          thinking: false,
          toolLabel: null,
          runId: null,
          activeTextId: null,
          textAccum: '',
          updatedAt: Date.now(),
          agentHistory: text
            ? [...s.agentHistory.slice(-7), { role: 'assistant' as const, content: text }]
            : s.agentHistory,
        }));
        if (text && sid === initialSessionIdRef.current) {
          void window.minitok.agentHistory.save(nextHistory).catch(() => { /* ignore */ });
        }
      }
    });

    return () => {
      window.removeEventListener('minitok:settings-changed', onSettingsChanged);
      offChunk();
      offError();
      offAgent();
    };
  }, [finishSessionActivities, patchSession, syncProviderModel]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSessionId, messages, agentBlocks]);

  const sendChatFor = useCallback(async (sid: string) => {
    const session = sessionsRef.current.find((s) => s.id === sid);
    if (!session) return;
    const parsed = session.pickedSkill
      ? { skill: session.pickedSkill, task: session.input.trim() }
      : parseSkillCommand(session.input, skills);
    const text = parsed ? parsed.task : session.input.trim();
    if (!text || session.streaming || !session.model) return;

    const chosenModel = session.model;
    const displayText = parsed?.skill ? `/${parsed.skill.id} ${text}` : text;
    const userMsg: ChatMessage = { id: uid(), role: 'user', content: displayText };
    const assistantId = uid();
    const assistantMsg: ChatMessage = { id: assistantId, role: 'assistant', content: '' };
    const history = [...session.messages, userMsg];
    const sentAttachments = session.attachments;

    messageOwnersRef.current.set(assistantId, sid);
    patchSession(sid, (cur) => ({
      messages: [...history, assistantMsg],
      input: '',
      pickedSkill: null,
      attachments: [],
      streaming: true,
      thinking: true,
      toolLabel: null,
      currentTask: text.slice(0, 60),
      title: titleFrom(cur, displayText),
      updatedAt: Date.now(),
    }));

    let system: string | undefined;
    if (parsed?.skill) {
      try {
        const detail = await window.minitok.skills.get(parsed.skill.id);
        system = `Active skill "${detail.name}":\n\n${detail.content}`;
      } catch { /* ignore skill load failure */ }
    }
    if (!sessionsRef.current.some((s) => s.id === sid)) return;

    try {
      const { messageId } = await window.minitok.chat.send({
        model: chosenModel,
        messages: history
          .filter((m) => m.content !== '')
          .map(({ role, content }) => ({
            role,
            content:
              sentAttachments.length > 0 && role === 'user' && content === displayText
                ? `${content}\n\n${sentAttachments.map((a) => `[첨부: ${a.name}]`).join('\n')}`
                : content,
          })),
        system,
        sessionId: sid,
        messageId: assistantId,
      });
      void earnSticker('chatFirstSend');
      if (!sessionsRef.current.some((s) => s.id === sid)) {
        void window.minitok.chat.stop(sid);
        return;
      }
      if (messageId !== assistantId) {
        messageOwnersRef.current.delete(assistantId);
        messageOwnersRef.current.set(messageId, sid);
        patchSession(sid, (cur) => ({
          messages: cur.messages.map((m) => (m.id === assistantId ? { ...m, id: messageId } : m)),
        }));
      }
    } catch (err) {
      if (!sessionsRef.current.some((s) => s.id === sid)) return;
      patchSession(sid, (cur) => ({
        messages: cur.messages.map((m) =>
          m.id === assistantId ? { ...m, content: `⚠ ${err instanceof Error ? err.message : String(err)}` } : m,
        ),
        thinking: false,
        streaming: false,
        updatedAt: Date.now(),
      }));
    }
  }, [patchSession, skills]);

  const sendAgentFor = useCallback(async (sid: string, override?: string) => {
    const session = sessionsRef.current.find((s) => s.id === sid);
    if (!session) return;
    const base = override ?? session.input;
    const parsed = session.pickedSkill
      ? { skill: session.pickedSkill, task: base.trim() }
      : parseSkillCommand(base, skills);
    const task = parsed ? parsed.task : base.trim();
    if (!task || session.streaming || !session.model) return;

    const chosenModel = session.model;
    const writeAllowed = session.allowWrite;
    const textBlockId = uid();
    const runId = crypto.randomUUID();
    runOwnersRef.current.set(runId, sid);
    const history = session.agentHistory.slice(-8);
    const nextHistory = [...session.agentHistory.slice(-7), { role: 'user' as const, content: task }];

    patchSession(sid, (cur) => ({
      agentBlocks: [
        ...cur.agentBlocks,
        { id: uid(), type: 'user', text: parsed?.skill ? `/${parsed.skill.id} ${task}` : task },
        { id: textBlockId, type: 'text', text: '' },
      ],
      input: '',
      pickedSkill: null,
      streaming: true,
      thinking: true,
      toolLabel: null,
      currentTask: task.slice(0, 60),
      title: titleFrom(cur, task),
      agentHistory: nextHistory,
      runId,
      activeTextId: textBlockId,
      textAccum: '',
      updatedAt: Date.now(),
    }));
    if (sid === initialSessionIdRef.current) {
      void window.minitok.agentHistory.save(nextHistory).catch(() => { /* ignore */ });
    }

    try {
      const res = await window.minitok.agent.run({
        model: chosenModel,
        task,
        history,
        allowWrite: writeAllowed,
        skillId: parsed?.skill.id,
        runId,
      });
      if (!sessionsRef.current.some((s) => s.id === sid)) {
        runOwnersRef.current.delete(res.runId);
        void window.minitok.agent.stop(res.runId);
        return;
      }
      if (res.runId !== runId) {
        runOwnersRef.current.delete(runId);
        runOwnersRef.current.set(res.runId, sid);
        patchSession(sid, (cur) => (cur.runId === runId ? { runId: res.runId } : {}));
      }
    } catch (err) {
      runOwnersRef.current.delete(runId);
      if (!sessionsRef.current.some((s) => s.id === sid)) return;
      patchSession(sid, (cur) => (cur.runId !== runId ? {} : {
        agentBlocks: cur.agentBlocks.map((b) =>
          b.id === textBlockId ? { ...b, text: `⚠ ${err instanceof Error ? err.message : String(err)}` } : b,
        ),
        thinking: false,
        streaming: false,
        runId: null,
        activeTextId: null,
        textAccum: '',
        updatedAt: Date.now(),
      }));
    }
  }, [patchSession, skills]);

  const send = useCallback(() => {
    const sid = activeSessionIdRef.current;
    const current = sessionsRef.current.find((s) => s.id === sid);
    if (!current) return;
    if (current.mode === 'agent') void sendAgentFor(sid);
    else void sendChatFor(sid);
  }, [sendAgentFor, sendChatFor]);

  const sendAgentRef = useRef(sendAgentFor);
  sendAgentRef.current = sendAgentFor;

  useEffect(() => onRunGoal((task, opts) => {
    const goalId = opts.goalId ?? null;
    if (opts.autonomous && goalId) {
      const alreadyRunning = sessionsRef.current.some(
        (s) => s.goalId === goalId && (s.streaming || s.thinking),
      );
      if (alreadyRunning) return;
    }
    const active = sessionsRef.current.find((s) => s.id === activeSessionIdRef.current);
    const canReuseActive = Boolean(!opts.autonomous && active && !active.streaming
      && active.messages.length === 0 && active.agentBlocks.length === 0);
    const activeBusy = Boolean(active && (active.streaming || active.thinking || active.input.trim().length > 0));
    const sid = canReuseActive && active
      ? active.id
      : createSession({
          mode: 'agent',
          input: '',
          goalId,
          ...(opts.title ? { title: opts.title } : {}),
          ...(opts.autonomous ? { allowWrite: true } : {}),
        }, !opts.autonomous || !activeBusy);
    const overrides: Partial<ChatSession> = { mode: 'agent', input: '', pickedSkill: null };
    if (opts.title) overrides.title = opts.title;
    if (opts.autonomous) overrides.allowWrite = true;
    patchSession(sid, overrides);
    const session = sessionsRef.current.find((s) => s.id === sid);
    if (session && !session.model) {
      const fallback = preferredModelRef.current;
      if (fallback) patchSession(sid, { model: fallback });
    }
    const ready = sessionsRef.current.find((s) => s.id === sid);
    if (!ready?.model) {
      patchSession(sid, (cur) => ({
        agentBlocks: cur.agentBlocks.length
          ? cur.agentBlocks
          : [{ id: uid(), type: 'text', text: '⚠ 모델이 설정되지 않아 작업을 시작할 수 없습니다.' }],
        updatedAt: Date.now(),
      }));
      if (opts.title) {
        void window.minitok.notifications?.show?.('Minitok', `작업 실패: ${opts.title} (모델이 설정되지 않음)`).catch(() => { /* ignore */ });
      }
      return;
    }
    void sendAgentRef.current(sid, task);
  }), [createSession, patchSession]);

  useEffect(() => {
    const off = window.minitok.goals.onAutonomousRun((ev) => {
      runGoal(ev.task, { goalId: ev.goalId, title: ev.title, autonomous: true });
    });
    void window.minitok.goals.ready().catch(() => { /* ignore */ });
    return off;
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ user?: string; reply?: string }>).detail;
      if (!detail?.user && !detail?.reply) return;
      const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const sid = activeSessionIdRef.current;
      patchSession(sid, (cur) => ({
        messages: [
          ...cur.messages,
          ...(detail.user ? [{ id: `v-${stamp}-u`, role: 'user' as const, content: detail.user }] : []),
          ...(detail.reply ? [{ id: `v-${stamp}-a`, role: 'assistant' as const, content: detail.reply }] : []),
        ],
        title: detail.user ? titleFrom(cur, detail.user) : cur.title,
        updatedAt: Date.now(),
      }));
    };
    window.addEventListener('minitok:voice-transcript', handler);
    return () => window.removeEventListener('minitok:voice-transcript', handler);
  }, [patchSession]);

  const runningCount = sessions.filter((s) => s.streaming || s.thinking).length;
  const statusKey = sessions
    .map((s) => `${s.id}\u0001${s.title}\u0001${s.currentTask}\u0001${s.streaming ? 1 : 0}\u0001${s.thinking ? 1 : 0}\u0001${s.toolLabel ?? ''}`)
    .join('\u0002');

  useEffect(() => {
    type RowPhase = 'idle' | 'thinking' | 'streaming' | 'tool';
    const phaseOf = (s: ChatSession): RowPhase =>
      s.thinking ? 'thinking' : s.streaming ? (s.toolLabel ? 'tool' : 'streaming') : 'idle';
    const rows: Array<{ id: string; title: string; phase: RowPhase; summary: string; at: number }> = [];
    for (const s of sessionsRef.current) {
      const phase = phaseOf(s);
      const summary =
        phase === 'tool' ? `${s.toolLabel} 실행 중…`
        : phase === 'streaming' ? '작성 중…'
        : phase === 'thinking' ? '생각 중…'
        : '';
      if (phase === 'idle' || !summary) continue;
      const displayTitle = s.title && s.title !== DEFAULT_SESSION_TITLE ? s.title : (s.currentTask || s.title);
      rows.push({ id: s.id, title: displayTitle, phase, summary, at: s.updatedAt });
    }
    const active = sessionsRef.current.find((s) => s.id === activeSessionIdRef.current);
    emitStatus({
      agentRunning: sessionsRef.current.some((s) => s.streaming),
      phase: active ? phaseOf(active) : 'idle',
      message: active?.toolLabel ?? undefined,
      sessions: rows,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusKey]);

  const stopSession = useCallback((sid: string) => {
    const session = sessionsRef.current.find((s) => s.id === sid);
    if (!session) return;
    if (session.mode === 'chat') void window.minitok.chat.stop(sid);
    else if (session.runId) {
      void window.minitok.agent.stop(session.runId);
      runOwnersRef.current.delete(session.runId);
    }
    finishSessionActivities(sid, 'done');
    patchSession(sid, {
      thinking: false,
      toolLabel: null,
      streaming: false,
      runId: null,
      activeTextId: null,
      textAccum: '',
      updatedAt: Date.now(),
    });
  }, [finishSessionActivities, patchSession]);

  const stop = useCallback(() => stopSession(activeSessionIdRef.current), [stopSession]);

  const slashQuery = input.startsWith('/') && !/\s/.test(input) ? input.slice(1).toLowerCase() : null;
  const filteredSkills = slashQuery === null
    ? skills
    : skills.filter((s) =>
        s.id.toLowerCase().includes(slashQuery) ||
        s.name.toLowerCase().includes(slashQuery) ||
        s.description.toLowerCase().includes(slashQuery));
  const showPicker = slashQuery !== null || pickerOpen;
  const activeIdx = Math.min(pickerIndex, Math.max(0, filteredSkills.length - 1));
  const selectSkill = (s: SkillSummary) => {
    patchSession(activeSessionIdRef.current, { pickedSkill: s, input: '' });
    setPickerOpen(false);
    setPickerIndex(0);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (showPicker) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setPickerIndex(Math.min(activeIdx + 1, Math.max(0, filteredSkills.length - 1)));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setPickerIndex(Math.max(activeIdx - 1, 0));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setPickerOpen(false);
        patchSession(activeSessionIdRef.current, { input: '' });
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const skill = filteredSkills[activeIdx];
        if (skill) selectSkill(skill);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const toggleMic = async () => {
    if (transcribing) return;
    if (recording) {
      const handle = recorderRef.current;
      recorderRef.current = null;
      setRecording(false);
      if (!handle) return;
      setTranscribing(true);
      setVoiceError('');
      try {
        const wav = await handle.stop();
        const res = await window.minitok.stt.transcribe(wav);
        const sid = recordingSessionRef.current ?? activeSessionIdRef.current;
        recordingSessionRef.current = null;
        if (res.ok && res.text) {
          patchSession(sid, (cur) => ({
            input: cur.input.trim() ? `${cur.input.trim()} ${res.text}` : res.text ?? '',
          }));
        } else {
          setVoiceError(res.error ?? 'Transcription failed');
        }
      } catch (err) {
        setVoiceError(err instanceof Error ? err.message : String(err));
      } finally {
        setTranscribing(false);
      }
      return;
    }
    try {
      const handle = await startRecording();
      recorderRef.current = handle;
      recordingSessionRef.current = activeSessionIdRef.current;
      setRecording(true);
      setVoiceError('');
    } catch (err) {
      setVoiceError(`Microphone unavailable: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const runningColor = runningCount > 0 ? 'running' : '';

  return (
    <div className="chat-panel">
      <div className={`chat-sessions-bar ${runningColor}`}>
        <div className="chat-session-tabs" role="tablist" aria-label="Chat sessions">
          {sessions.map((s) => {
            const isActive = s.id === activeSession.id;
            const isRunning = s.streaming || s.thinking;
            return (
              <div key={s.id} className={`chat-session-tab ${isActive ? 'active' : ''} ${isRunning ? 'running' : ''}`}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className="chat-session-tab-main"
                  title={s.title || DEFAULT_SESSION_TITLE}
                  onClick={() => selectSession(s.id)}
                >
                  {isRunning && <span className="chat-session-spinner" aria-hidden="true" />}
                  <span className="chat-session-tab-title">{s.title || DEFAULT_SESSION_TITLE}</span>
                </button>
                <button
                  type="button"
                  className="chat-session-tab-close"
                  title="세션 닫기"
                  aria-label={`${s.title || DEFAULT_SESSION_TITLE} 세션 닫기`}
                  onClick={() => closeSession(s.id)}
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>
        <div className="chat-sessions-actions">
          {runningCount > 0 && (
            <span className="chat-sessions-running" role="status">
              <span className="chat-sessions-running-dot" aria-hidden="true" />
              {runningCount}개 실행 중
            </span>
          )}
          <button
            type="button"
            className="chat-session-new"
            onClick={() => createSession()}
            title="새 세션"
            aria-label="새 세션"
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      <div className="chat-header">
        <div className="chat-head-left">
          <span className="chat-title">{mode === 'agent' ? 'Agent' : 'AI Chat'}</span>
          <div className="chat-mode-toggle">
            <button
              className={mode === 'chat' ? 'active' : ''}
              onClick={() => patchSession(activeSession.id, { mode: 'chat' })}
              disabled={streaming}
              title="Plain chat"
              aria-pressed={mode === 'chat'}
            >
              <MessageSquare size={12} /> Chat
            </button>
            <button
              className={mode === 'agent' ? 'active' : ''}
              onClick={() => patchSession(activeSession.id, { mode: 'agent' })}
              disabled={streaming}
              title="Autonomous agent with workspace tools"
              aria-pressed={mode === 'agent'}
            >
              <Bot size={12} /> Agent
            </button>
          </div>
        </div>
        <div className="chat-head-right">
          {mode === 'agent' && (
            <label className="agent-permission" title="Let the agent write files and run commands inside the workspace">
              <span>Allow edits &amp; commands</span>
              <input
                type="checkbox"
                checked={allowWrite}
                onChange={(e) => patchSession(activeSession.id, { allowWrite: e.target.checked })}
                disabled={streaming}
              />
            </label>
          )}
          <button
            className="chat-skills-btn"
            title="Live voice (Ctrl+Alt+V)"
            aria-label="Open live voice"
            onClick={emitLiveVoiceToggle}
          >
            <Headphones size={12} /> Voice
          </button>
          <button
            className={`chat-skills-btn ${pickerOpen ? 'active' : ''}`}
            title="Skills (type / or click)"
            aria-expanded={showPicker}
            onClick={() => { void refreshSkills(); setPickerOpen(v => !v); }}
          >
            <BookOpen size={12} /> Skills
          </button>
          <Select
            className="chat-model-select"
            value={model}
            onChange={(value) => patchSession(activeSession.id, { model: value })}
            disabled={streaming}
            aria-label="Model"
            options={
              models.length === 0
                ? [{ value: '', label: 'No provider configured' }]
                : models.map((m) => ({ value: m.name, label: m.name }))
            }
          />
        </div>
      </div>

      <div
        className="chat-messages"
        ref={scrollContainerRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        aria-label="Conversation"
      >
        {chatItems.length === 0 ? (
          <div className="chat-empty">
            {models.length === 0
              ? 'AI provider가 설정되지 않았습니다. Settings → AI Provider에서 endpoint를 추가하세요.'
              : mode === 'chat' ? '메시지를 보내 대화를 시작하세요.' : 'Agent 모드: 작업을 설명하면 파일 탐색·검색·편집·명령 실행을 스스로 수행합니다.'}
          </div>
        ) : (
          <div style={{ height: `${virtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const item = chatItems[virtualRow.index];
              return (
                <div
                  key={item.id}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${virtualRow.start}px)` }}
                >
                  {mode === 'chat' ? (
                    <div className={`chat-msg chat-msg--${(item as ChatMessage).role}`}>
                      <div className="chat-msg-role">{(item as ChatMessage).role === 'user' ? 'You' : 'AI'}</div>
                      <div className="chat-msg-content">{(item as ChatMessage).content}</div>
                    </div>
                  ) : (
                    (item as AgentBlock).type === 'tool' ? (
                      <div className={`agent-tool ${(item as AgentBlock).running ? 'running' : (item as AgentBlock).ok ? 'ok' : 'fail'}`}>
                        <div className="agent-tool-head">
                          <Wrench size={12} />
                          <span className="agent-tool-name">{(item as AgentBlock).tool}</span>
                          <span className="agent-tool-status">{(item as AgentBlock).running ? 'running…' : (item as AgentBlock).ok ? 'done' : 'failed'}</span>
                        </div>
                        {(item as AgentBlock).args && (item as AgentBlock).args !== '{}' && <div className="agent-tool-args">{(item as AgentBlock).args}</div>}
                        {(item as AgentBlock).result && <pre className="agent-tool-result">{(item as AgentBlock).result}</pre>}
                      </div>
                    ) : (
                      <div className={`chat-msg chat-msg--${(item as AgentBlock).type === 'user' ? 'user' : 'assistant'}`}>
                        <div className="chat-msg-role">{(item as AgentBlock).type === 'user' ? 'You' : 'Agent'}</div>
                        <div className="chat-msg-content">
                          {(item as AgentBlock).text}
                        </div>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
        {thinking && (
          <div className="chat-thinking" role="status" aria-live="polite">
            <span className="chat-thinking-dots" aria-hidden="true"><i /><i /><i /></span>
            <span>생각 중…</span>
          </div>
        )}
      </div>

      <div className="chat-input-wrap">
        {pickedSkill && (
          <div className="chat-skill-chip-row">
            <span className="chat-skill-chip">
              /{pickedSkill.id}
              <button
                onClick={() => patchSession(activeSession.id, { pickedSkill: null })}
                title="Remove skill"
                aria-label={`Remove skill ${pickedSkill.id}`}
              >
                <X size={12} />
              </button>
            </span>
          </div>
        )}
        {showPicker && (
          <div className="skill-picker">
            <div className="skill-picker-head">
              <span>Skills</span>
              <button
                onClick={() => { void window.minitok.skills.openFolder().then(() => refreshSkills()); }}
                title="Open user skills folder"
              >
                Open folder
              </button>
            </div>
            <div className="skill-picker-list">
              {filteredSkills.map((s, i) => (
                <button
                  key={`${s.scope}:${s.id}`}
                  className={`skill-picker-item ${i === activeIdx ? 'active' : ''}`}
                  onMouseEnter={() => setPickerIndex(i)}
                  onClick={() => selectSkill(s)}
                >
                  <span className="skill-picker-name">/{s.id}</span>
                  <span className="skill-picker-desc">{s.description || s.name}</span>
                  <span className={`skill-scope ${s.scope}`}>{s.scope}</span>
                </button>
              ))}
              {filteredSkills.length === 0 && (
                <div className="skill-picker-empty">
                  No skills found. Add a folder with SKILL.md under .minitok/skills or the user skills folder.
                </div>
              )}
            </div>
          </div>
        )}
        {(recording || voiceError) && (
          <div className="voice-status">{recording ? 'Recording… click the mic to stop' : voiceError}</div>
        )}
        {attachments.length > 0 && (
          <div className="chat-attachment-strip">
            {attachments.map((a, i) => (
              <div key={`${a.path}-${i}`} className="chat-attachment-thumb">
                <img src={a.dataUrl} alt={a.name} />
                <button
                  type="button"
                  className="chat-attachment-remove"
                  onClick={() => patchSession(activeSession.id, (cur) => ({
                    attachments: cur.attachments.filter((_, j) => j !== i),
                  }))}
                  aria-label={`Remove ${a.name}`}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="chat-input-area">
          <button
            className="chat-attach-btn"
            onClick={async () => {
              try {
                const files = await window.minitok.chatAttachment.pick();
                if (files.length > 0) {
                  patchSession(activeSessionIdRef.current, (cur) => ({
                    attachments: [...cur.attachments, ...(files as ChatAttachment[])],
                  }));
                }
              } catch { /* ignore */ }
            }}
            title="이미지 첨부"
            aria-label="Attach image"
          >
            <Paperclip size={18} />
          </button>
          <button
            className={`chat-mic ${recording ? 'recording' : ''}`}
            onClick={() => void toggleMic()}
            disabled={transcribing}
            title={recording ? 'Stop and transcribe' : 'Record voice input'}
            aria-label={recording ? 'Stop recording' : 'Start voice input'}
          >
            {transcribing ? <Loader2 size={18} className="spin" /> : <Mic size={18} />}
          </button>
          <textarea
            className="chat-input"
            value={input}
            onChange={(e) => patchSession(activeSession.id, { input: e.target.value })}
            onKeyDown={handleKeyDown}
            aria-label="Message input"
            aria-keyshortcuts="Enter"
            placeholder={
              models.length === 0
                ? 'AI provider 미설정 — Settings에서 endpoint 추가 후 사용하세요'
                : mode === 'agent'
                  ? '작업 지시… (예: "package.json 읽고 description 수정해줘")'
                  : '메시지 입력… (Enter 전송, Shift+Enter 줄바꿈)'
            }
            rows={3}
            disabled={models.length === 0}
          />
          {streaming ? (
            <button className="chat-btn chat-btn--stop" onClick={stop}>
              <Square size={12} /> Stop
            </button>
          ) : (
            <button className="chat-btn chat-btn--send" onClick={send} disabled={!input.trim() || !model}>
              <Send size={12} /> {mode === 'agent' ? 'Run' : 'Send'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}


