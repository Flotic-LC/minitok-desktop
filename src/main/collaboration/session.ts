import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';

export type SessionState = 'idle' | 'discussing' | 'voting' | 'resolved';

export interface DiscussionSessionMessage {
  id: string;
  sessionId: string;
  author: string;
  role: 'agent' | 'user' | 'moderator';
  body: string;
  replyTo?: string;
  reactions?: Record<string, number>;
  createdAt: number;
}

export interface DiscussionSession {
  id: string;
  topic: string;
  state: SessionState;
  participants: string[];
  messages: DiscussionSessionMessage[];
  createdAt: number;
  updatedAt: number;
}

export class CollaborationSessionManager extends EventEmitter {
  private sessions = new Map<string, DiscussionSession>();

  create(topic: string, participants: string[]): DiscussionSession {
    const id = crypto.randomUUID();
    const now = Date.now();
    const session: DiscussionSession = {
      id,
      topic,
      state: 'idle',
      participants,
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    this.sessions.set(id, session);
    this.emit('session-created', session);
    return session;
  }

  get(id: string): DiscussionSession | null {
    return this.sessions.get(id) ?? null;
  }

  list(): DiscussionSession[] {
    return [...this.sessions.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  addMessage(
    sessionId: string,
    input: { author: string; role: 'agent' | 'user' | 'moderator'; body: string; replyTo?: string },
  ): DiscussionSessionMessage | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    const msg: DiscussionSessionMessage = {
      id: crypto.randomUUID(),
      sessionId,
      author: input.author,
      role: input.role,
      body: input.body.slice(0, 16000),
      replyTo: input.replyTo,
      reactions: {},
      createdAt: Date.now(),
    };
    session.messages.push(msg);
    session.updatedAt = msg.createdAt;
    if (session.state === 'idle') {
      session.state = 'discussing';
    }
    this.emit('message-added', { sessionId, message: msg });
    return msg;
  }

  setState(id: string, state: SessionState): boolean {
    const session = this.sessions.get(id);
    if (!session) return false;
    session.state = state;
    session.updatedAt = Date.now();
    this.emit('state-changed', { sessionId: id, state });
    return true;
  }

  addReaction(sessionId: string, messageId: string, reaction: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    const msg = session.messages.find((m) => m.id === messageId);
    if (!msg) return false;
    if (!msg.reactions) msg.reactions = {};
    msg.reactions[reaction] = (msg.reactions[reaction] ?? 0) + 1;
    this.emit('reaction-added', { sessionId, messageId, reaction });
    return true;
  }

  remove(id: string): boolean {
    if (!this.sessions.has(id)) return false;
    this.sessions.delete(id);
    this.emit('session-removed', { sessionId: id });
    return true;
  }
}
