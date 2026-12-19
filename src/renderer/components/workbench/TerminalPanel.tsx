import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { Plus, X } from 'lucide-react';
import '@xterm/xterm/css/xterm.css';

interface TermSession {
  id: string;
  ptyId: string;
  name: string;
  containerId: string;
  terminal?: Terminal;
  fitAddon?: FitAddon;
  cleanup?: () => void;
}

let sessionCounter = 0;

export function TerminalPanel() {
  const [sessions, setSessions] = useState<TermSession[]>([]);
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const createSession = async () => {
    sessionCounter += 1;
    const id = `term-${Date.now()}-${sessionCounter}`;
    const containerId = `term-container-${id}`;
    const ptyId = await window.minitok.terminal.create({ cols: 80, rows: 24 });

    const session: TermSession = { id, ptyId, name: `Terminal ${sessionCounter}`, containerId };
    setSessions(prev => [...prev, session]);
    setActiveSession(id);

    setTimeout(() => {
      const termDiv = document.getElementById(containerId);
      if (!termDiv) return;

      const light = window.matchMedia?.('(prefers-color-scheme: light)').matches ?? false;
      const term = new Terminal({
        cursorBlink: true,
        fontSize: 13,
        fontFamily: "ui-monospace, 'Cascadia Code', 'Consolas', monospace",
        theme: light ? {
          background: '#ffffff',
          foreground: '#1c1c1e',
          cursor: '#007aff',
          cursorAccent: '#ffffff',
          selectionBackground: 'rgba(0, 122, 255, 0.32)',
          black: '#1c1c1e',
          red: '#ff3b30',
          green: '#34c759',
          yellow: '#ff9500',
          blue: '#007aff',
          magenta: '#ff2d55',
          cyan: '#5ac8fa',
          white: '#f5f5f7',
          brightBlack: '#8e8e93',
          brightRed: '#ff6961',
          brightGreen: '#32d74b',
          brightYellow: '#ffd60a',
          brightBlue: '#409cff',
          brightMagenta: '#ff6482',
          brightCyan: '#70d7ff',
          brightWhite: '#ffffff',
        } : {
          background: '#000000',
          foreground: '#f5f5f7',
          cursor: '#0a84ff',
          cursorAccent: '#000000',
          selectionBackground: 'rgba(10, 132, 255, 0.32)',
          black: '#1c1c1e',
          red: '#ff453a',
          green: '#30d158',
          yellow: '#ff9f0a',
          blue: '#0a84ff',
          magenta: '#da8fff',
          cyan: '#64d2ff',
          white: '#f5f5f7',
          brightBlack: '#636366',
          brightRed: '#ff6961',
          brightGreen: '#32d74b',
          brightYellow: '#ffd60a',
          brightBlue: '#409cff',
          brightMagenta: '#da8fff',
          brightCyan: '#70d7ff',
          brightWhite: '#ffffff',
        },
      });
      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(termDiv);
      try { fitAddon.fit(); } catch { /* ignore */ }

      const dataUnsub = term.onData((data) => { void window.minitok.terminal.write(ptyId, data); });
      const onDataUnsub = window.minitok.terminal.onData(ptyId, (data: string) => { term.write(data); });
      const onExitUnsub = window.minitok.terminal.onExit(ptyId, () => { term.write('\r\n[Process exited]\r\n'); });

      void window.minitok.terminal.resize(ptyId, term.cols, term.rows);
      term.onResize(({ cols, rows }) => { void window.minitok.terminal.resize(ptyId, cols, rows); });

      session.terminal = term;
      session.fitAddon = fitAddon;
      session.cleanup = () => { dataUnsub.dispose(); onDataUnsub(); onExitUnsub(); term.dispose(); };
      setSessions(prev => prev.map(s => s.id === id ? session : s));
    }, 50);
  };

  const closeSession = async (id: string) => {
    const session = sessions.find(s => s.id === id);
    if (session) {
      session.cleanup?.();
      await window.minitok.terminal.kill(session.ptyId);
    }
    setSessions(prev => {
      const newSessions = prev.filter(s => s.id !== id);
      if (activeSession === id) {
        setActiveSession(newSessions.length > 0 ? newSessions[newSessions.length - 1].id : null);
      }
      return newSessions;
    });
  };

  useEffect(() => {
    if (sessions.length === 0) void createSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const session = sessions.find(s => s.id === activeSession);
      if (session?.fitAddon) try { session.fitAddon.fit(); } catch { /* ignore */ }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [sessions, activeSession]);

  useEffect(() => {
    const session = sessions.find(s => s.id === activeSession);
    if (session?.fitAddon) {
      setTimeout(() => { try { session.fitAddon?.fit(); } catch { /* ignore */ } }, 50);
    }
  }, [activeSession, sessions]);

  return (
    <div className="terminal-panel">
      <div className="terminal-tabs">
        {sessions.map(session => (
          <div
            key={session.id}
            className={`terminal-tab ${session.id === activeSession ? 'active' : ''}`}
            onClick={() => setActiveSession(session.id)}
          >
            <span>{session.name}</span>
            <button
              title="Close Terminal"
              aria-label="Close Terminal"
              onClick={(e) => { e.stopPropagation(); void closeSession(session.id); }}
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <button className="new-term-btn" onClick={() => void createSession()} title="New Terminal">
          <Plus size={14} />
        </button>
      </div>
      <div className="terminal-content" ref={containerRef}>
        {sessions.map(session => (
          <div
            key={session.id}
            id={session.containerId}
            className="terminal-instance"
            style={{ display: session.id === activeSession ? 'block' : 'none' }}
          />
        ))}
      </div>
    </div>
  );
}
