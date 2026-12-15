import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { onActivity } from '../lib/activityBus';
import type { ActivityItem } from '../lib/activityBus';
import { earnSticker } from '../lib/stickers';

const VIEW_LABEL: Record<string, string> = {
  chat: 'Chat', agent: 'Agent', editor: 'Editor', terminal: 'Terminal',
  search: 'Search', git: 'Git', browser: 'Browser', settings: 'Settings',
  plugins: 'Plugins', issues: 'Issues', discussions: 'Discussions',
  checkpoints: 'Checkpoints', worktrees: 'Worktrees', archives: 'Archives',
  goals: 'Goals', team: 'Team', mobile: 'Mobile', extensions: 'Extensions',
};

const KIND_ICON = {
  running: Loader2,
  done: CheckCircle2,
  error: AlertCircle,
} as const;

const relTime = (at: number) => {
  const sec = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (sec < 45) return '방금';
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}분 전`;
  return `${Math.round(min / 60)}시간 전`;
};

export function CompanionActivity({ view }: { view: string }) {
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [collapsed, setCollapsed] = useState(false);
  const [width, setWidth] = useState(320);
  const [, setNow] = useState(0);
  const stickerSent = useRef(false);

  useEffect(() => {
    const apply = (s: AppSettings | null) => {
      if (s && typeof s.companionActivityWidth === 'number') setWidth(s.companionActivityWidth);
    };
    void window.minitok.settings.get?.().then(apply).catch(() => { /* ignore */ });
    const onChanged = (e: Event) => apply((e as CustomEvent<AppSettings>).detail ?? null);
    window.addEventListener('minitok:settings-changed', onChanged);
    return () => window.removeEventListener('minitok:settings-changed', onChanged);
  }, []);

  useEffect(() => {
    const off = onActivity((next) => {
      setItems(next);
      if (!stickerSent.current && next.length > 0) {
        stickerSent.current = true;
        void earnSticker('companionFirstActivity');
      }
    });
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => { off(); window.clearInterval(timer); };
  }, []);

  const running = items.filter((a) => a.kind === 'running').length;
  const errors = items.filter((a) => a.kind === 'error').length;
  const attention = collapsed && (running > 0 || errors > 0);
  const summary = running > 0 ? `실행 중 ${running}` : errors > 0 ? `오류 ${errors}` : `완료 ${items.length}`;
  const label = VIEW_LABEL[view] ?? view;

  return (
    <div
      className={`companion-activity${collapsed ? ' collapsed' : ''}${attention ? ' attention' : ''}`}
      style={{ width: `${width}px` }}
      role="status"
      aria-live="polite"
      aria-label={`${label} 활동`}
    >
      <div className="companion-activity-header">
        <span className={`companion-activity-dot${running > 0 ? ' busy' : errors > 0 ? ' error' : ''}`} aria-hidden="true" />
        <span className="companion-activity-view">{label}</span>
        {items.length > 0 && <span className="companion-activity-summary">{summary}</span>}
        <button
          type="button"
          className="companion-activity-toggle"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? '활동 펼치기' : '활동 접기'}
          title={collapsed ? '활동 펼치기' : '활동 접기'}
        >
          {collapsed ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
        </button>
      </div>
      {!collapsed && (items.length === 0 ? (
        <div className="companion-activity-empty">에이전트 활동이 여기에 표시됩니다</div>
      ) : (
        <ul className="companion-activity-list">
          {items.map((a) => {
            const Icon = KIND_ICON[a.kind];
            return (
              <li key={a.id} className={`companion-activity-item is-${a.kind}`}>
                <span className="companion-activity-icon" aria-hidden="true">
                  <Icon size={12} className={a.kind === 'running' ? 'spin' : undefined} />
                </span>
                <span className="companion-activity-text" title={a.text}>{a.text}</span>
                <span className="companion-activity-time">{relTime(a.at)}</span>
              </li>
            );
          })}
        </ul>
      ))}
    </div>
  );
}
