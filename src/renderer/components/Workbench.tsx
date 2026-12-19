import { useEffect, useState } from 'react';
import { Sidebar } from './workbench/Sidebar';
import { EditorPanel } from './workbench/EditorPanel';
import { TerminalPanel } from './workbench/TerminalPanel';
import { ChatPanel } from './workbench/ChatPanel';
import { SearchPanel } from './workbench/SearchPanel';
import { ExtensionsPanel } from './workbench/ExtensionsPanel';
import { SettingsPanel } from './workbench/SettingsPanel';
import { SourceControl } from './workbench/SourceControl';
import { GoalsPanel } from './workbench/GoalsPanel';
import { IssuesPanel } from './workbench/IssuesPanel';
import { PluginsPanel } from './workbench/PluginsPanel';
import { BrowserPanel } from './workbench/BrowserPanel';
import { ArchivesPanel } from './workbench/ArchivesPanel';
import { TeamPanel } from './workbench/TeamPanel';
import { MobilePanel } from './workbench/MobilePanel';
import { DiscussionsPanel } from './workbench/DiscussionsPanel';
import { QuickOpen } from './QuickOpen';
import { KeyboardShortcuts } from './KeyboardShortcuts';
import { CommandPalette } from './CommandPalette';
import { DynamicIsland } from './DynamicIsland';
import { DesktopPet } from './DesktopPet';
import { OnboardingOverlay } from './OnboardingOverlay';
import { CompanionActivity } from './CompanionActivity';
import { LiveVoiceOverlay } from './LiveVoiceOverlay';
import { StickerToast } from './StickerToast';
import { ApprovalGateDialog } from './ApprovalGateDialog';
import { FilePreview } from './FilePreview';
import { earnSticker } from '../lib/stickers';
import { onUiCommand, UiCommand } from '../lib/uiBus';
import { cn } from '../lib/utils';
import { emitStatus } from '../lib/statusBus';
import { WindowControls } from './WindowControls';
import { PanelLeft, Terminal, Files, MessageSquare, Search, Puzzle, Settings, GitBranch, Target, AlertCircle, Package, Globe, Archive, Users, Smartphone, MessageCircle, Bell } from 'lucide-react';

function AttentionBadge() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    void window.minitok.attention.unread().then((r) => setUnread(r.unread)).catch(() => { /* ignore */ });
    const off = window.minitok.attention.onChanged?.((data) => setUnread(data.unread));
    return () => { off?.(); };
  }, []);
  if (unread === 0) return null;
  return (
    <button
      className="activity-btn attention-badge-btn"
      onClick={() => void window.minitok.attention.inboxList().then((items) => {
        if (items.length > 0) void window.minitok.attention.markRead(items[0].id);
      }).catch(() => { /* ignore */ })}
      title={`${unread}개의 알림`}
      aria-label={`${unread} unread notifications`}
    >
      <Bell size={20} />
      <span className="attention-badge-count">{unread > 9 ? '9+' : unread}</span>
    </button>
  );
}

type ViewId = 'chat' | 'search' | 'editor' | 'terminal' | 'extensions' | 'settings' | 'git' | 'goals' | 'issues' | 'plugins' | 'browser' | 'archives' | 'team' | 'mobile' | 'discussions';

const VIEW_OF_COMMAND: Partial<Record<UiCommand, ViewId>> = {
  'view:chat': 'chat',
  'view:search': 'search',
  'view:editor': 'editor',
  'view:terminal': 'terminal',
  'view:extensions': 'extensions',
  'view:settings': 'settings',
  'view:git': 'git',
  'view:goals': 'goals',
  'view:issues': 'issues',
  'view:plugins': 'plugins',
  'view:browser': 'browser',
  'view:archives': 'archives',
  'view:team': 'team',
  'view:mobile': 'mobile',
  'view:discussions': 'discussions',
};

export function Workbench() {
  const [view, setView] = useState<ViewId>('chat');
  const [visited, setVisited] = useState<Set<ViewId>>(() => new Set<ViewId>(['chat']));
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [quickOpen, setQuickOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchFocusToken, setSearchFocusToken] = useState(0);
  const [uiPrefs, setUiPrefs] = useState({ desktopPet: false, dynamicIsland: true, companionActivity: false });
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<{ version?: string } | null>(null);

  useEffect(() => {
    void window.minitok.settings.get()
      .then((s) => {
        setUiPrefs({
          desktopPet: s.desktopPet === true,
          dynamicIsland: s.dynamicIsland !== false,
          companionActivity: s.companionActivity === true,
        });
        if (s.onboardingCompleted !== true) setOnboardingOpen(true);
      })
      .catch(() => { /* keep defaults */ });
    const off = window.minitok.updater?.onUpdateAvailable?.((info: unknown) => {
      const v = (info as { version?: string })?.version;
      if (v) setUpdateInfo({ version: v });
    });
    return () => { off?.(); };
  }, []);

  useEffect(() => {
    const off = window.minitok.deepLink?.onAction?.((action) => {
      const summary = action.payload.path ?? action.payload.url ?? action.payload.id ?? '';
      const label = summary ? `${action.action}: ${summary}` : action.action;
      const accepted = window.confirm(`열람 요청 — ${label}\n\n수락하시겠습니까?`);
      void window.minitok.deepLink.actionDecide(accepted ? 'accept' : 'ignore');
      if (accepted) {
        if (action.payload.path) go('editor');
        else if (action.action === 'settings') go('settings');
        else go('chat');
      }
    });
    return () => { off?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const off = window.minitok.systemFileOpen?.onChanged?.((paths: string[]) => {
      for (const p of paths) {
        try {
          window.dispatchEvent(new CustomEvent('minitok:open-file', { detail: { path: p } }));
        } catch { /* ignore */ }
      }
      void window.minitok.systemFileOpen.acknowledge(paths);
    });
    void window.minitok.systemFileOpen?.get?.().then((paths: string[]) => {
      if (paths && paths.length) {
        for (const p of paths) {
          window.dispatchEvent(new CustomEvent('minitok:open-file', { detail: { path: p } }));
        }
        void window.minitok.systemFileOpen.acknowledge(paths);
      }
    }).catch(() => { /* ignore */ });
    return () => { off?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<AppSettings>).detail;
      if (detail) {
        setUiPrefs({
          desktopPet: detail.desktopPet === true,
          dynamicIsland: detail.dynamicIsland !== false,
          companionActivity: detail.companionActivity === true,
        });
      }
    };
    window.addEventListener('minitok:settings-changed', handler);
    return () => window.removeEventListener('minitok:settings-changed', handler);
  }, []);

  useEffect(() => {
    const splash = document.getElementById('mt-splash');
    if (splash) {
      splash.setAttribute('data-hidden', 'true');
      setTimeout(() => splash.remove(), 160);
    }
  }, []);

  const finishOnboarding = () => {
    setOnboardingOpen(false);
    void window.minitok.settings.set({ onboardingCompleted: true }).catch(() => {});
    void earnSticker('onboardingComplete');
  };

  useEffect(() => {
    emitStatus({ view });
  }, [view]);

  const go = (id: ViewId) => {
    setView(id);
    setVisited(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
  };

  useEffect(() => onUiCommand((cmd) => {
    const target = VIEW_OF_COMMAND[cmd];
    if (target) { go(target); return; }
    if (cmd === 'search-focus') { go('search'); setSearchFocusToken(t => t + 1); }
    else if (cmd === 'quick-open') setQuickOpen(true);
    else if (cmd === 'toggle-sidebar') setSidebarOpen(v => !v);
    else if (cmd === 'shortcuts') setShortcutsOpen(v => !v);
    else if (cmd === 'command-palette') setPaletteOpen(true);
  }), []);

  useEffect(() => window.minitok.tray?.onNavigate?.((viewId: string) => {
    if (viewId === 'quick-note') { void window.minitok.quickNote.toggle(); return; }
    const map: Record<string, ViewId> = { chat: 'chat', agent: 'chat', settings: 'settings' };
    const target = map[viewId];
    if (target) go(target);
  }), []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (e.shiftKey && key === 'f') {
        e.preventDefault();
        go('search');
        setSearchFocusToken(t => t + 1);
      } else if (e.shiftKey && key === 'e') {
        e.preventDefault();
        go('editor');
      } else if (e.shiftKey && key === 'x') {
        e.preventDefault();
        go('extensions');
      } else if (e.shiftKey && key === 'p') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.shiftKey && key === 'g') {
        e.preventDefault();
        go('git');
      } else if (!e.shiftKey && key === 'p') {
        e.preventDefault();
        setQuickOpen(true);
      } else if (!e.shiftKey && key === 'b') {
        e.preventDefault();
        setSidebarOpen(v => !v);
      } else if (!e.shiftKey && key === ',') {
        e.preventDefault();
        go('settings');
      } else if (key === '/' || key === '?') {
        e.preventDefault();
        setShortcutsOpen(v => !v);
      } else if (e.key === '`') {
        e.preventDefault();
        go('terminal');
      } else if (e.altKey && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        void window.minitok.quickNote.toggle();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const btn = (id: ViewId, icon: React.ReactNode, title: string) => (
    <button
      className={cn('activity-btn', view === id && 'active')}
      onClick={() => go(id)}
      title={title}
      aria-current={view === id ? 'page' : undefined}
    >
      {icon}
    </button>
  );

  return (
    <div className="workbench">
      <WindowControls />
      {updateInfo && (
        <div className="update-banner" role="status">
          <span>Update available — v{updateInfo.version}</span>
          <button type="button" onClick={() => setUpdateInfo(null)} aria-label="Dismiss update notice">✕</button>
        </div>
      )}
      {uiPrefs.dynamicIsland && (
        <DynamicIsland />
      )}
      {uiPrefs.desktopPet && <DesktopPet />}
      <LiveVoiceOverlay />
      <div className="workbench-activity-bar">
        {btn('chat', <MessageSquare size={20} />, 'AI Chat')}
        {btn('search', <Search size={20} />, 'Search (Ctrl+Shift+F)')}
        {btn('editor', <Files size={20} />, 'Explorer (Ctrl+Shift+E)')}
        {btn('terminal', <Terminal size={20} />, 'Terminal (Ctrl+`)')}
        {btn('extensions', <Puzzle size={20} />, 'Extensions (Ctrl+Shift+X)')}
        {btn('git', <GitBranch size={20} />, 'Source Control (Ctrl+Shift+G)')}
        {btn('goals', <Target size={20} />, 'Goals')}
        {btn('issues', <AlertCircle size={20} />, 'Issues')}
        {btn('plugins', <Package size={20} />, 'Plugins')}
        {btn('browser', <Globe size={20} />, 'Browser')}
        {btn('archives', <Archive size={20} />, 'Archives')}
        {btn('team', <Users size={20} />, 'Agent Team')}
        {btn('mobile', <Smartphone size={20} />, 'Mobile')}
        {btn('discussions', <MessageCircle size={20} />, 'Discussions')}
        <div className="activity-spacer" />
        <AttentionBadge />
        <button
          className="activity-btn"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          title="Toggle Sidebar (Ctrl+B)"
        >
          <PanelLeft size={20} />
        </button>
        {btn('settings', <Settings size={20} />, 'Settings (Ctrl+,)')}
      </div>
      {sidebarOpen && view === 'editor' && <Sidebar viewMode={view} />}
      <div className="workbench-main">
        <div className="view" hidden={view !== 'chat'}><ChatPanel /></div>
        <div className="view" hidden={view !== 'search'}>
          <SearchPanel focusToken={searchFocusToken} onOpenFile={() => go('editor')} />
        </div>
        <div className="view" hidden={view !== 'editor'}><EditorPanel /></div>
        {visited.has('terminal') && (
          <div className="view" hidden={view !== 'terminal'}><TerminalPanel /></div>
        )}
        {visited.has('extensions') && (
          <div className="view" hidden={view !== 'extensions'}><ExtensionsPanel /></div>
        )}
        {visited.has('settings') && (
          <div className="view" hidden={view !== 'settings'}><SettingsPanel /></div>
        )}
        {visited.has('git') && (
          <div className="view" hidden={view !== 'git'}><SourceControl /></div>
        )}
        {visited.has('goals') && (
          <div className="view" hidden={view !== 'goals'}><GoalsPanel /></div>
        )}
        {visited.has('issues') && (
          <div className="view" hidden={view !== 'issues'}><IssuesPanel /></div>
        )}
        {visited.has('plugins') && (
          <div className="view" hidden={view !== 'plugins'}><PluginsPanel /></div>
        )}
        {visited.has('browser') && (
          <div className="view" hidden={view !== 'browser'}><BrowserPanel /></div>
        )}
        {visited.has('archives') && (
          <div className="view" hidden={view !== 'archives'}><ArchivesPanel /></div>
        )}
        {visited.has('mobile') && (
          <div className="view" hidden={view !== 'mobile'}><MobilePanel /></div>
        )}
        {visited.has('team') && (
          <div className="view" hidden={view !== 'team'}><TeamPanel /></div>
        )}
        {visited.has('discussions') && (
          <div className="view" hidden={view !== 'discussions'}><DiscussionsPanel /></div>
        )}
      </div>
      <QuickOpen
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        onOpened={() => go('editor')}
      />
      <KeyboardShortcuts open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onCommand={(cmd) => { void (async () => { const target = VIEW_OF_COMMAND[cmd as UiCommand]; if (target) go(target); else if (cmd === 'quick-open') setQuickOpen(true); else if (cmd === 'toggle-sidebar') setSidebarOpen(v => !v); else if (cmd === 'shortcuts') setShortcutsOpen(true); else if (cmd === 'command-palette') setPaletteOpen(true); })(); }}
      />
      {onboardingOpen && <OnboardingOverlay onDone={finishOnboarding} />}
      <FilePreview />
      {uiPrefs.companionActivity && <CompanionActivity view={view} />}
      <StickerToast />
      <ApprovalGateDialog />
    </div>
  );
}
