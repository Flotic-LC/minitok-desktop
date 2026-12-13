import { ipcMain, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { DocKind, DocReadResult } from '../shared/types.js';

const MAX_DOC_BYTES = 64 * 1024 * 1024;

const EXT_KIND: Record<string, DocKind> = {
  pdf: 'pdf',
  docx: 'docx',
  xlsx: 'xlsx',
  xls: 'xlsx',
  pptx: 'pptx',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  bmp: 'image',
  svg: 'image',
};

export function docKindOf(file: string): DocKind | null {
  const ext = file.split('.').pop()?.toLowerCase() ?? '';
  return EXT_KIND[ext] ?? null;
}

export async function readDocFile(file: string): Promise<DocReadResult> {
  const abs = path.resolve(file);
  const kind = docKindOf(abs);
  if (!kind) throw new Error(`Unsupported document type: ${path.extname(abs) || '(none)'}`);
  const stat = await fs.promises.stat(abs);
  if (!stat.isFile()) throw new Error('Not a file');
  if (stat.size > MAX_DOC_BYTES) {
    throw new Error(`Document is ${Math.round(stat.size / 1024 / 1024)} MB, over the 64 MB limit`);
  }
  const buffer = await fs.promises.readFile(abs);
  const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
  return { path: abs, name: path.basename(abs), kind, size: stat.size, data };
}

export function registerDocsIpc(): void {
  ipcMain.handle('doc:read', (_e, file: string) => readDocFile(String(file ?? '')));
  ipcMain.handle('doc:open-external', async (_e, file: string) => {
    const err = await shell.openPath(path.resolve(String(file ?? '')));
    return { ok: !err, error: err || undefined };
  });
}
