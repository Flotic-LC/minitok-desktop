const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pluginHost', {
  postMessage: (data) => {
    ipcRenderer.send('plugin-view:message', { data });
  },
  onMessage: (cb) => {
    const listener = (_e, message) => cb(message);
    ipcRenderer.on('plugin-view:message', listener);
    return () => ipcRenderer.removeListener('plugin-view:message', listener);
  },
});
