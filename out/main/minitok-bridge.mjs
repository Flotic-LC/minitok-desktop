import { app, ipcMain } from 'electron';
import { registerSettingsIpc, registerKeychainIpc, getActiveProvider } from '../../minitok-system/dist/settings.js';
import { registerChatIpc } from '../../minitok-system/dist/ipc-chat.js';
import { registerAgentIpc } from '../../minitok-system/dist/ipc-agent.js';

// byok:* channels are already owned by the desktop shell (electronMain C.byok*).
// Re-registering them makes ipcMain.handle throw and kills startup (ZKn -> app.exit(1)).

let workspaceState = { active: null, roots: [] };

// Shell model IPC hangs forever without the CLI daemon; electronMain races it and
// falls back to this local catalog derived from minitok-system provider settings.
function buildLocalModels() {
  try {
    const provider = getActiveProvider();
    if (!provider) return [];
    const names = Array.isArray(provider.models) && provider.models.length > 0
      ? provider.models
      : provider.defaultModel
        ? [provider.defaultModel]
        : [];
    const providerId = provider.id || 'minitok';
    const providerLabel = provider.label || providerId;
    return [...new Set(names.filter((name) => typeof name === 'string' && name.length > 0))].map((name) => {
      const selectionKey = 'byok:' + encodeURIComponent(providerId) + '/' + encodeURIComponent(name);
      return {
        id: selectionKey,
        selectionKey,
        key: selectionKey,
        providerKey: providerId,
        providerDisplayName: providerLabel,
        modelKey: name,
        modelDisplayName: name,
        displayName: name,
        description: '',
        typeKey: null,
        typeDisplayName: '',
        source: 'user',
        status: 'ready',
        enabled: true,
        isDefault: false,
        isNew: false,
        isVision: false,
        isReasoning: false,
        efforts: [],
        supportsDisabled: false,
        tags: [],
        priceFactor: null,
        originalPriceFactor: null,
        maxInputTokens: 128000,
        maxOutputTokens: null,
        availableContextWindows: [128000],
        defaultContextWindow: 128000,
        updatedAt: 0,
        authType: null,
        byok: {
          profileId: providerId,
          modelKey: name,
          providerKey: providerId,
          providerDisplayName: providerLabel,
          executionScope: 'local-builtin-minitok',
          status: 'ready',
          isVision: false,
          isReasoning: false,
        },
      };
    });
  } catch {
    return [];
  }
}

globalThis.__minitokLocalModels = buildLocalModels;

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
