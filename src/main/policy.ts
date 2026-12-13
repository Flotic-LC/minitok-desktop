export type RiskLevel = 'safe' | 'guarded' | 'critical';

export interface PolicyDecision {
  level: RiskLevel;
  reason: string;
}

const CRITICAL_TOOLS = new Set(['run_command']);
const GUARDED_TOOLS = new Set(['write_file', 'delegate_task', 'delegate_team']);

const CRITICAL_CMD_PATTERNS = [
  /\bgit\s+push\b/i,
  /\bgit\s+reset\s+--hard\b/i,
  /\brm\s+(-[a-zA-Z]*r|--recursive)\b/,
  /\bformat\b/i,
  /\bdel\s+\/\s*[/qs]/i,
  /\bshutdown\b/i,
  /\breboot\b/i,
  /\bnpm\s+publish\b/i,
  /\bdocker\s+(rm|rmi|system\s+prune)\b/i,
];

const GUARDED_CMD_PATTERNS = [
  /\bgit\s+(commit|merge|rebase|checkout)\b/i,
  /\bnpm\s+(install|uninstall|update)\b/i,
  /\bmkdir\b/i,
  /\bmv\b/i,
  /\bcp\s+-r\b/i,
];

export function classifyTool(tool: string, args: Record<string, unknown>): PolicyDecision {
  if (tool === 'run_command') {
    const cmd = typeof args.command === 'string' ? args.command : '';
    for (const pat of CRITICAL_CMD_PATTERNS) {
      if (pat.test(cmd)) return { level: 'critical', reason: `Destructive command matches ${pat.source}` };
    }
    for (const pat of GUARDED_CMD_PATTERNS) {
      if (pat.test(cmd)) return { level: 'guarded', reason: `Mutating command matches ${pat.source}` };
    }
    return { level: 'guarded', reason: 'Shell command execution' };
  }

  if (CRITICAL_TOOLS.has(tool)) return { level: 'critical', reason: `Critical tool: ${tool}` };
  if (GUARDED_TOOLS.has(tool)) return { level: 'guarded', reason: `File-mutating tool: ${tool}` };
  return { level: 'safe', reason: 'Read-only operation' };
}

export function requiresApproval(level: RiskLevel, allowWrite: boolean): boolean {
  if (level === 'critical') return true;
  if (level === 'guarded' && !allowWrite) return true;
  return false;
}
