import { contextBridge, ipcRenderer } from 'electron';
const api = {
    windowCtl: {
        minimize: () => ipcRenderer.invoke('window:minimize'),
        toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
        close: () => ipcRenderer.invoke('window:close'),
        isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
        onMaximized: (cb) => {
            const listener = (_e, maximized) => cb(maximized);
            ipcRenderer.on('window:maximized', listener);
            return () => ipcRenderer.removeListener('window:maximized', listener);
        },
    },
    search: {
        query: (opts) => ipcRenderer.invoke('search:query', opts),
    },
    files: {
        list: () => ipcRenderer.invoke('files:list'),
    },
    settings: {
        get: () => ipcRenderer.invoke('settings:get'),
        set: (patch) => ipcRenderer.invoke('settings:set', patch),
    },
    quickNote: {
        get: () => ipcRenderer.invoke('quicknote:get'),
        save: (text) => ipcRenderer.invoke('quicknote:save', text),
        toggle: () => ipcRenderer.invoke('quicknote:toggle'),
        hide: () => ipcRenderer.send('quicknote:hide'),
    },
    editor: {
        getSession: () => ipcRenderer.invoke('editor:getSession'),
        setSession: (session) => ipcRenderer.invoke('editor:setSession', session),
    },
    fs: {
        getWorkspace: () => ipcRenderer.invoke('fs:getWorkspace'),
        setWorkspace: (root) => ipcRenderer.invoke('fs:setWorkspace', root),
        setActiveWorkspace: (root) => ipcRenderer.invoke('fs:setActiveWorkspace', root),
        removeWorkspace: (root) => ipcRenderer.invoke('fs:removeWorkspace', root),
        clearRecent: () => ipcRenderer.invoke('fs:clearRecent'),
        selectDirectory: () => ipcRenderer.invoke('fs:selectDirectory'),
        readDir: (path) => ipcRenderer.invoke('fs:readDir', path),
        readFile: (path) => ipcRenderer.invoke('fs:readFile', path),
        openFile: (path, line) => ipcRenderer.invoke('fs:openFile', path, line),
        saveFile: (path, content) => ipcRenderer.invoke('fs:saveFile', path, content),
        onFileOpened: (cb) => {
            const listener = (_e, file) => cb(file);
            ipcRenderer.on('fs:fileOpened', listener);
            return () => ipcRenderer.removeListener('fs:fileOpened', listener);
        },
    },
    terminal: {
        create: (opts) => ipcRenderer.invoke('terminal:create', opts ?? {}),
        write: (id, data) => ipcRenderer.invoke('terminal:write', id, data),
        resize: (id, cols, rows) => ipcRenderer.invoke('terminal:resize', id, cols, rows),
        kill: (id) => ipcRenderer.invoke('terminal:kill', id),
        onData: (id, cb) => {
            const channel = `terminal:data:${id}`;
            const listener = (_e, data) => cb(data);
            ipcRenderer.on(channel, listener);
            return () => ipcRenderer.removeListener(channel, listener);
        },
        onExit: (id, cb) => {
            const channel = `terminal:exit:${id}`;
            const listener = (_e, code) => cb(code);
            ipcRenderer.on(channel, listener);
            return () => ipcRenderer.removeListener(channel, listener);
        },
    },
    chat: {
        send: (req) => ipcRenderer.invoke('chat:send', req),
        stop: () => ipcRenderer.invoke('chat:stop'),
        listModels: () => ipcRenderer.invoke('chat:list-models'),
        onChunk: (cb) => {
            const listener = (_e, chunk) => cb(chunk);
            ipcRenderer.on('chat:chunk', listener);
            return () => ipcRenderer.removeListener('chat:chunk', listener);
        },
        onError: (cb) => {
            const listener = (_e, err) => cb(err);
            ipcRenderer.on('chat:error', listener);
            return () => ipcRenderer.removeListener('chat:error', listener);
        },
    },
    agent: {
        run: (req) => ipcRenderer.invoke('agent:run', req),
        stop: (runId) => ipcRenderer.invoke('agent:stop', runId),
        onEvent: (cb) => {
            const listener = (_e, ev) => cb(ev);
            ipcRenderer.on('agent:event', listener);
            return () => ipcRenderer.removeListener('agent:event', listener);
        },
    },
    agentHistory: {
        get: () => ipcRenderer.invoke('agent-history:get'),
        save: (messages) => ipcRenderer.invoke('agent-history:save', messages),
        clear: () => ipcRenderer.invoke('agent-history:clear'),
    },
    skills: {
        list: () => ipcRenderer.invoke('skills:list'),
        get: (id) => ipcRenderer.invoke('skills:get', id),
        openFolder: () => ipcRenderer.invoke('skills:openFolder'),
    },
    memory: {
        list: (query) => ipcRenderer.invoke('memory:list', query),
        add: (input) => ipcRenderer.invoke('memory:add', input),
        update: (id, patch) => ipcRenderer.invoke('memory:update', id, patch),
        remove: (id) => ipcRenderer.invoke('memory:delete', id),
        clear: () => ipcRenderer.invoke('memory:clear'),
        query: (opts) => ipcRenderer.invoke('memory:query', opts),
        upsert: (input) => ipcRenderer.invoke('memory:upsert', input),
    },
    git: {
        status: (root) => ipcRenderer.invoke('git:status', root),
        diff: (file, staged, root) => ipcRenderer.invoke('git:diff', file, staged, root),
        stage: (paths, root) => ipcRenderer.invoke('git:stage', paths, root),
        unstage: (paths, root) => ipcRenderer.invoke('git:unstage', paths, root),
        commit: (message, root) => ipcRenderer.invoke('git:commit', message, root),
        branches: (root) => ipcRenderer.invoke('git:branches', root),
        checkout: (name, root) => ipcRenderer.invoke('git:checkout', name, root),
        createBranch: (name, root) => ipcRenderer.invoke('git:create-branch', name, root),
        push: (root) => ipcRenderer.invoke('git:push', root),
        generateCommitMessage: (root) => ipcRenderer.invoke('git:generate-commit-message', root),
        fileAtHead: (path, root) => ipcRenderer.invoke('git:file-at-head', path, root),
        revertFile: (path, root) => ipcRenderer.invoke('git:revert-file', path, root),
        hunks: (file, staged, root) => ipcRenderer.invoke('git:hunks', file, staged, root),
        applyHunk: (file, index, action, root) => ipcRenderer.invoke('git:hunk-apply', file, index, action, root),
    },
    checkpoint: {
        list: (root) => ipcRenderer.invoke('checkpoint:list', root),
        create: (label, root) => ipcRenderer.invoke('checkpoint:create', label, root),
        restore: (id, root) => ipcRenderer.invoke('checkpoint:restore', id, root),
        delete: (id, root) => ipcRenderer.invoke('checkpoint:delete', id, root),
        diff: (id, root) => ipcRenderer.invoke('checkpoint:diff', id, root),
    },
    worktree: {
        list: () => ipcRenderer.invoke('worktree:list'),
        create: (branch) => ipcRenderer.invoke('worktree:create', branch),
        remove: (target) => ipcRenderer.invoke('worktree:remove', target),
    },
    hooks: {
        list: () => ipcRenderer.invoke('hooks:list'),
        save: (input) => ipcRenderer.invoke('hooks:save', input),
        remove: (id) => ipcRenderer.invoke('hooks:remove', id),
        test: (id) => ipcRenderer.invoke('hooks:test', id),
    },
    doc: {
        read: (path) => ipcRenderer.invoke('doc:read', path),
        openExternal: (path) => ipcRenderer.invoke('doc:open-external', path),
    },
    stt: {
        transcribe: (audio) => ipcRenderer.invoke('stt:transcribe', audio),
    },
    goals: {
        list: () => ipcRenderer.invoke('goals:list'),
        save: (input) => ipcRenderer.invoke('goals:save', input),
        remove: (id) => ipcRenderer.invoke('goals:remove', id),
        markRun: (id) => ipcRenderer.invoke('goals:mark-run', id),
    },
    issues: {
        list: (filter) => ipcRenderer.invoke('issues:list', filter),
        save: (input) => ipcRenderer.invoke('issues:save', input),
        remove: (id) => ipcRenderer.invoke('issues:remove', id),
        labels: () => ipcRenderer.invoke('issues:labels'),
    },
    plugins: {
        list: () => ipcRenderer.invoke('plugins:list'),
        pickFolder: () => ipcRenderer.invoke('plugins:pick-folder'),
        add: (dir) => ipcRenderer.invoke('plugins:add', dir),
        enable: (id, enabled) => ipcRenderer.invoke('plugins:enable', id, enabled),
        applyHooks: (id) => ipcRenderer.invoke('plugins:apply-hooks', id),
        runCommand: (id, command) => ipcRenderer.invoke('plugins:run-command', id, command),
    },
    browser: {
        normalize: (url) => ipcRenderer.invoke('browser:normalize', url),
        openExternal: (url) => ipcRenderer.invoke('browser:open-external', url),
        onOpen: (cb) => {
            const handler = (_e, payload) => cb(payload.url);
            ipcRenderer.on('browser:open', handler);
            return () => ipcRenderer.removeListener('browser:open', handler);
        },
    },
    archives: {
        list: () => ipcRenderer.invoke('archives:list'),
        create: (label) => ipcRenderer.invoke('archives:create', label),
        restore: (id) => ipcRenderer.invoke('archives:restore', id),
        remove: (id) => ipcRenderer.invoke('archives:remove', id),
    },
    mobile: {
        status: () => ipcRenderer.invoke('mobile:status'),
        start: () => ipcRenderer.invoke('mobile:start'),
        stop: () => ipcRenderer.invoke('mobile:stop'),
    },
    discussions: {
        list: () => ipcRenderer.invoke('discussions:list'),
        get: (id) => ipcRenderer.invoke('discussions:get', id),
        create: (input) => ipcRenderer.invoke('discussions:create', input),
        addMessage: (threadId, input) => ipcRenderer.invoke('discussions:add-message', threadId, input),
        setStatus: (threadId, status) => ipcRenderer.invoke('discussions:set-status', threadId, status),
        remove: (threadId) => ipcRenderer.invoke('discussions:remove', threadId),
    },
    mcp: {
        listConfigs: () => ipcRenderer.invoke('mcp:list-configs'),
        saveConfig: (config) => ipcRenderer.invoke('mcp:save-config', config),
        removeConfig: (id) => ipcRenderer.invoke('mcp:remove-config', id),
        connect: (id) => ipcRenderer.invoke('mcp:connect', id),
        disconnect: (id) => ipcRenderer.invoke('mcp:disconnect', id),
        status: () => ipcRenderer.invoke('mcp:status'),
        tools: (id) => ipcRenderer.invoke('mcp:tools', id),
        call: (opts) => ipcRenderer.invoke('mcp:call', opts),
    },
    app: {
        getVersion: () => ipcRenderer.invoke('app:getVersion'),
        getInfo: () => ipcRenderer.invoke('app:getInfo'),
    },
    dynamicIsland: {
        onUpdate: (cb) => {
            const listener = (_e, state) => cb(state);
            ipcRenderer.on('dynamic-island:update', listener);
            return () => ipcRenderer.removeListener('dynamic-island:update', listener);
        },
    },
    pluginView: {
        open: (pluginDir) => ipcRenderer.invoke('plugin-view:open', { pluginDir }),
        close: (id) => ipcRenderer.invoke('plugin-view:close', id),
        send: (targetId, data) => ipcRenderer.send('plugin-view:message', { targetId, data }),
        onClosed: (cb) => {
            const listener = (_e, id) => cb(id);
            ipcRenderer.on('plugin-view:closed', listener);
            return () => ipcRenderer.removeListener('plugin-view:closed', listener);
        },
    },
    inAppBrowser: {
        navigate: (url) => ipcRenderer.invoke('browser:navigate', url),
        back: () => ipcRenderer.invoke('browser:back'),
        forward: () => ipcRenderer.invoke('browser:forward'),
        reload: () => ipcRenderer.invoke('browser:reload'),
        onState: (cb) => {
            const listener = (_e, state) => cb(state);
            ipcRenderer.on('browser:state', listener);
            return () => ipcRenderer.removeListener('browser:state', listener);
        },
    },
    canvas: {
        save: (data) => ipcRenderer.invoke('canvas:save', data),
        load: (id) => ipcRenderer.invoke('canvas:load', id),
        export: (data) => ipcRenderer.invoke('canvas:export', data),
    },
    collaboration: {
        createSession: (input) => ipcRenderer.invoke('collaboration:create-session', input),
        listSessions: () => ipcRenderer.invoke('collaboration:list-sessions'),
        getSession: (id) => ipcRenderer.invoke('collaboration:get-session', id),
        addMessage: (sessionId, input) => ipcRenderer.invoke('collaboration:add-message', sessionId, input),
        setState: (sessionId, state) => ipcRenderer.invoke('collaboration:set-state', sessionId, state),
        addReaction: (sessionId, messageId, reaction) => ipcRenderer.invoke('collaboration:add-reaction', sessionId, messageId, reaction),
        removeSession: (id) => ipcRenderer.invoke('collaboration:remove-session', id),
        onMessage: (cb) => {
            const listener = (_e, data) => cb(data);
            ipcRenderer.on('discussion:message', listener);
            return () => ipcRenderer.removeListener('discussion:message', listener);
        },
        onState: (cb) => {
            const listener = (_e, data) => cb(data);
            ipcRenderer.on('discussion:state', listener);
            return () => ipcRenderer.removeListener('discussion:state', listener);
        },
    },
};
const mcpApi = {
    listTools: (id) => id ? ipcRenderer.invoke('mcp:tools', id) : Promise.resolve([]),
    callTool: (opts) => ipcRenderer.invoke('mcp:call', opts),
    readResource: (uri) => ipcRenderer.invoke('mcp:resource-read', uri),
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
//# sourceMappingURL=index.js.map