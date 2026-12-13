import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { Button } from './ui/Button';
import { Input } from './ui/Input';

interface Message {
  id: string;
  sessionId: string;
  author: string;
  role: 'agent' | 'user' | 'moderator';
  body: string;
  replyTo?: string;
  reactions?: Record<string, number>;
  createdAt: number;
}

interface SessionInfo {
  id: string;
  topic: string;
  state: string;
  participants: string[];
}

const roleColors = {
  agent: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  user: 'bg-green-500/20 text-green-400 border-green-500/30',
  moderator: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
};

const roleBadge = {
  agent: 'bg-blue-500',
  user: 'bg-green-500',
  moderator: 'bg-purple-500',
};

export function DiscussionRoom() {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void window.minitok?.discussions?.list?.().then((threads) => {
      setSessions(
        threads.map((t: Record<string, unknown>) => ({
          id: String(t.id ?? ''),
          topic: String(t.title ?? ''),
          state: String(t.status ?? 'open'),
          participants: [String(t.author ?? 'you')],
        })),
      );
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeSession) return;
    void window.minitok?.discussions?.get?.(activeSession).then((data) => {
      if (data && Array.isArray((data as Record<string, unknown>).messages)) {
        setMessages((data as Record<string, unknown>).messages as Message[]);
      }
    }).catch(() => {});
  }, [activeSession]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = useCallback(async () => {
    if (!activeSession || !inputText.trim()) return;
    const result = await window.minitok?.discussions?.addMessage?.(activeSession, {
      author: 'you',
      body: inputText.trim(),
    }).catch(() => null);
    if (result) {
      setMessages((prev) => [...prev, result as Message]);
      setInputText('');
      setReplyTo(null);
    }
  }, [activeSession, inputText]);

  const handleCreate = useCallback(async () => {
    const topic = prompt('Enter discussion topic:');
    if (!topic) return;
    const thread = await window.minitok?.discussions?.create?.({ title: topic, author: 'you' }).catch(() => null);
    if (thread) {
      setSessions((prev) => [
        { id: String((thread as Record<string, unknown>).id), topic, state: 'open', participants: ['you'] },
        ...prev,
      ]);
      setActiveSession(String((thread as Record<string, unknown>).id));
    }
  }, []);

  return (
    <div className="flex h-full gap-4">
      <div className="w-64 flex-shrink-0 border-r border-separator p-3">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">Discussions</h3>
          <Button variant="ghost" size="sm" onClick={handleCreate}>+</Button>
        </div>
        <div className="space-y-1">
          {sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => setActiveSession(s.id)}
              className={cn(
                'w-full truncate rounded-md px-3 py-2 text-left text-xs transition-colors',
                activeSession === s.id
                  ? 'bg-accent/20 text-accent'
                  : 'text-text-secondary hover:bg-bg-elevated',
              )}
            >
              {s.topic || '(untitled)'}
            </button>
          ))}
          {sessions.length === 0 && (
            <p className="px-3 py-4 text-center text-xs text-text-tertiary">No discussions yet</p>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col">
        {activeSession ? (
          <>
            <div className="border-b border-separator px-4 py-3">
              <h3 className="text-sm font-semibold text-text-primary">
                {sessions.find((s) => s.id === activeSession)?.topic || 'Discussion'}
              </h3>
              <div className="mt-1 flex gap-2">
                {sessions.find((s) => s.id === activeSession)?.participants.map((p) => (
                  <span key={p} className="inline-flex items-center gap-1 rounded-full bg-bg-elevated px-2 py-0.5 text-[10px] text-text-secondary">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                    {p}
                  </span>
                ))}
              </div>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-auto p-4 space-y-3">
              <AnimatePresence initial={false}>
                {messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className={cn(
                      'group relative max-w-[85%] rounded-lg border px-3 py-2',
                      msg.role === 'user' ? 'ml-auto' : '',
                      roleColors[msg.role] ?? roleColors.agent,
                    )}
                    onClick={() => setReplyTo(msg.id)}
                  >
                    <div className="mb-1 flex items-center gap-2">
                      <span className={cn('h-2 w-2 rounded-full', roleBadge[msg.role])} />
                      <span className="text-[10px] font-medium uppercase tracking-wide opacity-70">
                        {msg.author}
                      </span>
                      <span className="text-[10px] opacity-50">
                        {new Date(msg.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    {msg.replyTo && (
                      <div className="mb-1 border-l-2 border-current pl-2 text-[10px] opacity-60">
                        ↩ replying to {messages.find((m) => m.id === msg.replyTo)?.author ?? '...'}
                      </div>
                    )}
                    <p className="text-sm whitespace-pre-wrap">{msg.body}</p>
                    {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                      <div className="mt-1 flex gap-1">
                        {Object.entries(msg.reactions).map(([emoji, count]) => (
                          <span key={emoji} className="rounded bg-black/20 px-1 text-[10px]">
                            {emoji} {count}
                          </span>
                        ))}
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            <div className="border-t border-separator p-3">
              {replyTo && (
                <div className="mb-2 flex items-center gap-2 text-xs text-text-secondary">
                  <span>↩ Replying to {messages.find((m) => m.id === replyTo)?.author}</span>
                  <Button variant="ghost" size="sm" onClick={() => setReplyTo(null)}>✕</Button>
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  placeholder="Type a message..."
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSend(); } }}
                  className="flex-1"
                />
                <Button variant="primary" size="sm" onClick={() => void handleSend()}>Send</Button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-text-tertiary">
            Select or create a discussion
          </div>
        )}
      </div>
    </div>
  );
}
