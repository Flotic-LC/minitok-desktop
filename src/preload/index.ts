import { contextBridge, ipcRenderer } from 'electron';

const preloadGlobal = globalThis as unknown as {
  location?: { search?: string };
  document?: {
    documentElement?: { setAttribute(name: string, value: string): void } | null;
    addEventListener(type: string, listener: () => void, options?: { once?: boolean }): void;
  };
};
if (new URLSearchParams(preloadGlobal.location?.search ?? '').get('surface') === 'pet') {
  const markPetSurface = () => preloadGlobal.document?.documentElement?.setAttribute('data-surface', 'pet');
  if (preloadGlobal.document?.documentElement) markPetSurface();
  else preloadGlobal.document?.addEventListener('DOMContentLoaded', markPetSurface, { once: true });
}

interface WorkspaceState {
  roots: string[];
  active: string | null;
  recent: string[];
}

interface DownloadItem {
  id: string;
  filename: string;
  path: string;
  url: string;
  state: 'progressing' | 'done' | 'cancelled' | 'interrupted';
  received: number;
  total: number;
  startedAt: number;
  endedAt?: number;
}

interface ProxyConfig {
  mode: 'system' | 'direct' | 'fixedServers' | 'pacScript';
  proxyRules?: string;
  proxyBypassRules?: string;
  pacUrl?: string;
}

interface ByokConfig {
  id: string;
  providerId: string;
  label: string;
  baseUrl?: string;
  model?: string;
  createdAt: number;
  updatedAt: number;
}

const api = {
  windowCtl: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize') as Promise<boolean>,
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized') as Promise<boolean>,
    onMaximized: (cb: (maximized: boolean) => void) => {
      const listener = (_e: unknown, maximized: boolean) => cb(maximized);
      ipcRenderer.on('window:maximized', listener);
      return () => ipcRenderer.removeListener('window:maximized', listener);
    },
    alwaysOnTopSet: (flag: boolean) => ipcRenderer.invoke('window:always-on-top-set', flag) as Promise<boolean>,
    toggleMaximized: () => ipcRenderer.invoke('window:toggle-maximized') as Promise<boolean>,
    maximizedStateGet: () => ipcRenderer.invoke('window:maximized-state-get') as Promise<boolean>,
    maximizableStateGet: () => ipcRenderer.invoke('window:maximizable-state-get') as Promise<boolean>,
    fullScreenStateGet: () => ipcRenderer.invoke('window:full-screen-state-get') as Promise<boolean>,
    paste: () => ipcRenderer.invoke('window:paste') as Promise<boolean>,
    moveToAdjacentDisplay: () => ipcRenderer.invoke('window:move-to-adjacent-display') as Promise<boolean>,
    setVibrancy: (v: string | null) => ipcRenderer.invoke('window:set-vibrancy', v) as Promise<boolean>,
  },
  search: {
    query: (opts: { query: string; root?: string; limit?: number }) => ipcRenderer.invoke('search:query', opts),
  },
  files: {
    list: () => ipcRenderer.invoke('files:list') as Promise<{ root: string | null; files: string[] }>,
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (patch: {
      ollamaUrl?: string;
      defaultModel?: string;
      sttUrl?: string;
      sttModel?: string;
      sttLanguage?: string;
      desktopPet?: boolean;
      dynamicIsland?: boolean;
      companionActivity?: boolean;
      onboardingCompleted?: boolean;
    }) =>
      ipcRenderer.invoke('settings:set', patch),
  },
  keychain: {
    store: (providerId: string, apiKey: string) =>
      ipcRenderer.invoke('keychain:store', providerId, apiKey) as Promise<{ ok: boolean; method: 'keychain' | 'file' }>,
    retrieve: (providerId: string) =>
      ipcRenderer.invoke('keychain:retrieve', providerId) as Promise<string | null>,
    delete: (providerId: string) =>
      ipcRenderer.invoke('keychain:delete', providerId) as Promise<boolean>,
  },
  updater: {
    check: () => ipcRenderer.invoke('updater:check') as Promise<{ ok: boolean; version?: string | null; error?: string }>,
    download: () => ipcRenderer.invoke('updater:download') as Promise<{ ok: boolean; error?: string }>,
    install: () => ipcRenderer.invoke('updater:install') as Promise<{ ok: boolean }>,
    onUpdateAvailable: (cb: (info: unknown) => void) => {
      const listener = (_e: unknown, info: unknown) => cb(info);
      ipcRenderer.on('updater:update-available', listener);
      return () => ipcRenderer.removeListener('updater:update-available', listener);
    },
    onDownloadProgress: (cb: (progress: unknown) => void) => {
      const listener = (_e: unknown, progress: unknown) => cb(progress);
      ipcRenderer.on('updater:download-progress', listener);
      return () => ipcRenderer.removeListener('updater:download-progress', listener);
    },
    onUpdateDownloaded: (cb: (info: unknown) => void) => {
      const listener = (_e: unknown, info: unknown) => cb(info);
      ipcRenderer.on('updater:update-downloaded', listener);
      return () => ipcRenderer.removeListener('updater:update-downloaded', listener);
    },
  },
  quickNote: {
    get: () => ipcRenderer.invoke('quicknote:get') as Promise<string>,
    save: (text: string) => ipcRenderer.invoke('quicknote:save', text) as Promise<boolean>,
    toggle: () => ipcRenderer.invoke('quicknote:toggle') as Promise<boolean>,
    hide: () => ipcRenderer.send('quicknote:hide'),
    list: () =>
      ipcRenderer.invoke('quicknote:list') as Promise<{
        notes: Array<{ id: string; text: string; createdAt: number; updatedAt: number; archived: boolean }>;
        activeId: string | null;
      }>,
    add: () =>
      ipcRenderer.invoke('quicknote:add') as Promise<{
        notes: Array<{ id: string; text: string; createdAt: number; updatedAt: number; archived: boolean }>;
        activeId: string | null;
      }>,
    update: (id: string, text: string) => ipcRenderer.invoke('quicknote:update', id, text) as Promise<boolean>,
    remove: (id: string) => ipcRenderer.invoke('quicknote:delete', id) as Promise<boolean>,
    setArchived: (id: string, archived: boolean) =>
      ipcRenderer.invoke('quicknote:set-archived', id, archived) as Promise<boolean>,
    select: (id: string) => ipcRenderer.invoke('quicknote:select', id) as Promise<boolean>,
    copy: (id: string) => ipcRenderer.invoke('quicknote:copy', id) as Promise<boolean>,
    copySelection: (text: string) => ipcRenderer.invoke('quicknote:copy-selection', text) as Promise<boolean>,
    readClipboard: () => ipcRenderer.invoke('quicknote:read-clipboard') as Promise<string>,
    deleteUndo: () => ipcRenderer.invoke('quicknote:delete-undo') as Promise<boolean>,
    showWindow: () => ipcRenderer.invoke('quicknote:show-window') as Promise<boolean>,
    closeWindow: () => ipcRenderer.invoke('quicknote:close-window') as Promise<boolean>,
    imageSave: (input: { dataUrl: string; name?: string }) =>
      ipcRenderer.invoke('quicknote:image-save', input) as Promise<{ ok: boolean; path?: string; error?: string }>,
    viewStateGet: () => ipcRenderer.invoke('quicknote:view-state-get') as Promise<Record<string, unknown>>,
    viewStateUpdate: (state: Record<string, unknown>) => ipcRenderer.invoke('quicknote:view-state-update', state) as Promise<boolean>,
    windowAppearanceGet: () => ipcRenderer.invoke('quicknote:window-appearance-get') as Promise<{ theme: string }>,
    trackInteraction: (kind: string) => ipcRenderer.invoke('quicknote:track-interaction', kind) as Promise<boolean>,
    onboardingRequired: () => ipcRenderer.invoke('quicknote:onboarding-required') as Promise<boolean>,
    onboardingEnsure: () => ipcRenderer.invoke('quicknote:onboarding-ensure') as Promise<boolean>,
  },
  editor: {
    getSession: () => ipcRenderer.invoke('editor:getSession') as Promise<{ files: string[]; active: string | null }>,
    setSession: (session: { files: string[]; active: string | null }) =>
      ipcRenderer.invoke('editor:setSession', session) as Promise<{ files: string[]; active: string | null }>,
  },
  fs: {
    getWorkspace: () => ipcRenderer.invoke('fs:getWorkspace') as Promise<WorkspaceState>,
    setWorkspace: (root: string) => ipcRenderer.invoke('fs:setWorkspace', root) as Promise<{ ok: boolean; state?: WorkspaceState }>,
    setActiveWorkspace: (root: string) => ipcRenderer.invoke('fs:setActiveWorkspace', root) as Promise<{ ok: boolean; state?: WorkspaceState }>,
    removeWorkspace: (root: string) => ipcRenderer.invoke('fs:removeWorkspace', root) as Promise<{ ok: boolean; state?: WorkspaceState }>,
    clearRecent: () => ipcRenderer.invoke('fs:clearRecent') as Promise<{ ok: boolean; state?: WorkspaceState }>,
    selectDirectory: () => ipcRenderer.invoke('fs:selectDirectory'),
    readDir: (path: string) => ipcRenderer.invoke('fs:readDir', path),
    readFile: (path: string) => ipcRenderer.invoke('fs:readFile', path),
    openFile: (path: string, line?: number) => ipcRenderer.invoke('fs:openFile', path, line),
    saveFile: (path: string, content: string) => ipcRenderer.invoke('fs:saveFile', path, content),
    onFileOpened: (cb: (file: { path: string; content: string; line?: number | null }) => void) => {
      const listener = (_e: unknown, file: { path: string; content: string; line?: number | null }) => cb(file);
      ipcRenderer.on('fs:fileOpened', listener);
      return () => ipcRenderer.removeListener('fs:fileOpened', listener);
    },
  },
  terminal: {
    create: (opts?: { cols?: number; rows?: number; cwd?: string; shell?: string; args?: string[] }) =>
      ipcRenderer.invoke('terminal:create', opts ?? {}) as Promise<string>,
    write: (id: string, data: string) => ipcRenderer.invoke('terminal:write', id, data),
    resize: (id: string, cols: number, rows: number) => ipcRenderer.invoke('terminal:resize', id, cols, rows),
    kill: (id: string) => ipcRenderer.invoke('terminal:kill', id),
    onData: (id: string, cb: (data: string) => void) => {
      const channel = `terminal:data:${id}`;
      const listener = (_e: unknown, data: string) => cb(data);
      ipcRenderer.on(channel, listener);
      return () => ipcRenderer.removeListener(channel, listener);
    },
    onExit: (id: string, cb: (code: number) => void) => {
      const channel = `terminal:exit:${id}`;
      const listener = (_e: unknown, code: number) => cb(code);
      ipcRenderer.on(channel, listener);
      return () => ipcRenderer.removeListener(channel, listener);
    },
  },
  chat: {
    send: (req: unknown) => ipcRenderer.invoke('chat:send', req) as Promise<{ messageId: string }>,
    stop: (sessionId?: string) => ipcRenderer.invoke('chat:stop', sessionId) as Promise<void>,
    listModels: () =>
      ipcRenderer.invoke('chat:list-models') as Promise<Array<{ name: string; size: number; modified_at: string }>>,
    fetchModels: (req: { baseUrl: string; apiKey?: string; mode?: string }) =>
      ipcRenderer.invoke('chat:fetch-models', req) as Promise<string[]>,
    onChunk: (cb: (chunk: { messageId: string; sessionId?: string; delta: string; done: boolean }) => void) => {
      const listener = (_e: unknown, chunk: { messageId: string; sessionId?: string; delta: string; done: boolean }) => cb(chunk);
      ipcRenderer.on('chat:chunk', listener);
      return () => ipcRenderer.removeListener('chat:chunk', listener);
    },
    onError: (cb: (err: { messageId: string; sessionId?: string; error: string }) => void) => {
      const listener = (_e: unknown, err: { messageId: string; sessionId?: string; error: string }) => cb(err);
      ipcRenderer.on('chat:error', listener);
      return () => ipcRenderer.removeListener('chat:error', listener);
    },
  },
  agent: {
    run: (req: unknown) => ipcRenderer.invoke('agent:run', req) as Promise<{ runId: string }>,
    stop: (runId?: string) => ipcRenderer.invoke('agent:stop', runId) as Promise<void>,
    approve: (gateId: string, decision: 'approve' | 'deny' | 'always') =>
      ipcRenderer.invoke('agent:approval-response', gateId, decision) as Promise<{ ok: boolean; error?: string }>,
    onEvent: (cb: (ev: unknown) => void) => {
      const listener = (_e: unknown, ev: unknown) => cb(ev);
      ipcRenderer.on('agent:event', listener);
      return () => ipcRenderer.removeListener('agent:event', listener);
    },
    onApprovalRequest: (cb: (req: { runId: string; gateId: string; tool: string; args: string; level: string; reason: string }) => void) => {
      const listener = (_e: unknown, req: { runId: string; gateId: string; tool: string; args: string; level: string; reason: string }) => cb(req);
      ipcRenderer.on('agent:approval-request', listener);
      return () => ipcRenderer.removeListener('agent:approval-request', listener);
    },
  },
  agentHistory: {
    get: () => ipcRenderer.invoke('agent-history:get'),
    save: (messages: Array<{ role: 'user' | 'assistant'; content: string }>) =>
      ipcRenderer.invoke('agent-history:save', messages),
    clear: () => ipcRenderer.invoke('agent-history:clear') as Promise<boolean>,
  },
  skills: {
    list: () => ipcRenderer.invoke('skills:list'),
    get: (id: string) => ipcRenderer.invoke('skills:get', id),
    openFolder: () => ipcRenderer.invoke('skills:openFolder') as Promise<{ ok: boolean; dir: string }>,
    installZip: () => ipcRenderer.invoke('skills:install-zip') as Promise<{ ok: boolean; name?: string; error?: string }>,
  },
  memory: {
    list: (query?: string) => ipcRenderer.invoke('memory:list', query),
    add: (input: { content: string; tags?: string[]; scope?: 'global' | 'project' }) =>
      ipcRenderer.invoke('memory:add', input),
    update: (id: string, patch: { content?: string; tags?: string[]; scope?: 'global' | 'project' }) =>
      ipcRenderer.invoke('memory:update', id, patch),
    remove: (id: string) => ipcRenderer.invoke('memory:delete', id) as Promise<boolean>,
    clear: () => ipcRenderer.invoke('memory:clear') as Promise<{ ok: boolean }>,
    query: (opts: { text?: string; tags?: string[]; scope?: 'global' | 'project'; limit?: number }) =>
      ipcRenderer.invoke('memory:query', opts),
    upsert: (input: { id?: string; content: string; tags?: string[]; scope?: 'global' | 'project' }) =>
      ipcRenderer.invoke('memory:upsert', input),
  },
  git: {
    status: (root?: string) => ipcRenderer.invoke('git:status', root),
    diff: (file?: string, staged?: boolean, root?: string) => ipcRenderer.invoke('git:diff', file, staged, root),
    stage: (paths: string[], root?: string) => ipcRenderer.invoke('git:stage', paths, root),
    unstage: (paths: string[], root?: string) => ipcRenderer.invoke('git:unstage', paths, root),
    commit: (message: string, root?: string) => ipcRenderer.invoke('git:commit', message, root),
    branches: (root?: string) => ipcRenderer.invoke('git:branches', root),
    checkout: (name: string, root?: string) => ipcRenderer.invoke('git:checkout', name, root),
    createBranch: (name: string, root?: string) => ipcRenderer.invoke('git:create-branch', name, root),
    push: (root?: string) => ipcRenderer.invoke('git:push', root),
    generateCommitMessage: (root?: string) => ipcRenderer.invoke('git:generate-commit-message', root),
    fileAtHead: (path: string, root?: string) => ipcRenderer.invoke('git:file-at-head', path, root),
    revertFile: (path: string, root?: string) => ipcRenderer.invoke('git:revert-file', path, root),
    hunks: (file: string, staged?: boolean, root?: string) => ipcRenderer.invoke('git:hunks', file, staged, root),
    applyHunk: (file: string, index: number, action: 'stage' | 'unstage' | 'revert', root?: string) =>
      ipcRenderer.invoke('git:hunk-apply', file, index, action, root),
  },
  checkpoint: {
    list: (root?: string) => ipcRenderer.invoke('checkpoint:list', root),
    create: (label?: string, root?: string) => ipcRenderer.invoke('checkpoint:create', label, root),
    restore: (id: string, root?: string) => ipcRenderer.invoke('checkpoint:restore', id, root),
    delete: (id: string, root?: string) => ipcRenderer.invoke('checkpoint:delete', id, root),
    diff: (id: string, root?: string) => ipcRenderer.invoke('checkpoint:diff', id, root),
  },
  worktree: {
    list: () => ipcRenderer.invoke('worktree:list'),
    create: (branch: string) => ipcRenderer.invoke('worktree:create', branch),
    remove: (target: string) => ipcRenderer.invoke('worktree:remove', target),
  },
  hooks: {
    list: () => ipcRenderer.invoke('hooks:list'),
    save: (input: { id?: string; name?: string; event: string; command?: string; enabled?: boolean; timeoutMs?: number }) =>
      ipcRenderer.invoke('hooks:save', input),
    remove: (id: string) => ipcRenderer.invoke('hooks:remove', id) as Promise<boolean>,
    test: (id: string) => ipcRenderer.invoke('hooks:test', id),
  },
  doc: {
    read: (path: string) => ipcRenderer.invoke('doc:read', path),
    openExternal: (path: string) => ipcRenderer.invoke('doc:open-external', path) as Promise<{ ok: boolean; error?: string }>,
  },
  stt: {
    transcribe: (audio: ArrayBuffer) => ipcRenderer.invoke('stt:transcribe', audio),
  },
  goals: {
    list: () => ipcRenderer.invoke('goals:list'),
    save: (input: { id?: string; title?: string; description?: string; status?: 'active' | 'done' | 'paused' }) =>
      ipcRenderer.invoke('goals:save', input),
    remove: (id: string) => ipcRenderer.invoke('goals:remove', id) as Promise<boolean>,
    markRun: (id: string) => ipcRenderer.invoke('goals:mark-run', id),
    schedule: (id: string, expression: string) =>
      ipcRenderer.invoke('goals:schedule', id, expression) as Promise<{ ok: boolean; error?: string; nextRunAt?: number | null }>,
    unschedule: (id: string) => ipcRenderer.invoke('goals:unschedule', id) as Promise<boolean>,
    schedules: () =>
      ipcRenderer.invoke('goals:schedules') as Promise<Array<{ id: string; expression: string; nextRunAt: number | null }>>,
    ready: () => ipcRenderer.invoke('goals:ready') as Promise<{ ok: boolean }>,
    onAutonomousRun: (cb: (ev: { goalId: string; title: string; task: string; scheduledAt: number }) => void) => {
      const listener = (_e: unknown, ev: { goalId: string; title: string; task: string; scheduledAt: number }) => cb(ev);
      ipcRenderer.on('goals:autonomous-run', listener);
      return () => ipcRenderer.removeListener('goals:autonomous-run', listener);
    },
  },
  issues: {
    list: (filter?: { status?: 'open' | 'closed'; label?: string; query?: string }) =>
      ipcRenderer.invoke('issues:list', filter),
    save: (input: {
      id?: string;
      title?: string;
      description?: string;
      status?: 'open' | 'closed';
      priority?: 'low' | 'normal' | 'high';
      labels?: string[];
    }) => ipcRenderer.invoke('issues:save', input),
    remove: (id: string) => ipcRenderer.invoke('issues:remove', id) as Promise<boolean>,
    labels: () => ipcRenderer.invoke('issues:labels') as Promise<string[]>,
  },
  plugins: {
    list: () => ipcRenderer.invoke('plugins:list'),
    pickFolder: () => ipcRenderer.invoke('plugins:pick-folder') as Promise<{ canceled: boolean; path: string | null }>,
    add: (dir: string) => ipcRenderer.invoke('plugins:add', dir),
    enable: (id: string, enabled: boolean) => ipcRenderer.invoke('plugins:enable', id, enabled),
    applyHooks: (id: string) => ipcRenderer.invoke('plugins:apply-hooks', id),
    runCommand: (id: string, command: string) => ipcRenderer.invoke('plugins:run-command', id, command),
  },
  browser: {
    normalize: (url: string) => ipcRenderer.invoke('browser:normalize', url) as Promise<string | null>,
    openExternal: (url: string) => ipcRenderer.invoke('browser:open-external', url) as Promise<{ ok: boolean; error?: string }>,
    onOpen: (cb: (url: string) => void) => {
      const handler = (_e: Electron.IpcRendererEvent, payload: { url: string }) => cb(payload.url);
      ipcRenderer.on('browser:open', handler);
      return () => ipcRenderer.removeListener('browser:open', handler);
    },
  },
  archives: {
    list: () => ipcRenderer.invoke('archives:list'),
    create: (label?: string) => ipcRenderer.invoke('archives:create', label),
    restore: (id: string) => ipcRenderer.invoke('archives:restore', id),
    remove: (id: string) => ipcRenderer.invoke('archives:remove', id) as Promise<boolean>,
  },
  mobile: {
    status: () => ipcRenderer.invoke('mobile:status'),
    start: () => ipcRenderer.invoke('mobile:start'),
    stop: () => ipcRenderer.invoke('mobile:stop'),
  },
  discussions: {
    list: () => ipcRenderer.invoke('discussions:list'),
    get: (id: string) => ipcRenderer.invoke('discussions:get', id),
    create: (input: { title: string; author?: string; body?: string }) =>
      ipcRenderer.invoke('discussions:create', input),
    addMessage: (threadId: string, input: { author?: string; body: string }) =>
      ipcRenderer.invoke('discussions:add-message', threadId, input),
    setStatus: (threadId: string, status: 'open' | 'closed') =>
      ipcRenderer.invoke('discussions:set-status', threadId, status),
    remove: (threadId: string) => ipcRenderer.invoke('discussions:remove', threadId) as Promise<boolean>,
  },
  mcp: {
    listConfigs: () => ipcRenderer.invoke('mcp:list-configs'),
    saveConfig: (config: unknown) => ipcRenderer.invoke('mcp:save-config', config),
    removeConfig: (id: string) => ipcRenderer.invoke('mcp:remove-config', id),
    connect: (id: string) => ipcRenderer.invoke('mcp:connect', id),
    disconnect: (id: string) => ipcRenderer.invoke('mcp:disconnect', id),
    status: () => ipcRenderer.invoke('mcp:status'),
    tools: (id: string) => ipcRenderer.invoke('mcp:tools', id),
    call: (opts: { id: string; tool: string; args: Record<string, unknown> }) =>
      ipcRenderer.invoke('mcp:call', opts),
  },
  app: {
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
    getInfo: () => ipcRenderer.invoke('app:getInfo'),
    aboutDialogOpen: () => ipcRenderer.invoke('app:about-dialog-open') as Promise<boolean>,
    getPlatformInfo: () => ipcRenderer.invoke('app:get-platform-info') as Promise<{ platform: string; arch: string; version: string; electron: string; node: string; appVersion: string }>,
    getStartupState: () => ipcRenderer.invoke('app:get-startup-state') as Promise<{ firstLaunchSplashDismissed: boolean; releaseIntroPending: boolean }>,
    whenFirstLaunchSplashCanDismiss: () => ipcRenderer.invoke('app:when-first-launch-splash-can-dismiss') as Promise<boolean>,
    releaseIntroIsPending: () => ipcRenderer.invoke('app:release-intro-is-pending') as Promise<boolean>,
    releaseIntroMarkShown: () => ipcRenderer.invoke('app:release-intro-mark-shown') as Promise<boolean>,
    quit: () => ipcRenderer.invoke('app:quit') as Promise<boolean>,
    setWindowMode: (mode: string) => ipcRenderer.invoke('app:set-window-mode', mode) as Promise<boolean>,
    setApplicationLanguage: (lang: string) => ipcRenderer.invoke('app:set-application-language', lang) as Promise<boolean>,
  },
  directoryPicker: {
    pick: () => ipcRenderer.invoke('directory-picker:pick') as Promise<string | null>,
  },
  dataDirectory: {
    get: () => ipcRenderer.invoke('data-directory:get') as Promise<string>,
    open: () => ipcRenderer.invoke('data-directory:open') as Promise<{ ok: boolean; error?: string }>,
    select: () => ipcRenderer.invoke('data-directory:select') as Promise<string | null>,
  },
  log: {
    renderer: (entry: { level?: string; message: string; at?: number }) => ipcRenderer.invoke('log:renderer', entry) as Promise<boolean>,
    rendererRead: () => ipcRenderer.invoke('log:renderer-read') as Promise<{ ok: boolean; text: string }>,
  },
  linkPreview: {
    get: (url: string) =>
      ipcRenderer.invoke('link-preview:get', url) as Promise<{ url: string; title?: string; description?: string; favicon?: string; ok: boolean; error?: string }>,
    faviconGet: (url: string) =>
      ipcRenderer.invoke('link-preview:favicon-get', url) as Promise<{ ok: boolean; favicon?: string; error?: string }>,
  },
  videoPreview: {
    validate: (p: string) =>
      ipcRenderer.invoke('video-preview:validate', p) as Promise<{ ok: boolean; kind: string; path?: string; size?: number; error?: string }>,
    open: (p: string) => ipcRenderer.invoke('video-preview:open', p) as Promise<{ ok: boolean; path?: string; error?: string }>,
    report: (report: { path?: string; event?: string }) =>
      ipcRenderer.invoke('video-preview:report', report) as Promise<{ ok: boolean; path: string; event: string }>,
    release: () => ipcRenderer.invoke('video-preview:release') as Promise<boolean>,
  },
  updateNotification: {
    get: () => ipcRenderer.invoke('update-notification:get') as Promise<{ phase: string; version?: string; skipped?: boolean }>,
    fetch: () =>
      ipcRenderer.invoke('update-notification:fetch') as Promise<{ ok: boolean; state: { phase: string; version?: string; skipped?: boolean }; error?: string }>,
    interact: (action: string) =>
      ipcRenderer.invoke('update-notification:interact', action) as Promise<{ phase: string; version?: string; skipped?: boolean }>,
    onChanged: (cb: (state: { phase: string; version?: string; skipped?: boolean }) => void) => {
      const listener = (_e: unknown, state: { phase: string; version?: string; skipped?: boolean }) => cb(state);
      ipcRenderer.on('update-notification:changed', listener);
      return () => ipcRenderer.removeListener('update-notification:changed', listener);
    },
  },
  productUpdate: {
    getState: () => ipcRenderer.invoke('product-update:get-state') as Promise<{ phase: string; version?: string; skipped?: boolean }>,
    stateChanged: () => ipcRenderer.invoke('product-update:state-changed') as Promise<{ phase: string; version?: string; skipped?: boolean }>,
    check: () => ipcRenderer.invoke('product-update:check') as Promise<{ ok: boolean; version?: string | null; error?: string }>,
    download: () => ipcRenderer.invoke('product-update:download') as Promise<{ ok: boolean; error?: string }>,
    apply: () => ipcRenderer.invoke('product-update:apply') as Promise<{ ok: boolean }>,
    skip: () => ipcRenderer.invoke('product-update:skip') as Promise<{ phase: string; skipped?: boolean }>,
  },
  browserDownloads: {
    snapshotGet: () => ipcRenderer.invoke('browser-downloads:snapshot-get') as Promise<DownloadItem[]>,
    search: (query: string) => ipcRenderer.invoke('browser-downloads:search', query) as Promise<DownloadItem[]>,
    acknowledge: (id: string) => ipcRenderer.invoke('browser-downloads:acknowledge', id) as Promise<boolean>,
    clear: () => ipcRenderer.invoke('browser-downloads:clear') as Promise<boolean>,
    action: (input: { id?: string; action?: string }) => ipcRenderer.invoke('browser-downloads:action', input) as Promise<boolean>,
    showFolder: (p: string) => ipcRenderer.invoke('browser-downloads:show-folder', p) as Promise<boolean>,
    configure: (patch: { maxItems?: number }) => ipcRenderer.invoke('browser-downloads:configure', patch) as Promise<{ maxItems: number }>,
    onChanged: (cb: (items: DownloadItem[]) => void) => {
      const listener = (_e: unknown, items: DownloadItem[]) => cb(items);
      ipcRenderer.on('browser-downloads:changed', listener);
      return () => ipcRenderer.removeListener('browser-downloads:changed', listener);
    },
    onFinished: (cb: (item: DownloadItem) => void) => {
      const listener = (_e: unknown, item: DownloadItem) => cb(item);
      ipcRenderer.on('browser-downloads:finished', listener);
      return () => ipcRenderer.removeListener('browser-downloads:finished', listener);
    },
  },
  networkProxy: {
    get: () => ipcRenderer.invoke('network-proxy:get') as Promise<ProxyConfig>,
    save: (cfg: Partial<ProxyConfig>) => ipcRenderer.invoke('network-proxy:save', cfg) as Promise<{ ok: boolean; config: ProxyConfig; error?: string }>,
    test: (url?: string) => ipcRenderer.invoke('network-proxy:test', url) as Promise<{ ok: boolean; status?: number; ms: number; url: string; error?: string }>,
    restart: () => ipcRenderer.invoke('network-proxy:restart') as Promise<{ ok: boolean; error?: string }>,
    pacImport: (pacUrl: string) => ipcRenderer.invoke('network-proxy:pac-import', pacUrl) as Promise<{ ok: boolean; config?: ProxyConfig; error?: string }>,
  },
  byok: {
    providersList: () => ipcRenderer.invoke('byok:providers-list') as Promise<Array<{ id: string; label: string; keyless: boolean }>>,
    configsList: () => ipcRenderer.invoke('byok:configs-list') as Promise<ByokConfig[]>,
    configCreate: (input: { providerId?: string; label?: string; baseUrl?: string; model?: string }) =>
      ipcRenderer.invoke('byok:config-create', input) as Promise<ByokConfig>,
    configUpdate: (id: string, patch: Partial<ByokConfig>) => ipcRenderer.invoke('byok:config-update', id, patch) as Promise<ByokConfig | null>,
    configDelete: (id: string) => ipcRenderer.invoke('byok:config-delete', id) as Promise<boolean>,
    catalogUpdateResolve: () => ipcRenderer.invoke('byok:catalog-update-resolve') as Promise<{ providers: Array<{ id: string; label: string; keyless: boolean }>; at: number }>,
    onConfigsChanged: (cb: (configs: ByokConfig[]) => void) => {
      const listener = (_e: unknown, configs: ByokConfig[]) => cb(configs);
      ipcRenderer.on('byok:configs-changed', listener);
      return () => ipcRenderer.removeListener('byok:configs-changed', listener);
    },
  },
  voiceFnShortcut: {
    getState: () => ipcRenderer.invoke('voice-fn-shortcut:get-state') as Promise<{ enabled: boolean; combo: string; target: string }>,
    setTarget: (target: string) => ipcRenderer.invoke('voice-fn-shortcut:set-target', target) as Promise<{ enabled: boolean; combo: string; target: string }>,
    configure: (patch: { enabled?: boolean; combo?: string; target?: string }) =>
      ipcRenderer.invoke('voice-fn-shortcut:configure', patch) as Promise<{ enabled: boolean; combo: string; target: string }>,
    openPermissionSettings: () => ipcRenderer.invoke('voice-fn-shortcut:open-permission-settings') as Promise<{ required: boolean }>,
    openConflictSettings: () => ipcRenderer.invoke('voice-fn-shortcut:open-conflict-settings') as Promise<{ conflicts: unknown[] }>,
    onStateChanged: (cb: (state: { enabled: boolean; combo: string; target: string }) => void) => {
      const listener = (_e: unknown, state: { enabled: boolean; combo: string; target: string }) => cb(state);
      ipcRenderer.on('voice-fn-shortcut:state-changed', listener);
      return () => ipcRenderer.removeListener('voice-fn-shortcut:state-changed', listener);
    },
    onPressed: (cb: (state: { enabled: boolean; combo: string; target: string }) => void) => {
      const listener = (_e: unknown, state: { enabled: boolean; combo: string; target: string }) => cb(state);
      ipcRenderer.on('voice-fn-shortcut:pressed', listener);
      return () => ipcRenderer.removeListener('voice-fn-shortcut:pressed', listener);
    },
  },
  appshot: {
    getAvailability: () => ipcRenderer.invoke('appshot:get-availability') as Promise<{ available: boolean; supported: boolean }>,
    getShortcutState: () => ipcRenderer.invoke('appshot:get-shortcut-state') as Promise<{ shortcut: string; target: string; registered: boolean }>,
    configureShortcut: (patch: { shortcut?: string; target?: string }) =>
      ipcRenderer.invoke('appshot:configure-shortcut', patch) as Promise<{ shortcut: string; target: string; registered: boolean }>,
    setTarget: (target: string) => ipcRenderer.invoke('appshot:set-target', target) as Promise<{ shortcut: string; target: string; registered: boolean }>,
    triggerCapture: () => ipcRenderer.invoke('appshot:trigger-capture') as Promise<{ id: string; path: string; at: number } | null>,
    getPendingCaptures: () => ipcRenderer.invoke('appshot:get-pending-captures') as Promise<Array<{ id: string; path: string; at: number }>>,
    dismissCapture: (id: string) => ipcRenderer.invoke('appshot:dismiss-capture', id) as Promise<boolean>,
    cancelCapture: () => ipcRenderer.invoke('appshot:cancel-capture') as Promise<boolean>,
    onCaptureUpdated: (cb: (rec: { id: string; path: string; at: number } | null) => void) => {
      const listener = (_e: unknown, rec: { id: string; path: string; at: number } | null) => cb(rec);
      ipcRenderer.on('appshot:capture-updated', listener);
      return () => ipcRenderer.removeListener('appshot:capture-updated', listener);
    },
    onShortcutStateChanged: (cb: (state: { shortcut: string; target: string; registered: boolean }) => void) => {
      const listener = (_e: unknown, state: { shortcut: string; target: string; registered: boolean }) => cb(state);
      ipcRenderer.on('appshot:shortcut-state-changed', listener);
      return () => ipcRenderer.removeListener('appshot:shortcut-state-changed', listener);
    },
  },
  userMemory: {
    read: () =>
      ipcRenderer.invoke('user-memory:read') as Promise<{
        settings: { autoCapture: boolean; promptInjection: boolean; scope: string };
        entries: Array<{ id: string; content: string; tags: string[]; scope: string; createdAt: number; updatedAt: number }>;
      }>,
    clear: () => ipcRenderer.invoke('user-memory:clear') as Promise<{ ok: boolean }>,
    settingsUpdate: (patch: { autoCapture?: boolean; promptInjection?: boolean; scope?: string }) =>
      ipcRenderer.invoke('user-memory:settings-update', patch) as Promise<{ autoCapture: boolean; promptInjection: boolean; scope: string }>,
    getSettings: () => ipcRenderer.invoke('user-memory:get-settings') as Promise<{ autoCapture: boolean; promptInjection: boolean; scope: string }>,
    open: () => ipcRenderer.invoke('user-memory:open') as Promise<{ ok: boolean }>,
    onSettingsChanged: (cb: (settings: { autoCapture: boolean; promptInjection: boolean; scope: string }) => void) => {
      const listener = (_e: unknown, settings: { autoCapture: boolean; promptInjection: boolean; scope: string }) => cb(settings);
      ipcRenderer.on('user-memory:settings-changed', listener);
      return () => ipcRenderer.removeListener('user-memory:settings-changed', listener);
    },
  },
  agentPolish: {
    polishPrompt: (text: string) => ipcRenderer.invoke('agent:polish-prompt', text) as Promise<{ ok: boolean; text?: string; error?: string }>,
    explainToolCall: (payload: { tool: string; args?: unknown; result?: string }) =>
      ipcRenderer.invoke('agent:explain-tool-call', payload) as Promise<{ ok: boolean; text?: string; error?: string }>,
    explainWebpage: (payload: { url?: string; text?: string }) =>
      ipcRenderer.invoke('agent:explain-webpage', payload) as Promise<{ ok: boolean; text?: string; error?: string }>,
  },
  dynamicIsland: {
    onUpdate: (cb: (state: { type: string; label: string; progress?: number; detail?: string }) => void) => {
      const listener = (_e: unknown, state: { type: string; label: string; progress?: number; detail?: string }) => cb(state);
      ipcRenderer.on('dynamic-island:update', listener);
      return () => ipcRenderer.removeListener('dynamic-island:update', listener);
    },
    preferencesGet: () => ipcRenderer.invoke('dynamic-island:preferences-get') as Promise<{ autoHideMs: number; enabled: boolean }>,
    preferencesUpdate: (patch: { autoHideMs?: number; enabled?: boolean }) =>
      ipcRenderer.invoke('dynamic-island:preferences-update', patch) as Promise<{ autoHideMs: number; enabled: boolean }>,
    state: () => ipcRenderer.invoke('dynamic-island:state') as Promise<{ visible: boolean }>,
    bootstrap: () => ipcRenderer.invoke('dynamic-island:bootstrap') as Promise<{ autoHideMs: number; enabled: boolean }>,
  },
  onboardingOverlay: {
    firstLaunchEnabledGet: () => ipcRenderer.invoke('onboarding-overlay:first-launch-enabled-get') as Promise<boolean>,
    firstLaunchEnabledSet: (enabled: boolean) => ipcRenderer.invoke('onboarding-overlay:first-launch-enabled-set', enabled) as Promise<boolean>,
    resetFirstLaunch: () => ipcRenderer.invoke('onboarding-overlay:reset-first-launch') as Promise<boolean>,
    progress: (step: number) => ipcRenderer.invoke('onboarding-overlay:progress', step) as Promise<{ step: number }>,
    ready: () => ipcRenderer.invoke('onboarding-overlay:ready') as Promise<boolean>,
    bootstrap: () => ipcRenderer.invoke('onboarding-overlay:bootstrap') as Promise<{ firstLaunchEnabled: boolean }>,
    close: () => ipcRenderer.invoke('onboarding-overlay:close') as Promise<boolean>,
    complete: () => ipcRenderer.invoke('onboarding-overlay:complete') as Promise<boolean>,
    showPreview: () => ipcRenderer.invoke('onboarding-overlay:show-preview') as Promise<boolean>,
  },
  companionActivity: {
    bootstrap: () => ipcRenderer.invoke('companion-activity:bootstrap') as Promise<{ enabled: boolean; width: number }>,
    state: () => ipcRenderer.invoke('companion-activity:state') as Promise<{ enabled: boolean; width: number }>,
    action: (action: string) => ipcRenderer.invoke('companion-activity:action', action) as Promise<boolean>,
  },
  liveVoiceOverlay: {
    bootstrap: () => ipcRenderer.invoke('live-voice-overlay:bootstrap') as Promise<{ available: boolean }>,
    state: () => ipcRenderer.invoke('live-voice-overlay:state') as Promise<{ available: boolean }>,
    action: (action: string) => ipcRenderer.invoke('live-voice-overlay:action', action) as Promise<boolean>,
  },
  liveVoice: {
    onToggle: (cb: () => void) => {
      const listener = () => cb();
      ipcRenderer.on('live-voice:toggle', listener);
      return () => ipcRenderer.removeListener('live-voice:toggle', listener);
    },
  },
  pluginView: {
    open: (pluginDir: string) => ipcRenderer.invoke('plugin-view:open', { pluginDir }) as Promise<string>,
    close: (id: string) => ipcRenderer.invoke('plugin-view:close', id) as Promise<boolean>,
    send: (targetId: string | undefined, data: unknown) => ipcRenderer.send('plugin-view:message', { targetId, data }),
    onClosed: (cb: (id: string) => void) => {
      const listener = (_e: unknown, id: string) => cb(id);
      ipcRenderer.on('plugin-view:closed', listener);
      return () => ipcRenderer.removeListener('plugin-view:closed', listener);
    },
  },
  inAppBrowser: {
    navigate: (url: string) => ipcRenderer.invoke('browser:navigate', url) as Promise<{ ok: boolean; error?: string }>,
    back: () => ipcRenderer.invoke('browser:back'),
    forward: () => ipcRenderer.invoke('browser:forward'),
    reload: () => ipcRenderer.invoke('browser:reload'),
    onState: (cb: (state: { url: string; title: string; canGoBack: boolean; canGoForward: boolean; isLoading: boolean }) => void) => {
      const listener = (_e: unknown, state: { url: string; title: string; canGoBack: boolean; canGoForward: boolean; isLoading: boolean }) => cb(state);
      ipcRenderer.on('browser:state', listener);
      return () => ipcRenderer.removeListener('browser:state', listener);
    },
  },
  canvas: {
    save: (data: unknown) => ipcRenderer.invoke('canvas:save', data) as Promise<{ ok: boolean }>,
    load: (id: string) => ipcRenderer.invoke('canvas:load', id) as Promise<unknown>,
    export: (data: unknown) => ipcRenderer.invoke('canvas:export', data) as Promise<{ ok: boolean; path?: string }>,
  },
  collaboration: {
    createSession: (input: { topic: string; participants: string[] }) =>
      ipcRenderer.invoke('collaboration:create-session', input) as Promise<{ id: string; topic: string; state: string }>,
    listSessions: () =>
      ipcRenderer.invoke('collaboration:list-sessions') as Promise<Array<{ id: string; topic: string; state: string; participants: string[] }>>,
    getSession: (id: string) =>
      ipcRenderer.invoke('collaboration:get-session', id) as Promise<{ id: string; topic: string; state: string; messages: unknown[] } | null>,
    addMessage: (sessionId: string, input: { author: string; role: string; body: string; replyTo?: string }) =>
      ipcRenderer.invoke('collaboration:add-message', sessionId, input) as Promise<unknown>,
    setState: (sessionId: string, state: string) =>
      ipcRenderer.invoke('collaboration:set-state', sessionId, state) as Promise<{ ok: boolean }>,
    addReaction: (sessionId: string, messageId: string, reaction: string) =>
      ipcRenderer.invoke('collaboration:add-reaction', sessionId, messageId, reaction) as Promise<{ ok: boolean }>,
    removeSession: (id: string) =>
      ipcRenderer.invoke('collaboration:remove-session', id) as Promise<{ ok: boolean }>,
    onMessage: (cb: (data: { sessionId: string; message: unknown }) => void) => {
      const listener = (_e: unknown, data: { sessionId: string; message: unknown }) => cb(data);
      ipcRenderer.on('discussion:message', listener);
      return () => ipcRenderer.removeListener('discussion:message', listener);
    },
    onState: (cb: (data: { sessionId: string; state: string }) => void) => {
      const listener = (_e: unknown, data: { sessionId: string; state: string }) => cb(data);
      ipcRenderer.on('discussion:state', listener);
      return () => ipcRenderer.removeListener('discussion:state', listener);
    },
  },
  notifications: {
    stateGet: () =>
      ipcRenderer.invoke('desktop-notification:state-get') as Promise<{
        enabled: boolean; agentDone: boolean; agentError: boolean; updates: boolean;
      }>,
    preferencesUpdate: (patch: Partial<{ enabled: boolean; agentDone: boolean; agentError: boolean; updates: boolean }>) =>
      ipcRenderer.invoke('desktop-notification:preferences-update', patch) as Promise<{
        enabled: boolean; agentDone: boolean; agentError: boolean; updates: boolean;
      }>,
    show: (title: string, body: string) =>
      ipcRenderer.invoke('desktop-notification:show', title, body) as Promise<boolean>,
    permissionRequest: () =>
      ipcRenderer.invoke('desktop-notification:permission-request') as Promise<{ supported: boolean }>,
    openSettings: () => ipcRenderer.invoke('desktop-notification:open-settings') as Promise<boolean>,
    registrationConfirm: () => ipcRenderer.invoke('desktop-notification:registration-confirm') as Promise<{ registered: boolean }>,
    onActivated: (cb: (info: { title: string; body: string }) => void) => {
      const listener = (_e: unknown, info: { title: string; body: string }) => cb(info);
      ipcRenderer.on('desktop-notification:activated', listener);
      return () => ipcRenderer.removeListener('desktop-notification:activated', listener);
    },
    onDismiss: (cb: (info: { title: string; body: string }) => void) => {
      const listener = (_e: unknown, info: { title: string; body: string }) => cb(info);
      ipcRenderer.on('desktop-notification:dismiss', listener);
      return () => ipcRenderer.removeListener('desktop-notification:dismiss', listener);
    },
  },
  deepLink: {
    actionGet: () =>
      ipcRenderer.invoke('deep-link:action-get') as Promise<{ action: string; payload: Record<string, string> } | null>,
    actionDecide: (decision: 'accept' | 'ignore') =>
      ipcRenderer.invoke('deep-link:action-decide', decision) as Promise<boolean>,
    onAction: (cb: (action: { action: string; payload: Record<string, string> }) => void) => {
      const listener = (_e: unknown, action: { action: string; payload: Record<string, string> }) => cb(action);
      ipcRenderer.on('deep-link:action-changed', listener);
      return () => ipcRenderer.removeListener('deep-link:action-changed', listener);
    },
  },
  systemFileOpen: {
    get: () => ipcRenderer.invoke('system-file-open:get') as Promise<string[]>,
    acknowledge: (paths: string[]) => ipcRenderer.invoke('system-file-open:acknowledge', paths) as Promise<boolean>,
    onChanged: (cb: (paths: string[]) => void) => {
      const listener = (_e: unknown, data: { paths: string[] }) => cb(data.paths);
      ipcRenderer.on('system-file-open:changed', listener);
      return () => ipcRenderer.removeListener('system-file-open:changed', listener);
    },
  },
  filePreview: {
    resolvePathKind: (p: string) =>
      ipcRenderer.invoke('file-preview:resolve-path-kind', p) as Promise<{ kind: string; path: string }>,
    readText: (p: string) =>
      ipcRenderer.invoke('file-preview:read-text', p) as Promise<{ ok: boolean; text?: string; truncated?: boolean; error?: string }>,
    readImage: (p: string) =>
      ipcRenderer.invoke('file-preview:read-image', p) as Promise<{ ok: boolean; dataUrl?: string; error?: string }>,
    writeText: (p: string, content: string) =>
      ipcRenderer.invoke('file-preview:write-text', p, content) as Promise<{ ok: boolean; error?: string }>,
  },
  chatAttachment: {
    pick: () =>
      ipcRenderer.invoke('chat-attachment:pick') as Promise<Array<{ path: string; dataUrl: string; name: string }>>,
    stageImage: (p: string) =>
      ipcRenderer.invoke('chat-attachment:stage-image', p) as Promise<{ ok: boolean; dataUrl?: string; name?: string; error?: string }>,
    previewImage: (p: string) =>
      ipcRenderer.invoke('chat-attachment:preview-image', p) as Promise<{ ok: boolean; dataUrl?: string; error?: string }>,
    materialize: (dataUrl: string, name: string) =>
      ipcRenderer.invoke('chat-attachment:materialize', dataUrl, name) as Promise<{ ok: boolean; path?: string; error?: string }>,
    nativeDrop: (paths: string[]) =>
      ipcRenderer.invoke('chat-attachment:native-drop', paths) as Promise<Array<{ path: string; dataUrl?: string; name?: string; ok: boolean }>>,
    clipboardImage: () =>
      ipcRenderer.invoke('chat-attachment:clipboard-image') as Promise<{ ok: boolean; dataUrl?: string; name?: string; error?: string }>,
  },
  feedback: {
    captureScreenshot: () =>
      ipcRenderer.invoke('feedback:capture-screenshot') as Promise<{ ok: boolean; path?: string; error?: string }>,
    exportDiagnosticPackage: () =>
      ipcRenderer.invoke('feedback:export-diagnostic-package') as Promise<{ ok: boolean; path?: string; error?: string }>,
    revealDiagnosticPackage: (p: string) =>
      ipcRenderer.invoke('feedback:reveal-diagnostic-package', p) as Promise<boolean>,
    submit: (input: { subject?: string; body?: string; contact?: string }) =>
      ipcRenderer.invoke('feedback:submit', input) as Promise<{ ok: boolean; path?: string; error?: string }>,
  },
  attention: {
    request: (input: { source: string; title: string; body?: string }) =>
      ipcRenderer.invoke('attention:request', input) as Promise<{ id: string; source: string; title: string; body?: string; at: number; read: boolean }>,
    sourcesList: () => ipcRenderer.invoke('attention:sources-list') as Promise<string[]>,
    unread: () => ipcRenderer.invoke('attention:changed') as Promise<{ unread: number }>,
    inboxList: () => ipcRenderer.invoke('local-inbox:list') as Promise<Array<{ id: string; source: string; title: string; body?: string; at: number; read: boolean }>>,
    markRead: (id: string) => ipcRenderer.invoke('local-inbox:mark-read', id) as Promise<boolean>,
    readSummary: () =>
      ipcRenderer.invoke('local-inbox:read-summary') as Promise<{
        unread: number; total: number; latest: { id: string; source: string; title: string; body?: string; at: number; read: boolean } | null;
      }>,
    onChanged: (cb: (data: { unread: number; latest?: unknown }) => void) => {
      const listener = (_e: unknown, data: { unread: number; latest?: unknown }) => cb(data);
      ipcRenderer.on('attention:changed', listener);
      return () => ipcRenderer.removeListener('attention:changed', listener);
    },
    badgeCountReport: (count: number) =>
      ipcRenderer.invoke('attention:badge-count-report', count) as Promise<{ unread: number; reported: number }>,
    policySet: (policy: { mutedSources?: string[] }) =>
      ipcRenderer.invoke('attention:policy-set', policy) as Promise<{ mutedSources: string[] }>,
    usageReport: () =>
      ipcRenderer.invoke('attention:usage-report') as Promise<{ total: number; unread: number; bySource: Record<string, number> }>,
  },
  promptSuggestions: {
    get: () => ipcRenderer.invoke('prompt-suggestions:get') as Promise<string[]>,
    set: (list: string[]) => ipcRenderer.invoke('prompt-suggestions-set', list) as Promise<string[]>,
    reportClick: () => ipcRenderer.invoke('prompt-suggestions:report-click') as Promise<boolean>,
  },
  evolution: {
    stats: () =>
      ipcRenderer.invoke('evolution:stats') as Promise<{
        total: number;
        success_rate: number;
        avg_cycles: number;
        avg_duration_ms: number;
        avg_tokens: number;
        patterns: Array<{ category: string; count: number; last_occurrence: string }>;
        recommendations: string[];
      }>,
    list: () =>
      ipcRenderer.invoke('evolution:list') as Promise<
        Array<{
          id: string;
          timestamp: string;
          goal: string;
          status: 'success' | 'failure' | 'partial';
          cycles: number;
          duration_ms: number;
          files_changed: number;
          total_tokens?: number;
          failure_category?: string;
          summary?: string;
        }>
      >,
    prompt: (goal?: string) => ipcRenderer.invoke('evolution:prompt', goal) as Promise<string>,
    optinGet: () =>
      ipcRenderer.invoke('evolution:optin-get') as Promise<{ enabled: boolean; enabled_at?: string; disabled_at?: string }>,
    optinSet: (enabled: boolean) => ipcRenderer.invoke('evolution:optin-set', enabled) as Promise<{ enabled: boolean }>,
    clear: () => ipcRenderer.invoke('evolution:clear') as Promise<{ ok: boolean }>,
  },
  networkDiagnostics: {
    run: (targets?: Array<{ name: string; url: string }>) =>
      ipcRenderer.invoke('network-diagnostics:run', targets) as Promise<{
        ok: boolean;
        results: Array<{ name: string; url: string; ok: boolean; status?: number; ms: number; error?: string }>;
      }>,
  },
  pet: {
    dragStart: (cursorX: number, cursorY: number) => ipcRenderer.send('pet:drag-start', cursorX, cursorY),
    dragMove: (cursorX: number, cursorY: number) => ipcRenderer.send('pet:drag-move', cursorX, cursorY),
    dragEnd: () => ipcRenderer.send('pet:drag-end'),
    reportStatus: (status: unknown) => ipcRenderer.send('pet:status-report', status),
    windowState: () => ipcRenderer.invoke('pet:window-state') as Promise<{
      open: boolean; alwaysOnTop: boolean; visible: boolean;
      bounds: { x: number; y: number; width: number; height: number } | null;
    }>,
    contextMenu: () => ipcRenderer.send('pet:context-menu'),
    onStatus: (cb: (status: unknown) => void) => {
      const listener = (_e: unknown, status: unknown) => cb(status);
      ipcRenderer.on('pet:status', listener);
      return () => ipcRenderer.removeListener('pet:status', listener);
    },
    onSettings: (cb: (settings: { desktopPetSizePercent?: number }) => void) => {
      const listener = (_e: unknown, settings: { desktopPetSizePercent?: number }) => cb(settings);
      ipcRenderer.on('pet:settings', listener);
      return () => ipcRenderer.removeListener('pet:settings', listener);
    },
  },
  tray: {
    onNavigate: (cb: (view: string) => void) => {
      const listener = (_e: unknown, view: string) => cb(view);
      ipcRenderer.on('tray:navigate', listener);
      return () => ipcRenderer.removeListener('tray:navigate', listener);
    },
  },
};

const mcpApi = {
  listTools: (id?: string) =>
    id ? ipcRenderer.invoke('mcp:tools', id) : Promise.resolve([] as unknown[]),
  callTool: (opts: { id: string; tool: string; args: Record<string, unknown> }) =>
    ipcRenderer.invoke('mcp:call', opts),
  readResource: (uri: string) => ipcRenderer.invoke('mcp:resource-read', uri),
};

const minitokAPI = {
  ...api,
  mcp: {
    ...api.mcp,
    listTools: mcpApi.listTools,
    callTool: mcpApi.callTool,
    readResource: mcpApi.readResource,
  },
};

contextBridge.exposeInMainWorld('minitok', api);
contextBridge.exposeInMainWorld('minitokAPI', minitokAPI);
export type MinitokApi = typeof api;
export type MinitokAPI = typeof minitokAPI;
