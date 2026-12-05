import { contextBridge, ipcRenderer } from 'electron';

// The page gets the local API address and token plus a few native helpers,
// never raw Node or Electron APIs.
const config = ipcRenderer.sendSync('wb:config') as {
  apiBase: string;
  token: string;
  about: Record<string, string>;
} | null;

if (config) {
  contextBridge.exposeInMainWorld('wb', {
    ...config,
    desktop: {
      pickFolder: (opts?: { title?: string; defaultPath?: string }) =>
        ipcRenderer.invoke('wb:pick-folder', opts) as Promise<string | null>,
      reveal: (target: string) => ipcRenderer.invoke('wb:reveal', target) as Promise<void>,
      exportPdf: (opts: { bookId: string; title: string; query: string }) =>
        ipcRenderer.invoke('wb:export-pdf', opts) as Promise<string | null>,
      printReady: () => ipcRenderer.send('wb:print-ready'),
    },
  });
}
