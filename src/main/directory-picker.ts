import { ipcMain, dialog, BrowserWindow } from 'electron';

export function registerDirectoryPickerIpc(): void {
  ipcMain.handle('directory-picker:pick', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? undefined;
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      properties: ['openDirectory', 'createDirectory'],
    });
    return res.canceled ? null : (res.filePaths[0] ?? null);
  });
}
