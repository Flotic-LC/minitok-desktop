import { useEffect, useState } from 'react';

const VIEW_LABEL: Record<string, string> = {
  chat: 'Chat', agent: 'Agent', editor: 'Editor', terminal: 'Terminal',
  search: 'Search', git: 'Git', browser: 'Browser', settings: 'Settings',
  plugins: 'Plugins', issues: 'Issues', discussions: 'Discussions',
  checkpoints: 'Checkpoints', worktrees: 'Worktrees', archives: 'Archives',
  goals: 'Goals', team: 'Team', mobile: 'Mobile', extensions: 'Extensions',
};

type Activity = { id: number; text: string };

export function CompanionActivity({ view }: { view: string }) {
  const [items, setItems] = useState<Activity[]>([]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ text: string }>).detail;
      if (!detail?.text) return;
      setItems((prev) => [{ id: Date.now(), text: detail.text }, ...prev].slice(0, 5));
    };
    window.addEventListener('minitok:activity', handler);
    return () => window.removeEventListener('minitok:activity', handler);
  }, []);

  return (
    <div className="companion-activity" role="status" aria-live="polite">
      <div className="companion-activity-header">
        <span className="companion-activity-dot" aria-hidden="true" />
        <span>{VIEW_LABEL[view] ?? view}</span>
      </div>
      {items.length === 0 ? (
        <div className="companion-activity-empty">에이전트 활동이 여기에 표시됩니다</div>
      ) : (
        items.map((a) => (
          <div key={a.id} className="companion-activity-item">{a.text}</div>
        ))
      )}
    </div>
  );
}
