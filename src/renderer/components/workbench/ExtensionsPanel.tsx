import { useCallback, useEffect, useState } from 'react';
import { Plug, Power, RefreshCw, Trash2, Wrench, Plus } from 'lucide-react';

interface ServerRow {
  config: McpServerConfig;
  running: boolean;
  tools: McpToolDef[];
  error?: string;
}

const EMPTY_FORM = { id: '', label: '', command: '', args: '' };

export function ExtensionsPanel() {
  const [rows, setRows] = useState<ServerRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [toolResult, setToolResult] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const refresh = useCallback(async () => {
    const configs = await window.minitok.mcp.listConfigs();
    const status = await window.minitok.mcp.status();
    const next: ServerRow[] = configs.map((c) => ({
      config: c,
      running: status.find((s) => s.id === c.id)?.running ?? false,
      tools: [],
    }));
    for (const row of next) {
      if (row.running) {
        try { row.tools = await window.minitok.mcp.tools(row.config.id); } catch { /* ignore */ }
      }
    }
    setRows(next);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const toggle = async (row: ServerRow) => {
    setBusy(row.config.id);
    try {
      if (row.running) await window.minitok.mcp.disconnect(row.config.id);
      else await window.minitok.mcp.connect(row.config.id);
      await refresh();
    } catch (err) {
      setRows(prev => prev.map(r =>
        r.config.id === row.config.id
          ? { ...r, error: err instanceof Error ? err.message : String(err) }
          : r
      ));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    await window.minitok.mcp.removeConfig(id);
    await refresh();
  };

  const add = async () => {
    const id = form.id.trim();
    const command = form.command.trim();
    if (!id || !command) return;
    await window.minitok.mcp.saveConfig({
      id,
      label: form.label.trim() || id,
      command,
      args: form.args.trim() ? form.args.trim().split(/\s+/) : [],
    });
    setForm(EMPTY_FORM);
    await refresh();
  };

  const callTool = async (serverId: string, tool: string) => {
    setSelected(`${serverId}/${tool}`);
    setToolResult('calling…');
    try {
      const res = await window.minitok.mcp.call({ id: serverId, tool, args: {} });
      setToolResult(JSON.stringify(res, null, 2).slice(0, 4000));
    } catch (err) {
      setToolResult(`error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="mcp-panel">
      <div className="mcp-header">
        <span className="panel-title">Extensions</span>
        <button onClick={() => void refresh()} title="Refresh"><RefreshCw size={12} /></button>
      </div>

      <div className="ext-form">
        <input placeholder="id" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} />
        <input placeholder="label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        <input
          placeholder="command (e.g. npx)"
          value={form.command}
          onChange={(e) => setForm({ ...form, command: e.target.value })}
        />
        <input
          placeholder="args (space separated)"
          value={form.args}
          onChange={(e) => setForm({ ...form, args: e.target.value })}
        />
        <button
          className="ext-add"
          onClick={() => void add()}
          disabled={!form.id.trim() || !form.command.trim()}
        >
          <Plus size={12} /> Add MCP Extension
        </button>
      </div>

      <div className="mcp-list">
        {rows.length === 0 && <div className="mcp-empty">No MCP extensions configured.</div>}
        {rows.map(row => (
          <div key={row.config.id} className="mcp-server">
            <div className="mcp-server-head">
              <Plug size={14} />
              <span className="mcp-label">{row.config.label}</span>
              <span className={`pill ${row.running ? 'ok' : 'warn'}`}>
                {row.running ? 'connected' : 'offline'}
              </span>
              <div className="spacer" />
              <button
                onClick={() => void toggle(row)}
                disabled={busy === row.config.id}
                title={row.running ? 'Disconnect' : 'Connect'}
              >
                <Power size={11} />
              </button>
              <button onClick={() => void remove(row.config.id)} title="Remove">
                <Trash2 size={11} />
              </button>
            </div>
            {row.error && <div className="mcp-error">{row.error}</div>}
            {row.tools.length > 0 && (
              <div className="mcp-tools">
                {row.tools.map(t => (
                  <button
                    key={t.name}
                    className={`mcp-tool ${selected === `${row.config.id}/${t.name}` ? 'active' : ''}`}
                    onClick={() => void callTool(row.config.id, t.name)}
                    title={t.description}
                  >
                    <Wrench size={11} /> {t.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {toolResult && (
        <div className="mcp-result">
          <div className="mcp-result-title">Tool result</div>
          <pre>{toolResult}</pre>
        </div>
      )}
    </div>
  );
}
