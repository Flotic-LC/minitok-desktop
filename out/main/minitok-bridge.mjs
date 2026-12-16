import { app, ipcMain } from 'electron';
import { registerSettingsIpc, registerKeychainIpc } from '../../minitok-system/dist/settings.js';
import { registerChatIpc } from '../../minitok-system/dist/ipc-chat.js';
import { registerAgentIpc } from '../../minitok-system/dist/ipc-agent.js';

// byok:* channels are already owned by the desktop shell (electronMain C.byok*).
// Re-registering them makes ipcMain.handle throw and kills startup (ZKn -> app.exit(1)).

let workspaceState = { active: null, roots: [] };

export function registerMinitokSystems() {
  console.log('[minitok-bridge] registering minitok systems');
  try {
    registerSettingsIpc();
    registerKeychainIpc();
    registerChatIpc();
    registerAgentIpc(() => workspaceState);
    console.log('[minitok-bridge] minitok systems registered');
  } catch (err) {
    console.error('[minitok-bridge] registration failed:', err);
  }
}

export function updateWorkspaceState(state) {
  workspaceState = state;
}

app.whenReady().then(() => {
  registerMinitokSystems();
});
