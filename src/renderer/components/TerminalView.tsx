import { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

interface Tab {
  id: string;
  title: string;
}

export function TerminalView() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const termRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const unsubDataRef = useRef<(() => void) | null>(null);
  const unsubExitRef = useRef<(() => void) | null>(null);

  const createTab = useCallback(async () => {
    const id = await window.minitok.terminal.create({ cols: 80, rows: 24 });
    const title = `Shell ${tabs.length + 1}`;
    setTabs((prev) => [...prev, { id, title }]);
    setActiveTab(id);
  }, [tabs.length]);

  const closeTab = useCallback(
    async (id: string) => {
      await window.minitok.terminal.kill(id);
      setTabs((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (activeTab === id) {
          setActiveTab(next.length > 0 ? next[next.length - 1].id : null);
        }
        return next;
      });
    },
    [activeTab],
  );

  const isLight = () => window.matchMedia?.('(prefers-color-scheme: light)').matches ?? false;

  useEffect(() => {
    if (!termRef.current || !activeTab) return;

    const light = isLight();
    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: '"Cascadia Code", "Consolas", ui-monospace, monospace',
      theme: light ? {
        background: '#ffffff',
        foreground: '#1c1c1e',
        cursor: '#007aff',
        selectionBackground: '#007aff40',
      } : {
        background: '#1c1c1e',
        foreground: '#f5f5f7',
        cursor: '#0a84ff',
        selectionBackground: '#0a84ff40',
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(termRef.current);
    fit.fit();

    xtermRef.current = term;
    fitRef.current = fit;

    const unsubData = window.minitok.terminal.onData(activeTab, (data) => {
      term.write(data);
    });
    const unsubExit = window.minitok.terminal.onExit(activeTab, (code) => {
      term.write(`\r\n[Process exited with code ${code}]\r\n`);
    });
    unsubDataRef.current = unsubData;
    unsubExitRef.current = unsubExit;

    term.onData((data) => {
      void window.minitok.terminal.write(activeTab, data);
    });

    const ro = new ResizeObserver(() => {
      try {
        fit.fit();
        void window.minitok.terminal.resize(activeTab, term.cols, term.rows);
      } catch {
        // ignore during teardown
      }
    });
    ro.observe(termRef.current);

    return () => {
      ro.disconnect();
      unsubData();
      unsubExit();
      term.dispose();
      xtermRef.current = null;
      fitRef.current = null;
    };
  }, [activeTab]);

  useEffect(() => {
    if (tabs.length === 0) {
      void createTab();
    }
  }, []);

  return (
    <div className={`flex h-full flex-col ${isLight() ? "bg-white" : "bg-[#1c1c1e]"}`}>
      <div className="flex items-center gap-1 border-b border-separator px-2 py-1">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            className={`flex items-center gap-2 rounded-md px-3 py-1 text-xs cursor-pointer select-none ${
              activeTab === tab.id
                ? 'bg-bg-elevated text-text-primary'
                : 'text-text-secondary hover:bg-bg-elevated/50'
            }`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span>{tab.title}</span>
            <button
              className="ml-1 rounded-sm p-0.5 hover:bg-separator"
              onClick={(e) => {
                e.stopPropagation();
                void closeTab(tab.id);
              }}
            >
              ×
            </button>
          </div>
        ))}
        <button
          className="rounded-md px-2 py-1 text-xs text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
          onClick={() => void createTab()}
        >
          + New
        </button>
      </div>
      <div ref={termRef} className="flex-1 p-1" />
    </div>
  );
}
