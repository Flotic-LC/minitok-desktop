import { useCallback, useEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Send, Square, Bot, MessageSquare, Wrench, BookOpen, X, Mic, Loader2, Headphones, Paperclip } from 'lucide-react';
import { startRecording, RecordingHandle } from '../../lib/recorder';
import { onRunGoal } from '../../lib/goalBus';
import { emitStatus } from '../../lib/statusBus';
import { startActivity, finishActivity, finishAllRunning } from '../../lib/activityBus';
import { emitLiveVoiceToggle } from '../../lib/liveVoice';
import { earnSticker } from '../../lib/stickers';
import { Select } from '../ui/Select';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

type Mode = 'chat' | 'agent';

interface AgentBlock {
  id: string;
  type: 'user' | 'text' | 'tool';
  text?: string;
  tool?: string;
  args?: string;
  result?: string;
  ok?: boolean;
  running?: boolean;
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function parseSkillCommand(text: string, skills: SkillSummary[]): { skill: SkillSummary; task: string } | null {
  const match = /^\/([A-Za-z0-9_-]+)\s+([\s\S]+)$/.exec(text);
  if (!match) return null;
  const skill = skills.find(s => s.id.toLowerCase() === match[1].toLowerCase());
  return skill ? { skill, task: match[2].trim() } : null;
}

export function ChatPanel() {
  const [mode, setMode] = useState<Mode>('agent');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [agentBlocks, setAgentBlocks] = useState<AgentBlock[]>([]);
  const [input, setInput] = useState('');
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [model, setModel] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [toolLabel, setToolLabel] = useState<string | null>(null);
  const [currentTask, setCurrentTask] = useState<string>('');
  const [allowWrite, setAllowWrite] = useState(false);
  const sessionIdRef = useRef(`chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const bottomRef = useRef<HTMLDivElement>(null);
  const runIdRef = useRef<string | null>(null);
  const textAccumRef = useRef('');
  const activeTextIdRef = useRef<string | null>(null);
  const agentHistoryRef = useRef<AgentHistoryMessage[]>([]);
  const pendingActivityRef = useRef<Map<string, string[]>>(new Map());
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [pickedSkill, setPickedSkill] = useState<SkillSummary | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerIndex, setPickerIndex] = useState(0);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [attachments, setAttachments] = useState<Array<{ path: string; dataUrl: string; name: string }>>([]);
  const recorderRef = useRef<RecordingHandle | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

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
  }, [chatItems.length, streaming]);

  useEffect(() => () => { recorderRef.current?.cancel(); }, []);

  useEffect(() => {
    void window.minitok.agentHistory.get()
      .then((h) => { agentHistoryRef.current = h; })
      .catch(() => { /* keep empty history */ });
  }, []);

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
      if (ms.length === 0) {
        setModel('');
        return;
      }
      const active = st.inference?.providers?.[st.inference.activeProviderId];
      const preferred =
        active?.defaultModel && ms.some(m => m.name === active.defaultModel)
          ? active.defaultModel
          : st.defaultModel && ms.some(m => m.name === st.defaultModel)
            ? st.defaultModel
            : ms[0].name;
      setModel(prev => {
        // Keep an explicit user choice only while it still exists on the active provider.
        if (prev && ms.some(m => m.name === prev)) {
          if (active?.defaultModel && prev === active.defaultModel) return prev;
          if (!active?.defaultModel) return prev;
          // Active provider default changed → follow settings.
          if (prev !== preferred && active.defaultModel) return preferred;
          return prev;
        }
        return preferred;
      });
    } catch { /* ignore refresh failures */ }
  }, []);

  useEffect(() => {
    void syncProviderModel();

    const onSettingsChanged = () => { void syncProviderModel(); };
    window.addEventListener('minitok:settings-changed', onSettingsChanged);

    const offChunk = window.minitok.chat.onChunk(({ messageId, delta, done }) => {
      setMessages(prev => prev.map(m =>
        m.id === messageId ? { ...m, content: m.content + delta } : m
      ));
      if (delta) setThinking(false);
      if (done) setStreaming(false);
    });

    const offError = window.minitok.chat.onError(({ messageId, error }) => {
      setMessages(prev => prev.map(m =>
        m.id === messageId ? { ...m, content: `${m.content}\n\n⚠ ${error}` } : m
      ));
      setThinking(false);
      setStreaming(false);
    });

    const offAgent = window.minitok.agent.onEvent((ev) => {
      if (!runIdRef.current || ev.runId !== runIdRef.current) return;
      if (ev.type === 'text' && ev.delta) {
        setThinking(false);
        textAccumRef.current += ev.delta;
        const id = activeTextIdRef.current;
        setAgentBlocks(prev => prev.map(b => (b.id === id ? { ...b, text: (b.text ?? '') + ev.delta } : b)));
      } else if (ev.type === 'tool-start') {
        const toolName = ev.tool ?? 'tool';
        const aid = startActivity(`${toolName}${ev.args && ev.args !== '{}' ? ` ${ev.args.slice(0, 60)}` : ''}`);
        const stack = pendingActivityRef.current.get(toolName) ?? [];
        stack.push(aid);
        pendingActivityRef.current.set(toolName, stack);
        setThinking(false);
        setToolLabel(toolName);
        setAgentBlocks(prev => [...prev, { id: uid(), type: 'tool', tool: toolName, args: ev.args, running: true }]);
      } else if (ev.type === 'tool-result') {
        setToolLabel(null);
        setThinking(true);
        const toolName = ev.tool ?? 'tool';
        const stack = pendingActivityRef.current.get(toolName);
        if (stack && stack.length > 0) {
          const aid = stack.shift()!;
          if (stack.length === 0) pendingActivityRef.current.delete(toolName);
          finishActivity(aid, ev.ok ? 'done' : 'error');
        }
        setAgentBlocks(prev => {
          for (let i = prev.length - 1; i >= 0; i--) {
            const b = prev[i];
            if (b.type === 'tool' && b.running && b.tool === toolName) {
              const next = [...prev];
              next[i] = { ...b, running: false, ok: ev.ok, result: ev.result };
              return next;
            }
          }
          return prev;
        });
      } else if (ev.type === 'error') {
        const id = activeTextIdRef.current;
        setAgentBlocks(prev => prev.map(b =>
          b.id === id ? { ...b, text: `${b.text ?? ''}\n\n⚠ ${ev.error ?? 'error'}` } : b
        ));
        finishAllRunning('error');
        pendingActivityRef.current.clear();
        setThinking(false);
        setToolLabel(null);
        setStreaming(false);
      } else if (ev.type === 'done') {
        setStreaming(false);
        setThinking(false);
        setToolLabel(null);
        finishAllRunning('done');
        pendingActivityRef.current.clear();
        const text = textAccumRef.current.trim();
        if (text) {
          agentHistoryRef.current = [...agentHistoryRef.current.slice(-7), { role: 'assistant', content: text }];
          void window.minitok.agentHistory.save(agentHistoryRef.current).catch(() => { /* ignore */ });
        }
        textAccumRef.current = '';
      }
    });

    return () => {
      window.removeEventListener('minitok:settings-changed', onSettingsChanged);
      offChunk();
      offError();
      offAgent();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, agentBlocks]);

  const sendChat = useCallback(async () => {
    const parsed = pickedSkill ? { skill: pickedSkill, task: input.trim() } : parseSkillCommand(input, skills);
    const text = parsed ? parsed.task : input.trim();
    if (!text || streaming || !model) return;

    setCurrentTask(text.slice(0, 60));
    const displayText = parsed?.skill ? `/${parsed.skill.id} ${text}` : text;
    const userMsg: ChatMessage = { id: uid(), role: 'user', content: displayText };
    const assistantId = uid();
    const assistantMsg: ChatMessage = { id: assistantId, role: 'assistant', content: '' };
    const history = [...messages, userMsg];

    let system: string | undefined;
    if (parsed?.skill) {
      try {
        const detail = await window.minitok.skills.get(parsed.skill.id);
        system = `Active skill "${detail.name}":\n\n${detail.content}`;
      } catch { /* ignore skill load failure */ }
    }

    setMessages([...history, assistantMsg]);
    setInput('');
    setPickedSkill(null);
    setStreaming(true);
    setThinking(true);
    const sentAttachments = attachments;
    setAttachments([]);

    try {
      const { messageId } = await window.minitok.chat.send({
        model,
        messages: history.filter(m => m.content !== '').map(({ role, content }) => ({
          role,
          content: sentAttachments.length > 0 && role === 'user' && content === displayText
            ? `${content}\n\n${sentAttachments.map((a) => `[첨부: ${a.name}]`).join('\n')}`
            : content,
        })),
        system,
      });
      void earnSticker('chatFirstSend');
      if (messageId !== assistantId) {
        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, id: messageId } : m));
      }
    } catch (err) {
      setMessages(prev => prev.map(m =>
        m.id === assistantId
          ? { ...m, content: `⚠ ${err instanceof Error ? err.message : String(err)}` }
          : m
      ));
      setThinking(false);
      setStreaming(false);
    }
  }, [input, streaming, model, messages, pickedSkill, skills, attachments]);

  const sendAgent = useCallback(async (override?: string) => {
    const base = override ?? input;
    const parsed = pickedSkill ? { skill: pickedSkill, task: base.trim() } : parseSkillCommand(base, skills);
    const task = parsed ? parsed.task : base.trim();
    if (!task || streaming || !model) return;

    setCurrentTask(task.slice(0, 60));
    const history = agentHistoryRef.current.slice(-8);
    agentHistoryRef.current = [...agentHistoryRef.current.slice(-7), { role: 'user', content: task }];
    void window.minitok.agentHistory.save(agentHistoryRef.current).catch(() => { /* ignore */ });

    const textBlockId = uid();
    textAccumRef.current = '';
    activeTextIdRef.current = textBlockId;
    setAgentBlocks(prev => [
      ...prev,
      { id: uid(), type: 'user', text: parsed?.skill ? `/${parsed.skill.id} ${task}` : task },
      { id: textBlockId, type: 'text', text: '' },
    ]);
    setInput('');
    setPickedSkill(null);
    setStreaming(true);
    setThinking(true);

    try {
      const { runId } = await window.minitok.agent.run({
        model,
        task,
        history,
        allowWrite,
        skillId: parsed?.skill.id,
      });
      runIdRef.current = runId;
    } catch (err) {
      setAgentBlocks(prev => prev.map(b =>
        b.id === textBlockId ? { ...b, text: `⚠ ${err instanceof Error ? err.message : String(err)}` } : b
      ));
      setThinking(false);
      setStreaming(false);
    }
  }, [input, streaming, model, allowWrite, pickedSkill, skills]);

  const send = useCallback(() => {
    if (mode === 'agent') void sendAgent();
    else void sendChat();
  }, [mode, sendAgent, sendChat]);

  const sendAgentRef = useRef(sendAgent);
  sendAgentRef.current = sendAgent;

  useEffect(() => onRunGoal((task) => {
    setMode('agent');
    setInput(task);
    setPickedSkill(null);
    void sendAgentRef.current(task);
  }), []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ user?: string; reply?: string }>).detail;
      if (!detail?.user && !detail?.reply) return;
      const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setMessages(prev => [
        ...prev,
        ...(detail.user ? [{ id: `v-${stamp}-u`, role: 'user' as const, content: detail.user }] : []),
        ...(detail.reply ? [{ id: `v-${stamp}-a`, role: 'assistant' as const, content: detail.reply }] : []),
      ]);
    };
    window.addEventListener('minitok:voice-transcript', handler);
    return () => window.removeEventListener('minitok:voice-transcript', handler);
  }, []);

  useEffect(() => {
    const phase = thinking ? 'thinking' : streaming ? (toolLabel ? 'tool' : 'streaming') : 'idle';
    const summary =
      phase === 'tool' ? `${toolLabel} 실행 중…`
      : phase === 'streaming' ? '작성 중…'
      : phase === 'thinking' ? '생각 중…'
      : '';
    emitStatus({
      agentRunning: streaming,
      phase,
      message: toolLabel ?? undefined,
      sessions: currentTask ? [{
        id: sessionIdRef.current,
        title: currentTask,
        phase,
        summary,
        at: Date.now(),
      }] : [],
    });
  }, [streaming, thinking, toolLabel, currentTask]);

  const stop = useCallback(() => {
    if (mode === 'chat') void window.minitok.chat.stop();
    else if (runIdRef.current) void window.minitok.agent.stop(runIdRef.current);
    finishAllRunning('done');
    pendingActivityRef.current.clear();
    setThinking(false);
    setToolLabel(null);
    setStreaming(false);
  }, [mode]);

  const slashQuery = input.startsWith('/') && !/\s/.test(input) ? input.slice(1).toLowerCase() : null;
  const filteredSkills = slashQuery === null
    ? skills
    : skills.filter(s =>
        s.id.toLowerCase().includes(slashQuery) ||
        s.name.toLowerCase().includes(slashQuery) ||
        s.description.toLowerCase().includes(slashQuery));
  const showPicker = slashQuery !== null || pickerOpen;
  const activeIdx = Math.min(pickerIndex, Math.max(0, filteredSkills.length - 1));
  const selectSkill = (s: SkillSummary) => {
    setPickedSkill(s);
    setPickerOpen(false);
    setInput('');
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
        setInput('');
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
        if (res.ok && res.text) {
          setInput(prev => (prev.trim() ? `${prev.trim()} ${res.text}` : res.text ?? ''));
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
      setRecording(true);
      setVoiceError('');
    } catch (err) {
      setVoiceError(`Microphone unavailable: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <div className="chat-head-left">
          <span className="chat-title">{mode === 'agent' ? 'Agent' : 'AI Chat'}</span>
          <div className="chat-mode-toggle">
            <button
              className={mode === 'chat' ? 'active' : ''}
              onClick={() => setMode('chat')}
              disabled={streaming}
              title="Plain chat"
              aria-pressed={mode === 'chat'}
            >
              <MessageSquare size={12} /> Chat
            </button>
            <button
              className={mode === 'agent' ? 'active' : ''}
              onClick={() => setMode('agent')}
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
                onChange={(e) => setAllowWrite(e.target.checked)}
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
            onChange={setModel}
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
              <button onClick={() => setPickedSkill(null)} title="Remove skill" aria-label={`Remove skill ${pickedSkill.id}`}><X size={12} /></button>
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
                onClick={() => setAttachments(prev => prev.filter((_, j) => j !== i))}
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
              if (files.length > 0) setAttachments(prev => [...prev, ...files]);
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
          onChange={(e) => setInput(e.target.value)}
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
