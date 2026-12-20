export interface ChatMessage {
  id: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface ChatStreamChunk {
  messageId: string;
  sessionId?: string;
  delta: string;
  done: boolean;
}

export interface ChatRequest {
  model: string;
  messages: Pick<ChatMessage, 'role' | 'content'>[];
  system?: string;
  sessionId?: string;
  messageId?: string;
}

export interface ModelInfo {
  name: string;
  size: number;
  modified_at: string;
}

export interface McpServerConfig {
  id: string;
  label: string;
  command?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}

export interface McpToolDef {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface AgentHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AgentRunRequest {
  model: string;
  task: string;
  history?: AgentHistoryMessage[];
  allowWrite?: boolean;
  maxRounds?: number;
  skillId?: string;
  discussionId?: string;
  runId?: string;
}

export type SkillScope = 'user' | 'workspace';

export interface SkillSummary {
  id: string;
  name: string;
  description: string;
  path: string;
  dir: string;
  scope: SkillScope;
}

export interface SkillReference {
  path: string;
  size: number;
}

export interface SkillDetail extends SkillSummary {
  content: string;
  references: SkillReference[];
}

export interface AgentToolEvent {
  runId: string;
  type: 'text' | 'tool-start' | 'tool-result' | 'done' | 'error';
  delta?: string;
  tool?: string;
  args?: string;
  result?: string;
  ok?: boolean;
  round?: number;
  error?: string;
}

export interface AgentToolResult {
  ok: boolean;
  output: string;
}

export interface GitFileEntry {
  path: string;
  status: string;
  staged: boolean;
}

export interface GitStatus {
  isRepo: boolean;
  branch: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  files: GitFileEntry[];
}

export interface GitBranch {
  name: string;
  current: boolean;
}

export interface GitDiffResult {
  ok: boolean;
  text: string;
}

export interface GitCommandResult {
  ok: boolean;
  output: string;
}

export interface GitCommitMessageResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export interface CheckpointEntry {
  id: string;
  sha: string;
  label: string;
  createdAt: number;
}

export interface WorktreeEntry {
  path: string;
  branch: string | null;
  head: string;
  current: boolean;
}

export interface WorktreeCreateResult extends GitCommandResult {
  path?: string;
}

export type HookEvent = 'agent-start' | 'tool-before' | 'tool-after' | 'agent-end';

export interface HookConfig {
  id: string;
  name: string;
  event: HookEvent;
  command: string;
  enabled: boolean;
  timeoutMs: number;
}

export interface HookRunResult {
  id: string;
  name: string;
  event: HookEvent;
  ok: boolean;
  code: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

export interface HookRunSummary {
  blocked: boolean;
  results: HookRunResult[];
}

export type DocKind = 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'image';

export interface DocReadResult {
  path: string;
  name: string;
  kind: DocKind;
  size: number;
  data: ArrayBuffer;
}

export type HunkAction = 'stage' | 'unstage' | 'revert';

export interface DiffHunk {
  index: number;
  header: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[];
}

export interface SttResult {
  ok: boolean;
  text?: string;
  error?: string;
}

export type GoalStatus = 'active' | 'done' | 'paused';

export interface Goal {
  id: string;
  title: string;
  description: string;
  status: GoalStatus;
  createdAt: number;
  updatedAt: number;
  runs: number;
  lastRunAt: number | null;
  schedule?: string;
}

export type IssueStatus = 'open' | 'closed';
export type IssuePriority = 'low' | 'normal' | 'high';

export interface Issue {
  id: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  labels: string[];
  createdAt: number;
  updatedAt: number;
  closedAt: number | null;
}

export type PluginSource = 'user' | 'workspace' | 'registered';

export interface PluginCommand {
  name: string;
  command: string;
  description?: string;
}

export interface PluginMcpServer {
  id: string;
  label?: string;
  command: string;
  args?: string[];
}

export interface PluginHookSpec {
  name: string;
  event: HookEvent;
  command: string;
  enabled?: boolean;
  timeoutMs?: number;
}

export interface PluginSummary {
  id: string;
  name: string;
  version: string;
  description: string;
  dir: string;
  source: PluginSource;
  enabled: boolean;
  skillsDirs: string[];
  hooks: PluginHookSpec[];
  mcpServers: PluginMcpServer[];
  commands: PluginCommand[];
}

export interface PluginCommandResult {
  ok: boolean;
  output: string;
}

export interface ArchiveEntry {
  id: string;
  label: string;
  root: string;
  createdAt: number;
  size: number;
  fileCount: number;
}

export interface ArchiveRestoreResult {
  ok: boolean;
  restored: number;
  output: string;
}

export interface MobileStatus {
  running: boolean;
  port: number;
  token: string;
  urls: string[];
  startedAt: number | null;
}

export interface DiscussionMessage {
  id: string;
  threadId: string;
  author: string;
  body: string;
  createdAt: number;
}

export interface DiscussionThread {
  id: string;
  title: string;
  author: string;
  status: 'open' | 'closed';
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

export interface DiscussionThreadDetail extends DiscussionThread {
  messages: DiscussionMessage[];
}
