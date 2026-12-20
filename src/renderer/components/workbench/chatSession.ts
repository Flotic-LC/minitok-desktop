export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export type Mode = 'chat' | 'agent';

export interface AgentBlock {
  id: string;
  type: 'user' | 'text' | 'tool';
  text?: string;
  tool?: string;
  args?: string;
  result?: string;
  ok?: boolean;
  running?: boolean;
}

export interface ChatAttachment {
  path: string;
  dataUrl: string;
  name: string;
}

export interface ChatSession {
  id: string;
  title: string;
  mode: Mode;
  messages: ChatMessage[];
  agentBlocks: AgentBlock[];
  input: string;
  model: string;
  streaming: boolean;
  thinking: boolean;
  toolLabel: string | null;
  currentTask: string;
  allowWrite: boolean;
  pickedSkill: SkillSummary | null;
  attachments: ChatAttachment[];
  agentHistory: AgentHistoryMessage[];
  runId: string | null;
  goalId: string | null;
  activeTextId: string | null;
  textAccum: string;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_SESSION_TITLE = '새 세션';

export const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const newSessionId = () => `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export function makeSession(id: string, overrides: Partial<ChatSession> = {}): ChatSession {
  const now = Date.now();
  return {
    id,
    title: DEFAULT_SESSION_TITLE,
    mode: 'agent',
    messages: [],
    agentBlocks: [],
    input: '',
    model: '',
    streaming: false,
    thinking: false,
    toolLabel: null,
    currentTask: '',
    allowWrite: false,
    pickedSkill: null,
    attachments: [],
    agentHistory: [],
    runId: null,
    goalId: null,
    activeTextId: null,
    textAccum: '',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function titleFrom(cur: ChatSession, text: string): string {
  if (cur.title && cur.title !== DEFAULT_SESSION_TITLE) return cur.title;
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 42);
  return clean || DEFAULT_SESSION_TITLE;
}

export function parseSkillCommand(text: string, skills: SkillSummary[]): { skill: SkillSummary; task: string } | null {
  const match = /^\/([A-Za-z0-9_-]+)\s+([\s\S]+)$/.exec(text);
  if (!match) return null;
  const skill = skills.find(s => s.id.toLowerCase() === match[1].toLowerCase());
  return skill ? { skill, task: match[2].trim() } : null;
}
