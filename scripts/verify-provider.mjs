import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, '..');

app.setName('minitok-desktop');

app.whenReady().then(async () => {
  try {
    const userData = app.getPath('userData');
    const settingsPath = path.join(userData, 'settings.json');
    console.log(JSON.stringify({ userData, settingsPath, exists: fs.existsSync(settingsPath) }));
    if (fs.existsSync(settingsPath)) {
      const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      console.log(JSON.stringify({ rawActive: raw?.inference?.activeProviderId, rawProviders: Object.keys(raw?.inference?.providers ?? {}) }));
    }

    const settingsUrl = pathToFileURL(path.join(repoRoot, 'dist', 'main', 'settings.js')).href;
    const gitUrl = pathToFileURL(path.join(repoRoot, 'dist', 'main', 'git.js')).href;
    const { getActiveProvider, getSettings } = await import(settingsUrl);
    const provider = getActiveProvider();
    const settings = getSettings();
    console.log(
      JSON.stringify({
        activeProviderId: settings.inference.activeProviderId,
        provider: provider
          ? {
              id: provider.id,
              label: provider.label,
              mode: provider.mode,
              baseUrl: provider.baseUrl,
              defaultModel: provider.defaultModel,
              hasApiKey: Boolean(provider.apiKey),
            }
          : null,
      }),
    );

    const { generateCommitMessage } = await import(gitUrl);
    const started = Date.now();
    const res = await generateCommitMessage(repoRoot);
    console.log(
      JSON.stringify({
        generateCommitMessage: res,
        elapsedMs: Date.now() - started,
      }),
    );
    app.exit(res.ok ? 0 : 1);
  } catch (err) {
    console.error('VERIFY_FAIL', err);
    app.exit(1);
  }
});
