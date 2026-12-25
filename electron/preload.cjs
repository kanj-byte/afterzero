// Minimal, read-only bridge exposed to the game as window.afterzeroDesktop.
// The game runs exactly as it does in a browser; this only identifies the desktop shell so
// future desktop-only features (Steam overlay, cloud saves) can be gated without UA sniffing.
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('afterzeroDesktop', {
  isDesktop: true,
  platform: process.platform,
  electron: process.versions.electron,
  chrome: process.versions.chrome,
});
