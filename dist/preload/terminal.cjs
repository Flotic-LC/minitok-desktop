'use strict';

const { ipcRenderer } = require('electron');

const TERMINAL_CREATE = 'terminal:create';
const TERMINAL_DATA = 'terminal:data';
const TERMINAL_WRITE = 'terminal:write';
const TERMINAL_RESIZE = 'terminal:resize';
const TERMINAL_KILL = 'terminal:kill';
const TERMINAL_EXIT = 'terminal:exit';

/**
 * Binary-safe terminal IPC bridge.
 * All data is transmitted as Uint8Array to avoid UTF-8 corruption of raw PTY output.
 */
const terminalAPI = {
  create(opts = {}) {
    return ipcRenderer.invoke(TERMINAL_CREATE, opts);
  },

  write(id, data) {
    const bytes = typeof data === 'string'
      ? new TextEncoder().encode(data)
      : new Uint8Array(data);
    ipcRenderer.send(TERMINAL_WRITE, { id, data: Array.from(bytes) });
  },

  resize(id, cols, rows) {
    ipcRenderer.send(TERMINAL_RESIZE, { id, cols, rows });
  },

  kill(id) {
    ipcRenderer.send(TERMINAL_KILL, { id });
  },

  onData(callback) {
    const handler = (_event, { id, data }) => {
      callback(id, new Uint8Array(data));
    };
    ipcRenderer.on(TERMINAL_DATA, handler);
    return () => ipcRenderer.removeListener(TERMINAL_DATA, handler);
  },

  onExit(callback) {
    const handler = (_event, { id, exitCode }) => {
      callback(id, exitCode);
    };
    ipcRenderer.on(TERMINAL_EXIT, handler);
    return () => ipcRenderer.removeListener(TERMINAL_EXIT, handler);
  },
};

module.exports = terminalAPI;
