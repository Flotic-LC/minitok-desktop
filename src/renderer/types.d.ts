export {};

declare global {
  interface Window {
    minitok: {
      windowCtl: {
        minimize: () => Promise<void>;
        toggleMaximize: () => Promise<boolean>;
        close: () => Promise<void>;
        isMaximized: () => Promise<boolean>;
        onMaximized: (cb: (maximized: boolean) => void) => () => void;
        alwaysOnTopSet: (flag: boolean) => Promise<boolean>;
        toggleMaximized: () => Promise<boolean>;
        maximizedStateGet: () => Promise<boolean>;
        maximizableStateGet: () => Promise<boolean>;
        fullScreenStateGet: () => Promise<boolean>;
        paste: () => Promise<boolean>;
        moveToAdjacentDisplay: () => Promise<boolean>;
        setVibrancy: (v: string | null) => Promise<boolean>;
      };
      search: {
        query: (opts: {
          query: string;
          root?: string;
          scope?: 'active' | 'all';
          limit?: number;
          caseSensitive?: boolean;
          regex?: boolean;
          contextLines?: number;
        }) => Promise<SearchResponse>;
      };
      files: {
        list: () => Promise<{ root: string | null; roots: string[]; files: string[] }>;
      };
      settings: {
        get: () => Promise<AppSettings & { envOverride: string | null }>;
        set: (patch: {
          ollamaUrl?: string;
          defaultModel?: string;
          inference?: AppSettings['inference'];
          sttUrl?: string;
          sttModel?: string;
          sttLanguage?: string;
          desktopPet?: boolean;
          desktopPetSizePercent?: number;
          desktopPetKeepOnTop?: boolean;
          dynamicIsland?: boolean;
          companionActivity?: boolean;
          onboardingCompleted?: boolean;
          earnedStickers?: string[];
        }) => Promise<AppSettings>;
      };
      keychain: {
        store: (providerId: string, apiKey: string) => Promise<{ ok: boolean; method: 'keychain' | 'file' }>;
        retrieve: (providerId: string) => Promise<string | null>;
        delete: (providerId: string) => Promise<boolean>;
      };
      updater: {
        check: () => Promise<{ ok: boolean; version?: string | null; error?: string }>;
        download: () => Promise<{ ok: boolean; error?: string }>;
        install: () => Promise<{ ok: boolean }>;
        onUpdateAvailable: (cb: (info: unknown) => void) => () => void;
        onDownloadProgress: (cb: (progress: unknown) => void) => () => void;
        onUpdateDownloaded: (cb: (info: unknown) => void) => () => void;
      };
      quickNote: {
        get: () => Promise<string>;
        save: (text: string) => Promise<boolean>;
        toggle: () => Promise<boolean>;
        hide: () => void;
        list: () => Promise<QuickNoteListResult>;
        add: () => Promise<QuickNoteListResult>;
        update: (id: string, text: string) => Promise<boolean>;
        remove: (id: string) => Promise<boolean>;
        setArchived: (id: string, archived: boolean) => Promise<boolean>;
        select: (id: string) => Promise<boolean>;
        copy: (id: string) => Promise<boolean>;
        copySelection: (text: string) => Promise<boolean>;
        readClipboard: () => Promise<string>;
        deleteUndo: () => Promise<boolean>;
        showWindow: () => Promise<boolean>;
        closeWindow: () => Promise<boolean>;
        imageSave: (input: { dataUrl: string; name?: string }) => Promise<{ ok: boolean; path?: string; error?: string }>;
        viewStateGet: () => Promise<Record<string, unknown>>;
        viewStateUpdate: (state: Record<string, unknown>) => Promise<boolean>;
        windowAppearanceGet: () => Promise<{ theme: string }>;
        trackInteraction: (kind: string) => Promise<boolean>;
        onboardingRequired: () => Promise<boolean>;
        onboardingEnsure: () => Promise<boolean>;
      };
      editor: {
        getSession: () => Promise<EditorSession>;
        setSession: (session: EditorSession) => Promise<EditorSession>;
      };
      fs: {
        getWorkspace: () => Promise<WorkspaceState>;
        setWorkspace: (root: string) => Promise<{ ok: boolean; state?: WorkspaceState }>;
        setActiveWorkspace: (root: string) => Promise<{ ok: boolean; state?: WorkspaceState }>;
        removeWorkspace: (root: string) => Promise<{ ok: boolean; state?: WorkspaceState }>;
        clearRecent: () => Promise<{ ok: boolean; state?: WorkspaceState }>;
        selectDirectory: () => Promise<string | null>;
        readDir: (path: string) => Promise<FileNode[]>;
        readFile: (path: string) => Promise<string>;
        openFile: (path: string, line?: number) => Promise<{ ok: boolean; tooLarge?: boolean; size?: number }>;
        saveFile: (path: string, content: string) => Promise<{ ok: boolean }>;
        onFileOpened: (cb: (file: { path: string; content: string; line?: number | null }) => void) => () => void;
      };
      terminal: {
        create: (opts: { cols: number; rows: number }) => Promise<string>;
        write: (id: string, data: string) => Promise<{ ok: boolean }>;
        resize: (id: string, cols: number, rows: number) => Promise<{ ok: boolean }>;
        kill: (id: string) => Promise<{ ok: boolean }>;
        onData: (id: string, cb: (data: string) => void) => () => void;
        onExit: (id: string, cb: (code: number) => void) => () => void;
      };
      chat: {
        send: (req: ChatRequest) => Promise<{ messageId: string }>;
        stop: (sessionId?: string) => Promise<void>;
        listModels: () => Promise<ModelInfo[]>;
        fetchModels: (req: { baseUrl: string; apiKey?: string; mode?: string }) => Promise<string[]>;
        onChunk: (cb: (chunk: { messageId: string; sessionId?: string; delta: string; done: boolean }) => void) => () => void;
        onError: (cb: (err: { messageId: string; sessionId?: string; error: string }) => void) => () => void;
      };
      agent: {
        run: (req: AgentRunRequest) => Promise<{ runId: string }>;
        stop: (runId?: string) => Promise<void>;
        approve: (gateId: string, decision: 'approve' | 'deny' | 'always') => Promise<{ ok: boolean; error?: string }>;
        onEvent: (cb: (ev: AgentToolEvent) => void) => () => void;
        onApprovalRequest: (cb: (req: { runId: string; gateId: string; tool: string; args: string; level: string; reason: string }) => void) => () => void;
      };
      agentHistory: {
        get: () => Promise<AgentHistoryMessage[]>;
        save: (messages: AgentHistoryMessage[]) => Promise<AgentHistoryMessage[]>;
        clear: () => Promise<boolean>;
      };
      skills: {
        list: () => Promise<SkillSummary[]>;
        get: (id: string) => Promise<SkillDetail>;
        openFolder: () => Promise<{ ok: boolean; dir: string }>;
        installZip: () => Promise<{ ok: boolean; name?: string; error?: string }>;
      };
      memory: {
        list: (query?: string) => Promise<MemoryEntry[]>;
        add: (input: { content: string; tags?: string[]; scope?: 'global' | 'project' }) => Promise<MemoryEntry>;
        update: (id: string, patch: { content?: string; tags?: string[]; scope?: 'global' | 'project' }) => Promise<MemoryEntry | null>;
        remove: (id: string) => Promise<boolean>;
        clear: () => Promise<{ ok: boolean }>;
      };
      git: {
        status: (root?: string) => Promise<GitStatus>;
        diff: (file?: string, staged?: boolean, root?: string) => Promise<GitDiffResult>;
        stage: (paths: string[], root?: string) => Promise<GitCommandResult>;
        unstage: (paths: string[], root?: string) => Promise<GitCommandResult>;
        commit: (message: string, root?: string) => Promise<GitCommandResult>;
        branches: (root?: string) => Promise<GitBranch[]>;
        checkout: (name: string, root?: string) => Promise<GitCommandResult>;
        createBranch: (name: string, root?: string) => Promise<GitCommandResult>;
        push: (root?: string) => Promise<GitCommandResult>;
        generateCommitMessage: (root?: string) => Promise<GitCommitMessageResult>;
        fileAtHead: (path: string, root?: string) => Promise<{ original: string; existsAtHead: boolean }>;
        revertFile: (path: string, root?: string) => Promise<GitCommandResult>;
        hunks: (file: string, staged?: boolean, root?: string) => Promise<DiffHunk[]>;
        applyHunk: (file: string, index: number, action: HunkAction, root?: string) => Promise<GitCommandResult>;
      };
      checkpoint: {
        list: (root?: string) => Promise<CheckpointEntry[]>;
        create: (label?: string, root?: string) => Promise<CheckpointEntry>;
        restore: (id: string, root?: string) => Promise<GitCommandResult>;
        delete: (id: string, root?: string) => Promise<GitCommandResult>;
        diff: (id: string, root?: string) => Promise<GitDiffResult>;
      };
      worktree: {
        list: () => Promise<WorktreeEntry[]>;
        create: (branch: string) => Promise<WorktreeCreateResult>;
        remove: (target: string) => Promise<GitCommandResult>;
      };
      hooks: {
        list: () => Promise<HookConfig[]>;
        save: (input: { id?: string; name?: string; event: HookEvent; command?: string; enabled?: boolean; timeoutMs?: number }) => Promise<HookConfig | null>;
        remove: (id: string) => Promise<boolean>;
        test: (id: string) => Promise<HookRunResult>;
      };
      doc: {
        read: (path: string) => Promise<DocReadResult>;
        openExternal: (path: string) => Promise<{ ok: boolean; error?: string }>;
      };
      stt: {
        transcribe: (audio: ArrayBuffer) => Promise<SttResult>;
      };
      goals: {
        list: () => Promise<Goal[]>;
        save: (input: { id?: string; title?: string; description?: string; status?: GoalStatus }) => Promise<Goal | null>;
        remove: (id: string) => Promise<boolean>;
        markRun: (id: string) => Promise<Goal | null>;
        schedule: (id: string, expression: string) => Promise<{ ok: boolean; error?: string; nextRunAt?: number | null }>;
        unschedule: (id: string) => Promise<boolean>;
        schedules: () => Promise<Array<{ id: string; expression: string; nextRunAt: number | null }>>;
        ready: () => Promise<{ ok: boolean }>;
        onAutonomousRun: (cb: (ev: GoalAutonomousRunEvent) => void) => () => void;
      };
      issues: {
        list: (filter?: { status?: IssueStatus; label?: string; query?: string }) => Promise<Issue[]>;
        save: (input: {
          id?: string;
          title?: string;
          description?: string;
          status?: IssueStatus;
          priority?: IssuePriority;
          labels?: string[];
        }) => Promise<Issue | null>;
        remove: (id: string) => Promise<boolean>;
        labels: () => Promise<string[]>;
      };
      plugins: {
        list: () => Promise<PluginSummary[]>;
        pickFolder: () => Promise<{ canceled: boolean; path: string | null }>;
        add: (dir: string) => Promise<PluginSummary>;
        enable: (id: string, enabled: boolean) => Promise<boolean>;
        applyHooks: (id: string) => Promise<{ added: number; total: number }>;
        runCommand: (id: string, command: string) => Promise<PluginCommandResult>;
      };
      browser: {
        normalize: (url: string) => Promise<string | null>;
        openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
        onOpen: (cb: (url: string) => void) => () => void;
      };
      archives: {
        list: () => Promise<ArchiveEntry[]>;
        create: (label?: string) => Promise<ArchiveEntry>;
        restore: (id: string) => Promise<ArchiveRestoreResult>;
        remove: (id: string) => Promise<boolean>;
      };
      mobile: {
        status: () => Promise<MobileStatus>;
        start: () => Promise<MobileStatus>;
        stop: () => Promise<MobileStatus>;
      };
      worktrees: {
        list: () => Promise<Array<{ path: string; branch: string | null; head: string; current: boolean }>>;
        add: (name: string) => Promise<{ ok: boolean; error?: string }>;
        remove: (path: string) => Promise<{ ok: boolean; error?: string }>;
      };
      discussions: {
        list: () => Promise<DiscussionThread[]>;
        get: (id: string) => Promise<DiscussionThreadDetail>;
        create: (input: { title: string; author?: string; body?: string }) => Promise<DiscussionThreadDetail>;
        addMessage: (threadId: string, input: { author?: string; body: string }) => Promise<DiscussionMessage>;
        setStatus: (threadId: string, status: 'open' | 'closed') => Promise<DiscussionThread>;
        remove: (threadId: string) => Promise<boolean>;
      };
      mcp: {
        listConfigs: () => Promise<McpServerConfig[]>;
        saveConfig: (config: McpServerConfig) => Promise<{ ok: boolean }>;
        removeConfig: (id: string) => Promise<{ ok: boolean }>;
        connect: (id: string) => Promise<{ ok: boolean }>;
        disconnect: (id: string) => Promise<{ ok: boolean }>;
        status: () => Promise<Array<{ id: string; running: boolean }>>;
        tools: (id: string) => Promise<McpToolDef[]>;
        call: (opts: { id: string; tool: string; args: Record<string, unknown> }) => Promise<unknown>;
      };
      app: {
        getVersion: () => Promise<string>;
        getInfo: () => Promise<AppInfo>;
        aboutDialogOpen: () => Promise<boolean>;
        getPlatformInfo: () => Promise<{ platform: string; arch: string; version: string; electron: string; node: string; appVersion: string }>;
        getStartupState: () => Promise<{ firstLaunchSplashDismissed: boolean; releaseIntroPending: boolean }>;
        whenFirstLaunchSplashCanDismiss: () => Promise<boolean>;
        releaseIntroIsPending: () => Promise<boolean>;
        releaseIntroMarkShown: () => Promise<boolean>;
        quit: () => Promise<boolean>;
        setWindowMode: (mode: string) => Promise<boolean>;
        setApplicationLanguage: (lang: string) => Promise<boolean>;
      };
      directoryPicker: {
        pick: () => Promise<string | null>;
      };
      dataDirectory: {
        get: () => Promise<string>;
        open: () => Promise<{ ok: boolean; error?: string }>;
        select: () => Promise<string | null>;
      };
      log: {
        renderer: (entry: { level?: string; message: string; at?: number }) => Promise<boolean>;
        rendererRead: () => Promise<{ ok: boolean; text: string }>;
      };
      linkPreview: {
        get: (url: string) => Promise<{ url: string; title?: string; description?: string; favicon?: string; ok: boolean; error?: string }>;
        faviconGet: (url: string) => Promise<{ ok: boolean; favicon?: string; error?: string }>;
      };
      videoPreview: {
        validate: (p: string) => Promise<{ ok: boolean; kind: string; path?: string; size?: number; error?: string }>;
        open: (p: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
        report: (report: { path?: string; event?: string }) => Promise<{ ok: boolean; path: string; event: string }>;
        release: () => Promise<boolean>;
      };
      updateNotification: {
        get: () => Promise<{ phase: string; version?: string; skipped?: boolean }>;
        fetch: () => Promise<{ ok: boolean; state: { phase: string; version?: string; skipped?: boolean }; error?: string }>;
        interact: (action: string) => Promise<{ phase: string; version?: string; skipped?: boolean }>;
        onChanged: (cb: (state: { phase: string; version?: string; skipped?: boolean }) => void) => (() => void) | undefined;
      };
      productUpdate: {
        getState: () => Promise<{ phase: string; version?: string; skipped?: boolean }>;
        stateChanged: () => Promise<{ phase: string; version?: string; skipped?: boolean }>;
        check: () => Promise<{ ok: boolean; version?: string | null; error?: string }>;
        download: () => Promise<{ ok: boolean; error?: string }>;
        apply: () => Promise<{ ok: boolean }>;
        skip: () => Promise<{ phase: string; skipped?: boolean }>;
      };
      browserDownloads: {
        snapshotGet: () => Promise<DownloadItem[]>;
        search: (query: string) => Promise<DownloadItem[]>;
        acknowledge: (id: string) => Promise<boolean>;
        clear: () => Promise<boolean>;
        action: (input: { id?: string; action?: string }) => Promise<boolean>;
        showFolder: (p: string) => Promise<boolean>;
        configure: (patch: { maxItems?: number }) => Promise<{ maxItems: number }>;
        onChanged: (cb: (items: DownloadItem[]) => void) => (() => void) | undefined;
        onFinished: (cb: (item: DownloadItem) => void) => (() => void) | undefined;
      };
      networkProxy: {
        get: () => Promise<ProxyConfig>;
        save: (cfg: Partial<ProxyConfig>) => Promise<{ ok: boolean; config: ProxyConfig; error?: string }>;
        test: (url?: string) => Promise<{ ok: boolean; status?: number; ms: number; url: string; error?: string }>;
        restart: () => Promise<{ ok: boolean; error?: string }>;
        pacImport: (pacUrl: string) => Promise<{ ok: boolean; config?: ProxyConfig; error?: string }>;
      };
      byok: {
        providersList: () => Promise<Array<{ id: string; label: string; keyless: boolean }>>;
        configsList: () => Promise<ByokConfig[]>;
        configCreate: (input: { providerId?: string; label?: string; baseUrl?: string; model?: string }) => Promise<ByokConfig>;
        configUpdate: (id: string, patch: Partial<ByokConfig>) => Promise<ByokConfig | null>;
        configDelete: (id: string) => Promise<boolean>;
        catalogUpdateResolve: () => Promise<{ providers: Array<{ id: string; label: string; keyless: boolean }>; at: number }>;
        onConfigsChanged: (cb: (configs: ByokConfig[]) => void) => (() => void) | undefined;
      };
      voiceFnShortcut: {
        getState: () => Promise<{ enabled: boolean; combo: string; target: string }>;
        setTarget: (target: string) => Promise<{ enabled: boolean; combo: string; target: string }>;
        configure: (patch: { enabled?: boolean; combo?: string; target?: string }) => Promise<{ enabled: boolean; combo: string; target: string }>;
        openPermissionSettings: () => Promise<{ required: boolean }>;
        openConflictSettings: () => Promise<{ conflicts: unknown[] }>;
        onStateChanged: (cb: (state: { enabled: boolean; combo: string; target: string }) => void) => (() => void) | undefined;
        onPressed: (cb: (state: { enabled: boolean; combo: string; target: string }) => void) => (() => void) | undefined;
      };
      appshot: {
        getAvailability: () => Promise<{ available: boolean; supported: boolean }>;
        getShortcutState: () => Promise<{ shortcut: string; target: string; registered: boolean }>;
        configureShortcut: (patch: { shortcut?: string; target?: string }) => Promise<{ shortcut: string; target: string; registered: boolean }>;
        setTarget: (target: string) => Promise<{ shortcut: string; target: string; registered: boolean }>;
        triggerCapture: () => Promise<{ id: string; path: string; at: number } | null>;
        getPendingCaptures: () => Promise<Array<{ id: string; path: string; at: number }>>;
        dismissCapture: (id: string) => Promise<boolean>;
        cancelCapture: () => Promise<boolean>;
        onCaptureUpdated: (cb: (rec: { id: string; path: string; at: number } | null) => void) => (() => void) | undefined;
        onShortcutStateChanged: (cb: (state: { shortcut: string; target: string; registered: boolean }) => void) => (() => void) | undefined;
      };
      userMemory: {
        read: () => Promise<{
          settings: { autoCapture: boolean; promptInjection: boolean; scope: string };
          entries: Array<{ id: string; content: string; tags: string[]; scope: string; createdAt: number; updatedAt: number }>;
        }>;
        clear: () => Promise<{ ok: boolean }>;
        settingsUpdate: (patch: { autoCapture?: boolean; promptInjection?: boolean; scope?: string }) => Promise<{ autoCapture: boolean; promptInjection: boolean; scope: string }>;
        getSettings: () => Promise<{ autoCapture: boolean; promptInjection: boolean; scope: string }>;
        open: () => Promise<{ ok: boolean }>;
        onSettingsChanged: (cb: (settings: { autoCapture: boolean; promptInjection: boolean; scope: string }) => void) => (() => void) | undefined;
      };
      agentPolish: {
        polishPrompt: (text: string) => Promise<{ ok: boolean; text?: string; error?: string }>;
        explainToolCall: (payload: { tool: string; args?: unknown; result?: string }) => Promise<{ ok: boolean; text?: string; error?: string }>;
        explainWebpage: (payload: { url?: string; text?: string }) => Promise<{ ok: boolean; text?: string; error?: string }>;
      };
      dynamicIsland: {
        onUpdate: (cb: (state: { type: string; label: string; progress?: number; detail?: string }) => void) => (() => void) | undefined;
        preferencesGet: () => Promise<{ autoHideMs: number; enabled: boolean }>;
        preferencesUpdate: (patch: { autoHideMs?: number; enabled?: boolean }) => Promise<{ autoHideMs: number; enabled: boolean }>;
        state: () => Promise<{ visible: boolean }>;
        bootstrap: () => Promise<{ autoHideMs: number; enabled: boolean }>;
      };
      onboardingOverlay: {
        firstLaunchEnabledGet: () => Promise<boolean>;
        firstLaunchEnabledSet: (enabled: boolean) => Promise<boolean>;
        resetFirstLaunch: () => Promise<boolean>;
        progress: (step: number) => Promise<{ step: number }>;
        ready: () => Promise<boolean>;
        bootstrap: () => Promise<{ firstLaunchEnabled: boolean }>;
        close: () => Promise<boolean>;
        complete: () => Promise<boolean>;
        showPreview: () => Promise<boolean>;
      };
      companionActivity: {
        bootstrap: () => Promise<{ enabled: boolean; width: number }>;
        state: () => Promise<{ enabled: boolean; width: number }>;
        action: (action: string) => Promise<boolean>;
      };
      liveVoiceOverlay: {
        bootstrap: () => Promise<{ available: boolean }>;
        state: () => Promise<{ available: boolean }>;
        action: (action: string) => Promise<boolean>;
      };
      liveVoice: {
        onToggle: (cb: () => void) => (() => void) | undefined;
      };
      pluginView: {
        open: (pluginDir: string) => Promise<string>;
        close: (id: string) => Promise<boolean>;
        send: (targetId: string | undefined, data: unknown) => void;
        onClosed: (cb: (id: string) => void) => (() => void) | undefined;
      };
      inAppBrowser: {
        navigate: (url: string) => Promise<{ ok: boolean; error?: string }>;
        back: () => Promise<void>;
        forward: () => Promise<void>;
        reload: () => Promise<void>;
        onState: (cb: (state: { url: string; title: string; canGoBack: boolean; canGoForward: boolean; isLoading: boolean }) => void) => (() => void) | undefined;
      };
      canvas: {
        save: (data: unknown) => Promise<{ ok: boolean }>;
        load: (id: string) => Promise<unknown>;
        export: (data: unknown) => Promise<{ ok: boolean; path?: string }>;
      };
      memory: {
        list: (query?: string) => Promise<unknown[]>;
        add: (input: { content: string; tags?: string[]; scope?: 'global' | 'project' }) => Promise<unknown>;
        update: (id: string, patch: { content?: string; tags?: string[]; scope?: 'global' | 'project' }) => Promise<unknown>;
        remove: (id: string) => Promise<boolean>;
        clear: () => Promise<{ ok: boolean }>;
        query: (opts: { text?: string; tags?: string[]; scope?: 'global' | 'project'; limit?: number }) => Promise<unknown[]>;
        upsert: (input: { id?: string; content: string; tags?: string[]; scope?: 'global' | 'project' }) => Promise<unknown>;
      };
      collaboration: {
        createSession: (input: { topic: string; participants: string[] }) => Promise<{ id: string; topic: string; state: string }>;
        listSessions: () => Promise<Array<{ id: string; topic: string; state: string; participants: string[] }>>;
        getSession: (id: string) => Promise<{ id: string; topic: string; state: string; messages: unknown[] } | null>;
        addMessage: (sessionId: string, input: { author: string; role: string; body: string; replyTo?: string }) => Promise<unknown>;
        setState: (sessionId: string, state: string) => Promise<{ ok: boolean }>;
        addReaction: (sessionId: string, messageId: string, reaction: string) => Promise<{ ok: boolean }>;
        removeSession: (id: string) => Promise<{ ok: boolean }>;
        onMessage: (cb: (data: { sessionId: string; message: unknown }) => void) => (() => void) | undefined;
        onState: (cb: (data: { sessionId: string; state: string }) => void) => (() => void) | undefined;
      };
      notifications: {
        stateGet: () => Promise<{ enabled: boolean; agentDone: boolean; agentError: boolean; updates: boolean }>;
        preferencesUpdate: (patch: Partial<{ enabled: boolean; agentDone: boolean; agentError: boolean; updates: boolean }>) => Promise<{ enabled: boolean; agentDone: boolean; agentError: boolean; updates: boolean }>;
        show: (title: string, body: string) => Promise<boolean>;
        permissionRequest: () => Promise<{ supported: boolean }>;
        openSettings: () => Promise<boolean>;
        registrationConfirm: () => Promise<{ registered: boolean }>;
        onActivated: (cb: (info: { title: string; body: string }) => void) => (() => void) | undefined;
        onDismiss: (cb: (info: { title: string; body: string }) => void) => (() => void) | undefined;
      };
      deepLink: {
        actionGet: () => Promise<{ action: string; payload: Record<string, string> } | null>;
        actionDecide: (decision: 'accept' | 'ignore') => Promise<boolean>;
        onAction: (cb: (action: { action: string; payload: Record<string, string> }) => void) => (() => void) | undefined;
      };
      systemFileOpen: {
        get: () => Promise<string[]>;
        acknowledge: (paths: string[]) => Promise<boolean>;
        onChanged: (cb: (paths: string[]) => void) => (() => void) | undefined;
      };
      filePreview: {
        resolvePathKind: (p: string) => Promise<{ kind: string; path: string }>;
        readText: (p: string) => Promise<{ ok: boolean; text?: string; truncated?: boolean; error?: string }>;
        readImage: (p: string) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
        writeText: (p: string, content: string) => Promise<{ ok: boolean; error?: string }>;
      };
      chatAttachment: {
        pick: () => Promise<Array<{ path: string; dataUrl: string; name: string }>>;
        stageImage: (p: string) => Promise<{ ok: boolean; dataUrl?: string; name?: string; error?: string }>;
        previewImage: (p: string) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
        materialize: (dataUrl: string, name: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
        nativeDrop: (paths: string[]) => Promise<Array<{ path: string; dataUrl?: string; name?: string; ok: boolean }>>;
        clipboardImage: () => Promise<{ ok: boolean; dataUrl?: string; name?: string; error?: string }>;
      };
      feedback: {
        captureScreenshot: () => Promise<{ ok: boolean; path?: string; error?: string }>;
        exportDiagnosticPackage: () => Promise<{ ok: boolean; path?: string; error?: string }>;
        revealDiagnosticPackage: (p: string) => Promise<boolean>;
        submit: (input: { subject?: string; body?: string; contact?: string }) => Promise<{ ok: boolean; path?: string; error?: string }>;
      };
      attention: {
        request: (input: { source: string; title: string; body?: string }) => Promise<{ id: string; source: string; title: string; body?: string; at: number; read: boolean }>;
        sourcesList: () => Promise<string[]>;
        unread: () => Promise<{ unread: number }>;
        inboxList: () => Promise<Array<{ id: string; source: string; title: string; body?: string; at: number; read: boolean }>>;
        markRead: (id: string) => Promise<boolean>;
        readSummary: () => Promise<{ unread: number; total: number; latest: { id: string; source: string; title: string; body?: string; at: number; read: boolean } | null }>;
        onChanged: (cb: (data: { unread: number; latest?: unknown }) => void) => (() => void) | undefined;
        badgeCountReport: (count: number) => Promise<{ unread: number; reported: number }>;
        policySet: (policy: { mutedSources?: string[] }) => Promise<{ mutedSources: string[] }>;
        usageReport: () => Promise<{ total: number; unread: number; bySource: Record<string, number> }>;
      };
      promptSuggestions: {
        get: () => Promise<string[]>;
        set: (list: string[]) => Promise<string[]>;
        reportClick: () => Promise<boolean>;
      };
      evolution: {
        stats: () => Promise<{
          total: number;
          success_rate: number;
          avg_cycles: number;
          avg_duration_ms: number;
          avg_tokens: number;
          patterns: Array<{ category: string; count: number; last_occurrence: string }>;
          recommendations: string[];
        }>;
        list: () => Promise<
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
        >;
        prompt: (goal?: string) => Promise<string>;
        optinGet: () => Promise<{ enabled: boolean; enabled_at?: string; disabled_at?: string }>;
        optinSet: (enabled: boolean) => Promise<{ enabled: boolean }>;
        clear: () => Promise<{ ok: boolean }>;
      };
      networkDiagnostics: {
        run: (targets?: Array<{ name: string; url: string }>) => Promise<{
          ok: boolean;
          results: Array<{ name: string; url: string; ok: boolean; status?: number; ms: number; error?: string }>;
        }>;
      };
      pet: {
        dragStart: (cursorX: number, cursorY: number) => void;
        dragMove: (cursorX: number, cursorY: number) => void;
        dragEnd: () => void;
        reportStatus: (status: unknown) => void;
        windowState: () => Promise<{
          open: boolean; alwaysOnTop: boolean; visible: boolean;
          bounds: { x: number; y: number; width: number; height: number } | null;
        }>;
        contextMenu: () => void;
        onStatus: (cb: (status: unknown) => void) => () => void;
        onSettings: (cb: (settings: { desktopPetSizePercent?: number }) => void) => () => void;
      };
      tray: {
        onNavigate: (cb: (view: string) => void) => (() => void) | undefined;
      };
    };
  }

  interface ProviderConfig {
    id: string;
    label: string;
    mode: 'byo' | 'local' | 'proxy';
    baseUrl: string;
    apiKey?: string;
    defaultModel: string;
    models?: string[];
  }

  type EvolutionRole = 'plan' | 'review' | 'work' | 'intel';

  interface AppSettings {
    ollamaUrl: string;
    defaultModel: string;
    inference: {
      activeProviderId: string;
      providers: Record<string, ProviderConfig>;
      roleProviders?: Record<EvolutionRole, string>;
      roleModels?: Partial<Record<EvolutionRole, string>>;
    };
    sttUrl: string;
    sttModel: string;
    sttLanguage: string;
    desktopPet: boolean;
    desktopPetSizePercent: number;
    desktopPetX?: number;
    desktopPetY?: number;
    desktopPetKeepOnTop: boolean;
    dynamicIsland: boolean;
    dynamicIslandAutoHideMs: number;
    companionActivity: boolean;
    companionActivityWidth: number;
    onboardingCompleted: boolean;
    earnedStickers: string[];
  }

  interface SttResult {
    ok: boolean;
    text?: string;
    error?: string;
  }

  type GoalStatus = 'active' | 'done' | 'paused';

  interface Goal {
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

  interface GoalAutonomousRunEvent {
    goalId: string;
    title: string;
    task: string;
    scheduledAt: number;
  }

  type IssueStatus = 'open' | 'closed';
  type IssuePriority = 'low' | 'normal' | 'high';

  interface Issue {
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

  type PluginSource = 'user' | 'workspace' | 'registered';

  interface PluginCommand {
    name: string;
    command: string;
    description?: string;
  }

  interface PluginMcpServer {
    id: string;
    label?: string;
    command: string;
    args?: string[];
  }

  interface PluginHookSpec {
    name: string;
    event: HookEvent;
    command: string;
    enabled?: boolean;
    timeoutMs?: number;
  }

  interface PluginSummary {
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

  interface PluginCommandResult {
    ok: boolean;
    output: string;
  }

  interface ArchiveEntry {
    id: string;
    label: string;
    root: string;
    createdAt: number;
    size: number;
    fileCount: number;
  }

  interface ArchiveRestoreResult {
    ok: boolean;
    restored: number;
    output: string;
  }

  interface MobileStatus {
    running: boolean;
    port: number;
    token: string;
    urls: string[];
    startedAt: number | null;
  }

  interface DiscussionMessage {
    id: string;
    threadId: string;
    author: string;
    body: string;
    createdAt: number;
  }

  interface DiscussionThread {
    id: string;
    title: string;
    author: string;
    status: 'open' | 'closed';
    createdAt: number;
    updatedAt: number;
    messageCount: number;
  }

  interface DiscussionThreadDetail extends DiscussionThread {
    messages: DiscussionMessage[];
  }

  interface AppInfo {
    version: string;
    electron: string;
    node: string;
    chrome: string;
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

  interface EditorSession {
    files: string[];
    active: string | null;
  }

  interface WorkspaceState {
    roots: string[];
    active: string | null;
    recent: string[];
  }

  interface SearchMatch {
    line: number;
    text: string;
    contextBefore: string[];
    contextAfter: string[];
  }

  interface SearchFileResult {
    path: string;
    name: string;
    matches: SearchMatch[];
  }

  interface SearchResponse {
    root: string;
    roots?: string[];
    query: string;
    files: SearchFileResult[];
    truncated: boolean;
    scanned: number;
    elapsedMs: number;
  }

  interface McpServerConfig {
    id: string;
    label: string;
    command?: string;
    args?: string[];
    cwd?: string;
    env?: Record<string, string>;
  }

  interface McpToolDef {
    name: string;
    description?: string;
    inputSchema?: Record<string, unknown>;
  }

  interface ChatRequest {
    model: string;
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    system?: string;
    sessionId?: string;
    messageId?: string;
  }

  interface AgentHistoryMessage {
    role: 'user' | 'assistant';
    content: string;
  }

  interface AgentRunRequest {
    model: string;
    task: string;
    history?: AgentHistoryMessage[];
    allowWrite?: boolean;
    maxRounds?: number;
    skillId?: string;
    runId?: string;
  }

  interface SkillSummary {
    id: string;
    name: string;
    description: string;
    path: string;
    dir: string;
    scope: 'user' | 'workspace';
  }

  interface SkillReference {
    path: string;
    size: number;
  }

  interface SkillDetail extends SkillSummary {
    content: string;
    references: SkillReference[];
  }

  interface MemoryEntry {
    id: string;
    content: string;
    tags: string[];
    scope: 'global' | 'project';
    createdAt: number;
    updatedAt: number;
  }

  interface GitFileEntry {
    path: string;
    status: string;
    staged: boolean;
  }

  interface GitStatus {
    isRepo: boolean;
    branch: string | null;
    upstream: string | null;
    ahead: number;
    behind: number;
    files: GitFileEntry[];
  }

  interface GitBranch {
    name: string;
    current: boolean;
  }

  interface GitDiffResult {
    ok: boolean;
    text: string;
  }

  interface GitCommandResult {
    ok: boolean;
    output: string;
  }

  interface GitCommitMessageResult {
    ok: boolean;
    message?: string;
    error?: string;
  }
  interface CheckpointEntry {
    id: string;
    sha: string;
    label: string;
    createdAt: number;
  }
  interface WorktreeEntry {
    path: string;
    branch: string | null;
    head: string;
    current: boolean;
  }
  interface WorktreeCreateResult {
    ok: boolean;
    output: string;
    path?: string;
  }

  type HookEvent = 'agent-start' | 'tool-before' | 'tool-after' | 'agent-end';

  interface HookConfig {
    id: string;
    name: string;
    event: HookEvent;
    command: string;
    enabled: boolean;
    timeoutMs: number;
  }

  interface HookRunResult {
    id: string;
    name: string;
    event: HookEvent;
    ok: boolean;
    code: number;
    stdout: string;
    stderr: string;
    durationMs: number;
  }

  interface HookRunSummary {
    blocked: boolean;
    results: HookRunResult[];
  }

  type DocKind = 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'image';

  interface DocReadResult {
    path: string;
    name: string;
    kind: DocKind;
    size: number;
    data: ArrayBuffer;
  }

  type HunkAction = 'stage' | 'unstage' | 'revert';

  interface DiffHunk {
    index: number;
    header: string;
    oldStart: number;
    oldLines: number;
    newStart: number;
    newLines: number;
    lines: string[];
  }

  interface AgentToolEvent {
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

  interface ModelInfo {
    name: string;
    size: number;
    modified_at: string;
  }

  interface FileNode {
    name: string;
    path: string;
    type: 'file' | 'directory';
    children?: FileNode[];
  }

  interface QuickNoteItem {
    id: string;
    text: string;
    createdAt: number;
    updatedAt: number;
    archived: boolean;
  }

  interface QuickNoteListResult {
    notes: QuickNoteItem[];
    activeId: string | null;
  }
}
