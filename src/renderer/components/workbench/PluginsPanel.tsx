import { useCallback, useEffect, useState } from 'react';
import { Package, Plus, RefreshCw, Play, Link2, FolderOpen, Power } from 'lucide-react';

export function PluginsPanel() {
  const [plugins, setPlugins] = useState<PluginSummary[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setPlugins(await window.minitok.plugins.list());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const addFolder = async () => {
    setBusy('add');
    try {
      const picked = await window.minitok.plugins.pickFolder();
      if (picked.canceled || !picked.path) return;
      const plugin = await window.minitok.plugins.add(picked.path);
      setLog(`Installed ${plugin.name} ${plugin.version}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (plugin: PluginSummary) => {
    setBusy(plugin.id);
    try {
      await window.minitok.plugins.enable(plugin.id, !plugin.enabled);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const applyHooks = async (plugin: PluginSummary) => {
    setBusy(plugin.id);
    try {
      const res = await window.minitok.plugins.applyHooks(plugin.id);
      setLog(`Applied ${res.added}/${res.total} hooks from ${plugin.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const runCommand = async (plugin: PluginSummary, command: PluginCommand) => {
    if (!window.confirm(`Run "${command.name}" from plugin "${plugin.name}"?\n\n${command.command}`)) return;
    setBusy(`${plugin.id}:${command.name}`);
    setResult('running…');
    try {
      const res = await window.minitok.plugins.runCommand(plugin.id, command.name);
      setResult(res.output);
    } catch (err) {
      setResult(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const registerMcp = async (plugin: PluginSummary, server: PluginMcpServer) => {
    try {
      await window.minitok.mcp.saveConfig({
        id: server.id,
        label: server.label || `${plugin.name}: ${server.id}`,
        command: server.command,
        args: server.args ?? [],
      });
      setLog(`Registered MCP server "${server.id}". Connect it in Extensions.`);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="plugins-panel">
      <div className="git-head">
        <div className="git-head-title"><Package size={14} /> Plugins <span className="settings-count">{plugins.length}</span></div>
        <div className="git-head-actions">
          <button onClick={() => void addFolder()} disabled={busy === 'add'} title="Add plugin folder">
            <Plus size={12} />
          </button>
          <button onClick={() => void refresh()} disabled={busy === 'add'} title="Refresh"><RefreshCw size={12} /></button>
        </div>
      </div>

      {log && <div className="git-log" style={{ margin: '0 12px 6px' }}>{log}</div>}
      {error && <div className="git-log" style={{ margin: '0 12px 6px', color: 'var(--tint-red)' }}>{error}</div>}

      <div className="plugin-list">
        {plugins.map((plugin) => (
          <div key={plugin.id} className={`plugin-item ${plugin.enabled ? '' : 'disabled'}`}>
            <div className="plugin-head" onClick={() => setExpanded(expanded === plugin.id ? null : plugin.id)}>
              <Package size={12} className="plugin-icon" />
              <div className="plugin-main">
                <span className="plugin-name">{plugin.name} <span className="plugin-version">v{plugin.version}</span></span>
                <span className="plugin-desc">{plugin.description || plugin.dir}</span>
              </div>
              <span className={`plugin-source ${plugin.source}`}>{plugin.source}</span>
              <button
                className="git-file-btn"
                title={plugin.enabled ? 'Disable plugin' : 'Enable plugin'}
                onClick={(e) => { e.stopPropagation(); void toggle(plugin); }}
                disabled={busy === plugin.id}
              >
                <Power size={12} />
              </button>
            </div>
            <div className="plugin-chips">
              <span>skills {plugin.skillsDirs.length}</span>
              <span>hooks {plugin.hooks.length}</span>
              <span>mcp {plugin.mcpServers.length}</span>
              <span>commands {plugin.commands.length}</span>
            </div>
            {expanded === plugin.id && (
              <div className="plugin-detail">
                <div className="plugin-detail-row">
                  <button className="git-file-btn" title="Open plugin folder" onClick={() => void window.minitok.doc.openExternal(plugin.dir)}>
                    <FolderOpen size={12} /> Open folder
                  </button>
                  <button className="git-file-btn" title="Copy hooks into Settings → Hooks" onClick={() => void applyHooks(plugin)} disabled={!plugin.hooks.length || busy === plugin.id}>
                    <Play size={12} /> Apply hooks
                  </button>
                </div>
                {plugin.hooks.length > 0 && (
                  <div className="plugin-sub">
                    <span className="plugin-sub-title">Hooks</span>
                    {plugin.hooks.map((h) => <span key={`${h.event}:${h.name}`} className="plugin-token">{h.event} · {h.name}</span>)}
                  </div>
                )}
                {plugin.mcpServers.length > 0 && (
                  <div className="plugin-sub">
                    <span className="plugin-sub-title">MCP servers</span>
                    {plugin.mcpServers.map((s) => (
                      <button key={s.id} className="git-file-btn" title={`Register MCP ${s.id}`} onClick={() => void registerMcp(plugin, s)}>
                        <Link2 size={12} /> {s.id}
                      </button>
                    ))}
                  </div>
                )}
                {plugin.commands.length > 0 && (
                  <div className="plugin-sub">
                    <span className="plugin-sub-title">Commands</span>
                    {plugin.commands.map((c) => (
                      <button
                        key={c.name}
                        className="git-file-btn"
                        title={c.description || c.command}
                        onClick={() => void runCommand(plugin, c)}
                        disabled={busy === `${plugin.id}:${c.name}`}
                      >
                        <Play size={12} /> {c.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {plugins.length === 0 && (
          <div className="git-empty">
            No plugins installed. Add a folder containing plugin.json (see Extensions docs).
          </div>
        )}
      </div>

      {result && (
        <div className="plugin-result">
          <div className="mcp-result-title">Plugin output</div>
          <pre>{result.slice(0, 8000)}</pre>
        </div>
      )}
    </div>
  );
}
