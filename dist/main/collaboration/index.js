import { ipcMain, BrowserWindow } from 'electron';
import { CollaborationSessionManager } from './session.js';
import { PeerRelay } from './peer-relay.js';
const sessionManager = new CollaborationSessionManager();
const peerRelay = new PeerRelay();
sessionManager.on('message-added', (data) => {
    for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed())
            win.webContents.send('discussion:message', data);
    }
    peerRelay.notifyMessage(data.sessionId, data.message);
});
sessionManager.on('state-changed', (data) => {
    for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed())
            win.webContents.send('discussion:state', data);
    }
    peerRelay.notifyState(data.sessionId, data.state);
});
export function registerCollaborationIpc() {
    ipcMain.handle('collaboration:create-session', (_e, input) => {
        return sessionManager.create(input.topic, input.participants);
    });
    ipcMain.handle('collaboration:list-sessions', () => {
        return sessionManager.list();
    });
    ipcMain.handle('collaboration:get-session', (_e, id) => {
        return sessionManager.get(id);
    });
    ipcMain.handle('collaboration:add-message', (_e, sessionId, input) => {
        const msg = sessionManager.addMessage(sessionId, {
            author: input.author,
            role: input.role,
            body: input.body,
            replyTo: input.replyTo,
        });
        if (!msg)
            throw new Error(`session not found: ${sessionId}`);
        return msg;
    });
    ipcMain.handle('collaboration:set-state', (_e, sessionId, state) => {
        const ok = sessionManager.setState(sessionId, state);
        return { ok };
    });
    ipcMain.handle('collaboration:add-reaction', (_e, sessionId, messageId, reaction) => {
        const ok = sessionManager.addReaction(sessionId, messageId, reaction);
        return { ok };
    });
    ipcMain.handle('collaboration:remove-session', (_e, id) => {
        const ok = sessionManager.remove(id);
        return { ok };
    });
}
export { sessionManager, peerRelay };
//# sourceMappingURL=index.js.map