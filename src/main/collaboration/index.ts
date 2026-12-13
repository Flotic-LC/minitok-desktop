import { ipcMain, BrowserWindow } from 'electron';
import { CollaborationSessionManager } from './session.js';
import { PeerRelay } from './peer-relay.js';

const sessionManager = new CollaborationSessionManager();
const peerRelay = new PeerRelay();

sessionManager.on('message-added', (data: { sessionId: string; message: unknown }) => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('discussion:message', data);
  }
  peerRelay.notifyMessage(data.sessionId, data.message as Parameters<typeof peerRelay.notifyMessage>[1]);
});

sessionManager.on('state-changed', (data: { sessionId: string; state: string }) => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('discussion:state', data);
  }
  peerRelay.notifyState(data.sessionId, data.state);
});

export function registerCollaborationIpc(): void {
  ipcMain.handle('collaboration:create-session', (_e, input: { topic: string; participants: string[] }) => {
    return sessionManager.create(input.topic, input.participants);
  });

  ipcMain.handle('collaboration:list-sessions', () => {
    return sessionManager.list();
  });

  ipcMain.handle('collaboration:get-session', (_e, id: string) => {
    return sessionManager.get(id);
  });

  ipcMain.handle('collaboration:add-message', (_e, sessionId: string, input: { author: string; role: string; body: string; replyTo?: string }) => {
    const msg = sessionManager.addMessage(sessionId, {
      author: input.author,
      role: input.role as 'agent' | 'user' | 'moderator',
      body: input.body,
      replyTo: input.replyTo,
    });
    if (!msg) throw new Error(`session not found: ${sessionId}`);
    return msg;
  });

  ipcMain.handle('collaboration:set-state', (_e, sessionId: string, state: string) => {
    const ok = sessionManager.setState(sessionId, state as 'idle' | 'discussing' | 'voting' | 'resolved');
    return { ok };
  });

  ipcMain.handle('collaboration:add-reaction', (_e, sessionId: string, messageId: string, reaction: string) => {
    const ok = sessionManager.addReaction(sessionId, messageId, reaction);
    return { ok };
  });

  ipcMain.handle('collaboration:remove-session', (_e, id: string) => {
    const ok = sessionManager.remove(id);
    return { ok };
  });
}

export { sessionManager, peerRelay };
