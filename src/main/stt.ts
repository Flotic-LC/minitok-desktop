import { ipcMain } from 'electron';
import { getSettings } from './settings.js';
import type { SttResult } from '../shared/types.js';

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

export interface SttOptions {
  url: string;
  model: string;
  language: string;
}

export async function transcribeBuffer(
  opts: SttOptions,
  wav: ArrayBuffer,
  fetchImpl: typeof fetch = fetch,
): Promise<SttResult> {
  const url = (opts.url ?? '').trim();
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, error: 'Voice endpoint is not configured. Set it in Settings → Voice Input.' };
  }
  if (!wav || wav.byteLength === 0) return { ok: false, error: 'No audio recorded' };
  if (wav.byteLength > MAX_AUDIO_BYTES) return { ok: false, error: 'Audio is too large (max 25 MB)' };

  const form = new FormData();
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav');
  form.append('response_format', 'json');
  if (/\/v1\/audio\/transcriptions/i.test(url)) {
    form.append('model', (opts.model ?? '').trim() || 'whisper-1');
  } else {
    form.append('temperature', '0.0');
  }
  const language = (opts.language ?? '').trim();
  if (language) form.append('language', language);

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(120000),
    });
    const raw = await res.text();
    if (!res.ok) {
      return { ok: false, error: `Speech service returned ${res.status}: ${raw.slice(0, 300)}` };
    }
    let parsed: unknown = null;
    try { parsed = JSON.parse(raw); } catch { /* non-JSON response */ }
    const text = parsed && typeof parsed === 'object' && typeof (parsed as { text?: unknown }).text === 'string'
      ? (parsed as { text: string }).text.trim()
      : '';
    return text ? { ok: true, text } : { ok: false, error: 'Speech service returned no text' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function registerSttIpc(): void {
  ipcMain.handle('stt:transcribe', async (_e, audio: ArrayBuffer) => {
    const settings = getSettings();
    return transcribeBuffer(
      { url: settings.sttUrl, model: settings.sttModel, language: settings.sttLanguage },
      audio,
    );
  });
}
