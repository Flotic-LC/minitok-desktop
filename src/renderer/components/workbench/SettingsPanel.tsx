import { useEffect, useState } from 'react';
import { FolderOpen, Save, Trash2, Plus, Play, Key, Server, Cpu, Check } from 'lucide-react';
import { Select } from '../ui/Select';

interface NotifPrefs {
  enabled: boolean;
  agentDone: boolean;
  agentError: boolean;
  updates: boolean;
}

function NotificationPrefs() {
  const [prefs, setPrefs] = useState<NotifPrefs | null>(null);
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    void window.minitok.notifications.stateGet().then(setPrefs).catch(() => setPrefs(null));
    void window.minitok.notifications.permissionRequest().then((r) => setSupported(r.supported)).catch(() => setSupported(false));
  }, []);
  const update = (patch: Partial<NotifPrefs>) => {
    void window.minitok.notifications.preferencesUpdate(patch).then(setPrefs).catch(() => { /* ignore */ });
  };
  if (!prefs) return <div className="settings-hint">Loading…</div>;
  if (!supported) return <div className="settings-hint">Desktop notifications are not supported on this system.</div>;
  return (
    <>
      <label className="settings-check">
        <span>Enable desktop notifications</span>
        <input type="checkbox" checked={prefs.enabled} onChange={(e) => update({ enabled: e.target.checked })} />
      </label>
      <label className="settings-check">
        <span>Notify when agent finishes a task</span>
        <input type="checkbox" checked={prefs.agentDone} disabled={!prefs.enabled} onChange={(e) => update({ agentDone: e.target.checked })} />
      </label>
      <label className="settings-check">
        <span>Notify on agent errors</span>
        <input type="checkbox" checked={prefs.agentError} disabled={!prefs.enabled} onChange={(e) => update({ agentError: e.target.checked })} />
      </label>
      <label className="settings-check">
        <span>Notify when updates are available</span>
        <input type="checkbox" checked={prefs.updates} disabled={!prefs.enabled} onChange={(e) => update({ updates: e.target.checked })} />
      </label>
    </>
  );
}

interface EvolutionStats {
  total: number;
  success_rate: number;
  avg_cycles: number;
  avg_duration_ms: number;
  avg_tokens: number;
  patterns: Array<{ category: string; count: number; last_occurrence: string }>;
  recommendations: string[];
}

function EvolutionSection() {
  const [stats, setStats] = useState<EvolutionStats | null>(null);
  const [optIn, setOptIn] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    void window.minitok.evolution.stats().then(setStats).catch(() => setStats(null));
    void window.minitok.evolution.optinGet().then((s) => setOptIn(s.enabled)).catch(() => { /* ignore */ });
  };
  useEffect(refresh, []);

  return (
    <>
      {stats && stats.total > 0 ? (
        <>
          <div className="settings-hint">
            {stats.total} runs · success {Math.round(stats.success_rate * 100)}% · avg {stats.avg_cycles} cycles · avg {(stats.avg_duration_ms / 1000).toFixed(1)}s
          </div>
          {stats.patterns.length > 0 && (
            <div className="settings-hint">
              Failure patterns: {stats.patterns.map((p) => `${p.category} ×${p.count}`).join(', ')}
            </div>
          )}
          {stats.recommendations.map((r) => (
            <div className="settings-hint" key={r}>• {r}</div>
          ))}
        </>
      ) : (
        <div className="settings-hint">
          No recorded agent runs yet. Outcomes are recorded locally after each agent run and injected into future prompts.
        </div>
      )}
      <label className="settings-check">
        <span>Share sanitized evolution telemetry (opt-in)</span>
        <input
          type="checkbox"
          checked={optIn}
          disabled={busy}
          onChange={(e) => {
            const v = e.target.checked;
            setBusy(true);
            void window.minitok.evolution.optinSet(v)
              .then((r) => setOptIn(r.enabled))
              .catch(() => { /* ignore */ })
              .finally(() => setBusy(false));
          }}
        />
      </label>
      <div className="settings-hint">
        Local evolution analysis always runs on this machine. Upload is disabled by default; payloads are sanitized to numeric fields only.
      </div>
      <div className="settings-row">
        <button onClick={refresh}>Refresh</button>
        <button
          onClick={() => {
            void window.minitok.evolution.clear().then(refresh);
          }}
        >
          <Trash2 size={12} /> Clear history
        </button>
      </div>
    </>
  );
}

export function SettingsPanel() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [envOverride, setEnvOverride] = useState<string | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [memInput, setMemInput] = useState('');
  const [memTags, setMemTags] = useState('');
  const [memScope, setMemScope] = useState<'global' | 'project'>('global');
  const [memBusy, setMemBusy] = useState(false);
  const [memStatus, setMemStatus] = useState('');
  const [hooks, setHooks] = useState<HookConfig[]>([]);
  const [hookName, setHookName] = useState('');
  const [hookEvent, setHookEvent] = useState<HookEvent>('tool-before');
  const [hookCommand, setHookCommand] = useState('');
  const [hookTimeout, setHookTimeout] = useState(15);
  const [hookStatus, setHookStatus] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [keychainStatus, setKeychainStatus] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newKey, setNewKey] = useState('');
  const [newMode, setNewMode] = useState<'byo' | 'local'>('byo');
  const [addStatus, setAddStatus] = useState('');
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [fetchStatus, setFetchStatus] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const fetchNewModels = async () => {
    const baseUrl = newBaseUrl.trim();
    if (!baseUrl || fetchingModels) return;
    setFetchingModels(true);
    setFetchStatus('');
    try {
      const names = await window.minitok.chat.fetchModels({
        baseUrl,
        apiKey: newKey.trim() || undefined,
        mode: newMode,
      });
      setFetchedModels(names);
      setSelectedModels(names);
      setFetchStatus(`${names.length} model(s) found — select to add.`);
    } catch (err) {
      setFetchedModels([]);
      setSelectedModels([]);
      setFetchStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setFetchingModels(false);
    }
  };

  const refreshEditingModels = async () => {
    if (!settings || !editingProvider || fetchingModels) return;
    setFetchingModels(true);
    setFetchStatus('');
    try {
      const key = await window.minitok.keychain.retrieve(editingProvider.id);
      const names = await window.minitok.chat.fetchModels({
        baseUrl: editingProvider.baseUrl,
        apiKey: key ?? undefined,
        mode: editingProvider.mode,
      });
      const updated = {
        ...settings,
        inference: {
          ...settings.inference,
          providers: {
            ...settings.inference.providers,
            [editingProvider.id]: { ...editingProvider, models: names },
          },
        },
      };
      const saved = await window.minitok.settings.set({ inference: updated.inference });
      setSettings(saved);
      window.dispatchEvent(new CustomEvent('minitok:settings-changed', { detail: saved }));
      if (editingProvider.id === settings.inference.activeProviderId) {
        setModels(names.map((n) => ({ name: n, size: 0, modified_at: '' })));
      }
      setFetchStatus(`${names.length} model(s) added.`);
    } catch (err) {
      setFetchStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setFetchingModels(false);
    }
  };

  const addProvider = async () => {
    const label = newLabel.trim();
    const baseUrl = newBaseUrl.trim();
    if (!label || !baseUrl || busy || !settings) return;
    setBusy(true);
    setAddStatus('');
    try {
      const id = `p${Date.now().toString(36)}`;
      const prov: ProviderConfig = {
        id,
        label,
        mode: newMode,
        baseUrl,
        defaultModel: newModel.trim() || selectedModels[0] || '',
        models: selectedModels.length > 0 ? selectedModels : undefined,
      };
      const saved = await window.minitok.settings.set({
        inference: {
          activeProviderId: id,
          providers: { ...settings.inference.providers, [id]: prov },
        },
      });
      let keyErr: string | null = null;
      if (newKey.trim()) {
        try {
          await window.minitok.keychain.store(id, newKey.trim());
        } catch (ke) {
          keyErr = ke instanceof Error ? ke.message : String(ke);
        }
      }
      setSettings(saved);
      window.dispatchEvent(new CustomEvent('minitok:settings-changed', { detail: saved }));
      setNewLabel('');
      setNewBaseUrl('');
      setNewModel('');
      setNewKey('');
      setFetchedModels([]);
      setSelectedModels([]);
      setFetchStatus('');
      setAddStatus(keyErr ? `Provider added, but key storage failed: ${keyErr}` : 'Provider added.');
      void window.minitok.chat.listModels().then(setModels);
    } catch (err) {
      setAddStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const refreshMemories = async () => {
    setMemories(await window.minitok.memory.list());
  };

  const refreshHooks = async () => {
    setHooks(await window.minitok.hooks.list());
  };

  const refreshWorkspace = async () => {
    const ws = await window.minitok.fs.getWorkspace();
    setWorkspace(ws);
  };

  useEffect(() => {
    void window.minitok.settings.get().then(({ envOverride: env, ...rest }) => {
      setSettings(rest);
      setEnvOverride(env);
    });
    void window.minitok.chat.listModels().then(setModels);
    void window.minitok.app.getInfo().then(setInfo);
    void refreshWorkspace();
    void window.minitok.memory.list().then(setMemories);
    void window.minitok.hooks.list().then(setHooks);
  }, []);

  const save = async () => {
    if (!settings) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const activeId = settings.inference.activeProviderId;
      const activeProv = activeId ? settings.inference.providers?.[activeId] : null;
      const saved = await window.minitok.settings.set({
        ollamaUrl: settings.ollamaUrl,
        defaultModel: activeProv?.defaultModel || settings.defaultModel,
        inference: settings.inference,
        sttUrl: settings.sttUrl,
        sttModel: settings.sttModel,
        sttLanguage: settings.sttLanguage,
        desktopPet: settings.desktopPet === true,
        desktopPetSizePercent: settings.desktopPetSizePercent ?? 100,
        desktopPetKeepOnTop: settings.desktopPetKeepOnTop !== false,
        dynamicIsland: settings.dynamicIsland !== false,
        companionActivity: settings.companionActivity === true,
      });
      setSettings(saved);
      window.dispatchEvent(new CustomEvent('minitok:settings-changed', { detail: saved }));
      setStatus('Saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const pickWorkspace = async () => {
    const picked = await window.minitok.fs.selectDirectory();
    if (!picked) return;
    await window.minitok.fs.setWorkspace(picked);
    await refreshWorkspace();
  };

  const openRecent = async (folder: string) => {
    await window.minitok.fs.setWorkspace(folder);
    await refreshWorkspace();
  };

  const clearRecent = async () => {
    if (!window.confirm('Clear the recent folders list?')) return;
    await window.minitok.fs.clearRecent();
    await refreshWorkspace();
  };

  const addMemory = async () => {
    const content = memInput.trim();
    if (!content || memBusy) return;
    setMemBusy(true);
    setMemStatus('');
    try {
      await window.minitok.memory.add({
        content,
        tags: memTags.split(',').map((t) => t.trim()).filter(Boolean),
        scope: memScope,
      });
      setMemInput('');
      setMemTags('');
      await refreshMemories();
      setMemStatus('Saved.');
    } catch (err) {
      setMemStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setMemBusy(false);
    }
  };

  const removeMemory = async (id: string) => {
    await window.minitok.memory.remove(id);
    await refreshMemories();
  };

  const clearMemories = async () => {
    if (!window.confirm('Delete all saved memories? This cannot be undone.')) return;
    await window.minitok.memory.clear();
    await refreshMemories();
  };

  const addHook = async () => {
    const command = hookCommand.trim();
    if (!command) return;
    setHookStatus('');
    try {
      await window.minitok.hooks.save({
        name: hookName.trim(),
        event: hookEvent,
        command,
        timeoutMs: hookTimeout * 1000,
      });
      setHookName('');
      setHookCommand('');
      await refreshHooks();
      setHookStatus('Hook saved.');
    } catch (err) {
      setHookStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const toggleHook = async (hook: HookConfig) => {
    try {
      await window.minitok.hooks.save({ id: hook.id, event: hook.event, enabled: !hook.enabled });
      await refreshHooks();
    } catch (err) {
      setHookStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const removeHook = async (id: string) => {
    await window.minitok.hooks.remove(id);
    await refreshHooks();
  };

  const testHookById = async (id: string) => {
    setHookStatus('Running…');
    try {
      const res = await window.minitok.hooks.test(id);
      if (!res) {
        setHookStatus('No result');
        return;
      }
      const detail = res.stderr.trim() || res.stdout.trim();
      setHookStatus(`${res.ok ? 'ok' : `exit ${res.code}`} · ${res.durationMs} ms${detail ? ` · ${detail.slice(0, 200)}` : ''}`);
    } catch (err) {
      setHookStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const saveApiKey = async () => {
    if (!settings || !editingProvider || !apiKeyInput.trim()) return;
    setKeychainStatus('Saving…');
    try {
      const result = await window.minitok.keychain.store(editingProvider.id, apiKeyInput.trim());
      setKeychainStatus(result.ok ? `Saved via ${result.method}` : 'Failed to save');
      setApiKeyInput('');
    } catch (err) {
      setKeychainStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const setActive = async (id: string) => {
    if (!settings) return;
    const saved = await window.minitok.settings.set({
      inference: { ...settings.inference, activeProviderId: id },
    });
    setSettings(saved);
    window.dispatchEvent(new CustomEvent('minitok:settings-changed', { detail: saved }));
  };

  const removeProvider = async (id: string) => {
    if (!settings) return;
    if (!window.confirm(`Delete provider "${settings.inference.providers[id]?.label || id}"?`)) return;
    const { [id]: removed, ...rest } = settings.inference.providers;
    const roleProviders = { ...(settings.inference.roleProviders ?? { plan: '', review: '', work: '', intel: '' }) };
    for (const role of Object.keys(roleProviders) as EvolutionRole[]) {
      if (roleProviders[role] === id) roleProviders[role] = '';
    }
    const removedModels = new Set(removed?.models ?? []);
    if (removed?.defaultModel) removedModels.add(removed.defaultModel);
    const survivingModels = new Set<string>();
    for (const p of Object.values(rest)) {
      for (const m of p.models ?? []) survivingModels.add(m);
      if (p.defaultModel) survivingModels.add(p.defaultModel);
    }
    const roleModels = { ...(settings.inference.roleModels ?? {}) };
    for (const role of Object.keys(roleModels) as EvolutionRole[]) {
      const cur = roleModels[role];
      if (cur && removedModels.has(cur) && !survivingModels.has(cur)) delete roleModels[role];
    }
    let activeProviderId = settings.inference.activeProviderId;
    if (activeProviderId === id) {
      activeProviderId = Object.keys(rest)[0] ?? '';
    }
    const saved = await window.minitok.settings.set({
      inference: { ...settings.inference, providers: rest, activeProviderId, roleProviders, roleModels },
    });
    setSettings(saved);
    window.dispatchEvent(new CustomEvent('minitok:settings-changed', { detail: saved }));
    if (editingId === id) setEditingId(null);
  };

  const basename = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() || p;

  const activeProvider = settings?.inference?.providers?.[settings.inference.activeProviderId];
  const editingProvider =
    settings && editingId ? settings.inference.providers[editingId] ?? null : activeProvider ?? null;

  const providerList = settings
    ? Object.values(settings.inference.providers).sort((a, b) => a.label.localeCompare(b.label))
    : [];

  const roleProviders = settings?.inference.roleProviders ?? {
    plan: '',
    review: '',
    work: '',
    intel: '',
  };
  const roleModels = settings?.inference.roleModels ?? {};

  const ROLE_LABELS: Record<EvolutionRole, string> = {
    plan: 'Plan',
    review: 'Review',
    work: 'Work',
    intel: 'Intel',
  };

  const ROLE_HINTS: Record<EvolutionRole, string> = {
    plan: 'Designs goals, breaks down tasks, picks the next step.',
    review: 'Audits diffs, catches regressions, enforces conventions.',
    work: 'Writes code, edits files, runs the main agent loop.',
    intel: 'Reads docs, searches the web, gathers context (web_search + fetch_url).',
  };

  const setRoleProvider = async (role: EvolutionRole, providerId: string) => {
    if (!settings) return;
    const next: Record<EvolutionRole, string> = {
      plan: roleProviders.plan,
      review: roleProviders.review,
      work: roleProviders.work,
      intel: roleProviders.intel,
      [role]: providerId,
    };
    const saved = await window.minitok.settings.set({
      inference: { ...settings.inference, roleProviders: next },
    });
    setSettings(saved);
    window.dispatchEvent(new CustomEvent('minitok:settings-changed', { detail: saved }));
  };

  const setRoleModel = async (role: EvolutionRole, model: string) => {
    if (!settings) return;
    const next = { ...roleModels };
    if (model) next[role] = model;
    else delete next[role];
    const saved = await window.minitok.settings.set({
      inference: { ...settings.inference, roleModels: next },
    });
    setSettings(saved);
    window.dispatchEvent(new CustomEvent('minitok:settings-changed', { detail: saved }));
  };

  const modelsForRole = (role: EvolutionRole): string[] => {
    if (!settings) return [];
    const providerId = roleProviders[role] || settings.inference.activeProviderId;
    const prov = providerId ? settings.inference.providers[providerId] : null;
    const fromRole = prov?.models ?? [];
    const all = new Set<string>();
    for (const p of Object.values(settings.inference.providers)) {
      for (const m of p.models ?? []) all.add(m);
      if (p.defaultModel) all.add(p.defaultModel);
    }
    const merged = [...fromRole];
    for (const m of all) if (!merged.includes(m)) merged.push(m);
    return merged;
  };

  return (
    <div className="settings-panel">
      <div className="settings-title">Settings</div>

      <section className="settings-section">
        <div className="settings-heading">AI Providers</div>
        {settings && providerList.length === 0 && !showAddForm && (
          <div className="settings-hint">
            No AI provider configured. Add an OpenAI-compatible endpoint or a local Ollama URL to use chat, agent, and AI commit messages.
          </div>
        )}
        {settings && providerList.length > 0 && (
          <div className="settings-provider-list">
            {providerList.map((p) => {
              const isActive = p.id === settings.inference.activeProviderId;
              const isEditing = editingId === p.id || (!editingId && isActive);
              return (
                <div
                  key={p.id}
                  className={`settings-provider-item${isEditing ? ' editing' : ''}${isActive ? ' active' : ''}`}
                  onClick={() => { setEditingId(p.id); setShowAddForm(false); }}
                >
                  <div className="settings-provider-main">
                    <div className="settings-provider-label">
                      {p.label}
                      {isActive && <span className="settings-provider-badge">active</span>}
                    </div>
                    <div className="settings-provider-meta">
                      {p.mode} · {p.baseUrl.replace(/^https?:\/\//, '')}
                      {p.defaultModel ? ` · ${p.defaultModel}` : ''}
                    </div>
                  </div>
                  <div className="settings-provider-actions" onClick={(e) => e.stopPropagation()}>
                    {!isActive && (
                      <button onClick={() => void setActive(p.id)} title="Set as active" aria-label={`Set ${p.label} as active`}>
                        <Check size={12} />
                      </button>
                    )}
                    <button onClick={() => void removeProvider(p.id)} title="Delete provider" aria-label={`Delete ${p.label}`}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {settings && (
          <button
            className="settings-provider-add"
            onClick={() => { setShowAddForm((v) => !v); setEditingId(null); }}
          >
            <Plus size={12} /> {showAddForm ? 'Cancel' : 'Add provider'}
          </button>
        )}
        {settings && showAddForm && (
          <div className="settings-provider-form">
            <label className="settings-label">Label</label>
            <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="My API" />
            <label className="settings-label">Mode</label>
            <Select
              className="search-scope"
              value={newMode}
              onChange={(v) => setNewMode(v as 'byo' | 'local')}
              aria-label="Provider mode"
              options={[
                { value: 'byo', label: 'OpenAI-compatible (BYO key)' },
                { value: 'local', label: 'Local (Ollama)' },
              ]}
            />
            <label className="settings-label">Base URL</label>
            <div className="settings-row">
              <input
                value={newBaseUrl}
                onChange={(e) => setNewBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1 or http://127.0.0.1:11434"
              />
              <button
                onClick={() => void fetchNewModels()}
                disabled={!newBaseUrl.trim() || fetchingModels}
                title="Fetch model list from this endpoint"
              >
                <Cpu size={12} /> {fetchingModels ? 'Loading…' : 'Models'}
              </button>
            </div>
            {fetchedModels.length > 0 && (
              <div className="settings-model-list" role="group" aria-label="Fetched models">
                <div className="settings-model-actions">
                  <button onClick={() => setSelectedModels(fetchedModels)} disabled={selectedModels.length === fetchedModels.length}>Select all</button>
                  <button onClick={() => setSelectedModels([])} disabled={selectedModels.length === 0}>Clear</button>
                  <span className="settings-hint">{selectedModels.length} / {fetchedModels.length} selected</span>
                </div>
                {fetchedModels.map((name) => (
                  <label key={name} className="settings-model-item">
                    <input
                      type="checkbox"
                      checked={selectedModels.includes(name)}
                      onChange={(e) =>
                        setSelectedModels((prev) =>
                          e.target.checked ? [...prev, name] : prev.filter((m) => m !== name),
                        )
                      }
                    />
                    <span>{name}</span>
                  </label>
                ))}
              </div>
            )}
            {fetchStatus && <div className="settings-hint" role="status" aria-live="polite">{fetchStatus}</div>}
            <label className="settings-label">Default model</label>
            {(() => {
              const names = [...new Set([...selectedModels, ...fetchedModels].filter(Boolean))];
              if (names.length === 0) {
                return (
                  <input
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    placeholder="e.g. qwen-4-max-thinking"
                    aria-label="Default model"
                  />
                );
              }
              if (newModel && !names.includes(newModel)) names.unshift(newModel);
              return (
                <Select
                  className="search-scope"
                  value={newModel}
                  onChange={setNewModel}
                  aria-label="Default model"
                  placeholder="(first available model)"
                  options={[
                    { value: '', label: '(first available model)' },
                    ...names.map((n) => ({ value: n, label: n })),
                  ]}
                />
              );
            })()}
            <label className="settings-label">
              <Key size={12} style={{ display: 'inline', marginRight: 4 }} />
              API Key ({newMode === 'local' ? 'optional for local' : 'required'})
            </label>
            <input
              type="password"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder={newMode === 'local' ? '(empty for local)' : 'sk-...'}
            />
            <div className="settings-row" style={{ marginTop: 8 }}>
              <button
                onClick={async () => {
                  await addProvider();
                  setShowAddForm(false);
                }}
                disabled={!newLabel.trim() || !newBaseUrl.trim() || busy}
              >
                <Plus size={12} /> Add provider
              </button>
            </div>
            {addStatus && <div className="settings-hint" role="status" aria-live="polite">{addStatus}</div>}
          </div>
        )}
        {settings && editingProvider && (
          <div className="settings-provider-form">
            <div className="settings-hint">
              Editing <strong>{editingProvider.label}</strong> · mode <strong>{editingProvider.mode}</strong>
            </div>
            <label className="settings-label">Base URL</label>
            <div className="settings-row">
              <input
                value={editingProvider.baseUrl}
                onChange={(e) => {
                  const updated = {
                    ...settings,
                    inference: {
                      ...settings.inference,
                      providers: {
                        ...settings.inference.providers,
                        [editingProvider.id]: { ...editingProvider, baseUrl: e.target.value },
                      },
                    },
                  };
                  setSettings(updated);
                }}
                placeholder="http://127.0.0.1:11434 or https://api.openai.com/v1"
              />
              <button onClick={() => void save()} disabled={busy}>
                <Save size={12} /> Save
              </button>
            </div>
            {envOverride && editingProvider.id === settings.inference.activeProviderId && (
              <div className="settings-hint">
                Environment override active: MINITOK_OLLAMA_URL={envOverride}
              </div>
            )}
            <label className="settings-label">Default model</label>
            <Select
              className="search-scope"
              value={editingProvider.defaultModel}
              onChange={(v) => {
                const updated = {
                  ...settings,
                  inference: {
                    ...settings.inference,
                    providers: {
                      ...settings.inference.providers,
                      [editingProvider.id]: { ...editingProvider, defaultModel: v },
                    },
                  },
                };
                setSettings(updated);
                void window.minitok.settings
                  .set({ inference: updated.inference })
                  .then((saved) => {
                    setSettings(saved);
                    window.dispatchEvent(new CustomEvent('minitok:settings-changed', { detail: saved }));
                    if (saved.inference.activeProviderId === editingProvider.id) {
                      void window.minitok.chat.listModels().then(setModels);
                    }
                    setStatus('Saved.');
                  })
                  .catch((err) => setError(err instanceof Error ? err.message : String(err)));
              }}
              aria-label="Default model"
              placeholder="(first available model)"
              options={(() => {
                const names = [
                  ...(editingProvider.models ?? []),
                  ...(editingProvider.id === settings.inference.activeProviderId
                    ? models.map((m) => m.name)
                    : []),
                ];
                if (editingProvider.defaultModel && !names.includes(editingProvider.defaultModel)) {
                  names.unshift(editingProvider.defaultModel);
                }
                const unique = [...new Set(names.filter(Boolean))];
                return [
                  { value: '', label: '(first available model)' },
                  ...unique.map((n) => ({ value: n, label: n })),
                ];
              })()}
            />
            <div className="settings-hint" role="status" aria-live="polite">
              {status && status}
              {error && <span style={{ color: 'var(--tint-red)' }} role="alert"> · {error}</span>}
            </div>
            <div className="settings-row">
              <button
                onClick={() => void refreshEditingModels()}
                disabled={fetchingModels}
                title="Fetch the model list from this endpoint and save it"
              >
                <Cpu size={12} /> {fetchingModels ? 'Loading…' : 'Fetch models'}
              </button>
              {editingProvider.models && editingProvider.models.length > 0 && (
                <span className="settings-hint">{editingProvider.models.length} saved</span>
              )}
            </div>
            {fetchStatus && <div className="settings-hint" role="status" aria-live="polite">{fetchStatus}</div>}

            <label className="settings-label">
              <Key size={12} style={{ display: 'inline', marginRight: 4 }} />
              API Key ({editingProvider.mode === 'local' ? 'optional for local' : 'required'})
            </label>
            <div className="settings-row">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="sk-... or leave empty for local"
              />
              <button onClick={() => void saveApiKey()} disabled={!apiKeyInput.trim()}>
                <Key size={12} /> Store
              </button>
            </div>
            {keychainStatus && <div className="settings-hint" role="status" aria-live="polite">{keychainStatus}</div>}
          </div>
        )}
      </section>

      <section className="settings-section">
        <div className="settings-heading">Evolution Roles</div>
        <div className="settings-hint">
          Assign a provider to each self-evolution role. Unassigned roles fall back to the active provider.
        </div>
        {settings && providerList.length > 0 ? (
          <div className="settings-role-grid">
            {(['plan', 'review', 'work', 'intel'] as EvolutionRole[]).map((role) => {
              const resolvedProviderId = roleProviders[role] || settings.inference.activeProviderId;
              const resolvedProvider = resolvedProviderId ? settings.inference.providers[resolvedProviderId] : null;
              const modelOptions = modelsForRole(role).map((m) => ({ value: m, label: m }));
              return (
                <div key={role} className="settings-role-row">
                  <div className="settings-role-label">
                    <strong>{ROLE_LABELS[role]}</strong>
                    <span className="settings-hint">{ROLE_HINTS[role]}</span>
                  </div>
                  <Select
                    className="search-scope"
                    value={roleProviders[role] || ''}
                    onChange={(v) => void setRoleProvider(role, v)}
                    title={`${ROLE_LABELS[role]} provider`}
                    aria-label={`${ROLE_LABELS[role]} provider`}
                    options={[
                      { value: '', label: `Active (${activeProvider?.label || 'none'})` },
                      ...providerList.map((p) => ({ value: p.id, label: p.label })),
                    ]}
                  />
                  <Select
                    className="search-scope"
                    value={roleModels[role] || ''}
                    onChange={(v) => void setRoleModel(role, v)}
                    title={`${ROLE_LABELS[role]} model`}
                    aria-label={`${ROLE_LABELS[role]} model`}
                    options={[
                      { value: '', label: `Default (${resolvedProvider?.defaultModel || 'provider default'})` },
                      ...modelOptions,
                    ]}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="settings-hint">Add at least one provider to assign roles.</div>
        )}
      </section>

      <section className="settings-section">
        <div className="settings-heading">Voice Input</div>
        <div className="settings-hint">
          Records the microphone and sends 16 kHz WAV to a local speech-to-text server (whisper.cpp /inference or an OpenAI-compatible /v1/audio/transcriptions).
        </div>
        {settings && (
          <>
            <label className="settings-label">STT endpoint</label>
            <div className="settings-row">
              <input
                value={settings.sttUrl}
                onChange={(e) => setSettings({ ...settings, sttUrl: e.target.value })}
                placeholder="http://127.0.0.1:8080/inference"
              />
              <button onClick={() => void save()} disabled={busy}>
                <Save size={12} /> Save
              </button>
            </div>
            <label className="settings-label">Model (OpenAI-compatible only)</label>
            <input
              value={settings.sttModel}
              onChange={(e) => setSettings({ ...settings, sttModel: e.target.value })}
              placeholder="whisper-1"
            />
            <label className="settings-label">Language (optional)</label>
            <input
              value={settings.sttLanguage}
              onChange={(e) => setSettings({ ...settings, sttLanguage: e.target.value })}
              placeholder="ko, en … (empty = auto)"
            />
          </>
        )}
      </section>

      <section className="settings-section">
        <div className="settings-heading">Interface</div>
        {settings && (
          <>
            <label className="settings-check">
              <span>Desktop pet (floating corner character)</span>
              <input
                type="checkbox"
                checked={settings.desktopPet === true}
                onChange={(e) => setSettings({ ...settings, desktopPet: e.target.checked })}
              />
            </label>
            <label className="settings-check">
              <span>Keep desktop pet on top</span>
              <input
                type="checkbox"
                checked={settings.desktopPetKeepOnTop !== false}
                onChange={(e) => setSettings({ ...settings, desktopPetKeepOnTop: e.target.checked })}
              />
            </label>
            <label className="settings-check">
              <span>Dynamic Island (top status pill with agent state)</span>
              <input
                type="checkbox"
                checked={settings.dynamicIsland !== false}
                onChange={(e) => setSettings({ ...settings, dynamicIsland: e.target.checked })}
              />
            </label>
            <label className="settings-check">
              <span>Companion activity (floating agent activity feed)</span>
              <input
                type="checkbox"
                checked={settings.companionActivity === true}
                onChange={(e) => setSettings({ ...settings, companionActivity: e.target.checked })}
              />
            </label>
            <label className="settings-label">Desktop pet size ({settings.desktopPetSizePercent ?? 100}%)</label>
            <input
              type="range"
              min={50}
              max={200}
              step={10}
              value={settings.desktopPetSizePercent ?? 100}
              onChange={(e) => setSettings({ ...settings, desktopPetSizePercent: Number(e.target.value) })}
            />
            <label className="settings-label">Dynamic Island auto-hide ({settings.dynamicIslandAutoHideMs ?? 2000} ms)</label>
            <input
              type="range"
              min={500}
              max={15000}
              step={500}
              value={settings.dynamicIslandAutoHideMs ?? 2000}
              onChange={(e) => setSettings({ ...settings, dynamicIslandAutoHideMs: Number(e.target.value) })}
            />
            <div className="settings-hint">Changes apply after Save. Quick Note: Ctrl+Alt+N.</div>
          </>
        )}
      </section>

      <section className="settings-section">
        <div className="settings-heading">Notifications</div>
        <NotificationPrefs />
      </section>

      <section className="settings-section">
        <div className="settings-heading">Diagnostics & Feedback</div>
        <div className="settings-row">
          <button
            onClick={async () => {
              const r = await window.minitok.feedback.captureScreenshot();
              setStatus(r.ok ? `스크린샷 저장됨: ${r.path}` : `스크린샷 실패: ${r.error}`);
            }}
          >
            스크린샷 캡처
          </button>
          <button
            onClick={async () => {
              const r = await window.minitok.feedback.exportDiagnosticPackage();
              if (r.ok && r.path) {
                await window.minitok.feedback.revealDiagnosticPackage(r.path);
                setStatus(`진단 패키지: ${r.path}`);
              } else {
                setStatus(`진단 패키지 실패: ${r.error}`);
              }
            }}
          >
            진단 패키지 내보내기
          </button>
          <button
            onClick={async () => {
              setStatus('네트워크 진단 중…');
              try {
                const r = await window.minitok.networkDiagnostics.run();
                const lines = r.results.map((x) =>
                  `${x.ok ? '✓' : '✗'} ${x.name} — ${x.ok ? `${x.status} · ${x.ms}ms` : (x.error ?? 'failed')}`,
                );
                setStatus(`네트워크 진단:\n${lines.join('\n')}`);
              } catch (err) {
                setStatus(`네트워크 진단 실패: ${err instanceof Error ? err.message : String(err)}`);
              }
            }}
          >
            네트워크 진단 실행
          </button>
        </div>
        {status && <div className="settings-hint" style={{ whiteSpace: 'pre-wrap' }}>{status}</div>}
      </section>

      <section className="settings-section">
        <div className="settings-heading">Evolution</div>
        <EvolutionSection />
      </section>

      <section className="settings-section">
        <div className="settings-heading">Workspace</div>
        <div className="settings-row">
          <input
            value={workspace?.active ?? ''}
            readOnly
            placeholder="No folder opened"
          />
          <button onClick={() => void pickWorkspace()}>
            <FolderOpen size={12} /> Add Folder
          </button>
        </div>
        {workspace && workspace.roots.length > 0 && (
          <div className="settings-hint">
            {workspace.roots.length} folder(s) in workspace
          </div>
        )}
      </section>

      {workspace && workspace.recent.length > 0 && (
        <section className="settings-section">
          <div className="settings-heading">
            Recent Folders
            <button
              className="settings-recent-clear"
              onClick={() => void clearRecent()}
              title="Clear recent"
              aria-label="Clear recent folders"
            >
              <Trash2 size={12} />
            </button>
          </div>
          <div className="settings-recent">
            {workspace.recent.map((folder) => (
              <button
                key={folder}
                className="settings-recent-item"
                onClick={() => void openRecent(folder)}
                title={folder}
              >
                <FolderOpen size={12} />
                <span>{basename(folder)}</span>
                <span className="settings-recent-path">{folder}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="settings-section">
        <div className="settings-heading">
          Memory
          <span className="settings-count">{memories.length}</span>
        </div>
        <div className="settings-hint">
          Durable preferences and project facts the agent reuses across sessions.
        </div>
        <div className="settings-row">
          <input
            value={memInput}
            onChange={(e) => setMemInput(e.target.value)}
            placeholder="e.g. User prefers concise Korean reports"
            onKeyDown={(e) => { if (e.key === 'Enter') void addMemory(); }}
          />
          <button onClick={() => void addMemory()} disabled={!memInput.trim() || memBusy}>
            <Plus size={12} /> Add
          </button>
        </div>
        <div className="settings-row">
          <input
            value={memTags}
            onChange={(e) => setMemTags(e.target.value)}
            placeholder="tags (comma separated)"
          />
          <Select
            className="search-scope"
            value={memScope}
            onChange={(v) => setMemScope(v as 'global' | 'project')}
            title="Memory scope"
            aria-label="Memory scope"
            options={[
              { value: 'global', label: 'Global' },
              { value: 'project', label: 'Project' },
            ]}
          />
        </div>
        {memStatus && <div className="settings-hint" role="status" aria-live="polite">{memStatus}</div>}
        <div className="memory-list">
          {memories.map((m) => (
            <div key={m.id} className="memory-item">
              <span className={`memory-scope ${m.scope}`}>{m.scope}</span>
              <span className="memory-content">{m.content}</span>
              <button className="memory-remove" onClick={() => void removeMemory(m.id)} title="Delete memory" aria-label="Delete memory">
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {memories.length === 0 && <div className="settings-hint">No memories yet.</div>}
        </div>
        {memories.length > 0 && (
          <button className="memory-clear" onClick={() => void clearMemories()}>
            Clear all memories
          </button>
        )}
      </section>

      <section className="settings-section">
        <div className="settings-heading">
          Hooks
          <span className="settings-count">{hooks.length}</span>
        </div>
        <div className="settings-hint">
          Run local commands on agent lifecycle events. stdin receives JSON. A non-zero exit on tool-before blocks the tool.
        </div>
        <div className="settings-row">
          <input
            value={hookName}
            onChange={(e) => setHookName(e.target.value)}
            placeholder="hook name (optional)"
          />
          <Select
            className="search-scope"
            value={hookEvent}
            onChange={(v) => setHookEvent(v as HookEvent)}
            title="Hook event"
            aria-label="Hook event"
            options={[
              { value: 'tool-before', label: 'tool-before' },
              { value: 'tool-after', label: 'tool-after' },
              { value: 'agent-start', label: 'agent-start' },
              { value: 'agent-end', label: 'agent-end' },
            ]}
          />
        </div>
        <div className="settings-row">
          <input
            value={hookCommand}
            onChange={(e) => setHookCommand(e.target.value)}
            placeholder="command (e.g. node scripts/guard.js)"
            onKeyDown={(e) => { if (e.key === 'Enter') void addHook(); }}
          />
          <input
            className="hook-timeout"
            type="number"
            min={1}
            max={60}
            value={hookTimeout}
            onChange={(e) => setHookTimeout(Number(e.target.value) || 15)}
            title="Timeout (seconds)"
            aria-label="Hook timeout in seconds"
          />
          <button onClick={() => void addHook()} disabled={!hookCommand.trim()}>
            <Plus size={12} /> Add
          </button>
        </div>
        {hookStatus && <div className="settings-hint" role="status" aria-live="polite">{hookStatus}</div>}
        <div className="hook-list">
          {hooks.map((hook) => (
            <div key={hook.id} className="hook-item">
              <input
                type="checkbox"
                checked={hook.enabled}
                onChange={() => void toggleHook(hook)}
                title="Enabled"
                aria-label="Enable hook"
              />
              <div className="hook-main">
                <span className="hook-name">
                  {hook.name} <span className="hook-event">{hook.event}</span>
                </span>
                <span className="hook-command" title={hook.command}>{hook.command}</span>
              </div>
              <button className="hook-btn" onClick={() => void testHookById(hook.id)} title="Test hook" aria-label={`Test hook ${hook.name || hook.event}`}>
                <Play size={12} />
              </button>
              <button className="hook-btn" onClick={() => void removeHook(hook.id)} title="Delete hook" aria-label={`Delete hook ${hook.name || hook.event}`}>
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {hooks.length === 0 && <div className="settings-hint">No hooks configured.</div>}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-heading">About</div>
        <div className="settings-about">
          <span>Version</span><span>{info?.version ?? '—'}</span>
          <span>Electron</span><span>{info?.electron ?? '—'}</span>
          <span>Chromium</span><span>{info?.chrome ?? '—'}</span>
          <span>Node</span><span>{info?.node ?? '—'}</span>
        </div>
      </section>
    </div>
  );
}
