// AFTERZERO desktop shell (Electron).
//
// Starts the game's own Express + WebSocket server on a free loopback port, then loads the
// built client (dist/) in a native window. The same server powers web multiplayer, so co-op
// keeps working inside the desktop build.
//
// Smoke test hook (used to verify the packaged app automatically):
//   AZ_SMOKE_TEST=1 AZ_SMOKE_SHOT=/tmp/afterzero-electron.png electron .
// prints [AZ_SMOKE] {state json} and writes a screenshot, then quits.

const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const http = require('node:http');
const { tryInitSteam } = require('./steam.cjs');

const ROOT = path.join(__dirname, '..');
const SMOKE = process.env.AZ_SMOKE_TEST === '1';
const SMOKE_WAIT_MS = Number(process.env.AZ_SMOKE_WAIT_MS || 6500);

let mainWindow = null;
let serverStarted = false;
let gamePort = 0;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function waitForHealth(port, timeoutMs = 15000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 1000 }, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        retry();
      });
      req.on('error', retry);
      req.on('timeout', () => { req.destroy(); retry(); });
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) return reject(new Error('embedded game server did not become healthy'));
      setTimeout(attempt, 150);
    };
    attempt();
  });
}

async function startEmbeddedServer() {
  if (serverStarted) return gamePort;
  // The production bundle built by `npm run desktop:server` (esbuild -> build/server.cjs).
  const serverBundle = path.join(ROOT, 'build', 'server.cjs');
  if (!fs.existsSync(serverBundle)) {
    throw new Error('Missing build/server.cjs — run "npm run desktop:server" first (or use "npm run desktop").');
  }
  gamePort = await findFreePort();
  process.env.NODE_ENV = 'production';
  process.env.PORT = String(gamePort);
  process.env.AFTERZERO_HOST = '127.0.0.1';
  process.env.AFTERZERO_DATA_DIR = path.join(app.getPath('userData'), 'data');
  // server.ts resolves dist/ and assets/ from this root. It must NOT chdir here: in a packaged
  // build ROOT is .../app.asar, a virtual archive path that chdir rejects with ENOTDIR.
  process.env.AFTERZERO_APP_ROOT = ROOT;
  require(serverBundle);
  serverStarted = true;
  await waitForHealth(gamePort);
  return gamePort;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1024,
    minHeight: 600,
    show: !SMOKE,
    backgroundColor: '#050910',
    title: 'AFTERZERO: Fracture Worlds',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  Menu.setApplicationMenu(null);

  // F11 toggles fullscreen; Esc is left to the game (pause / close modal).
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  // Keep the game inside its own window: external links open in the system browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${gamePort}`)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) void shell.openExternal(url);
    }
  });

  mainWindow.on('closed', () => { mainWindow = null; });

  mainWindow.webContents.once('did-finish-load', () => {
    if (!SMOKE) return;
    setTimeout(async () => {
      try {
        const stateJson = await mainWindow.webContents.executeJavaScript(
          `JSON.stringify({ title: document.title, canvases: document.querySelectorAll('canvas').length, game: window.game ? window.game.state : null })`
        );
        const shotPath = process.env.AZ_SMOKE_SHOT;
        if (shotPath) {
          const img = await mainWindow.webContents.capturePage();
          fs.writeFileSync(shotPath, img.toPNG());
        }
        console.log('[AZ_SMOKE] ' + stateJson);
        if (shotPath) console.log('[AZ_SMOKE] screenshot ' + shotPath);
      } catch (err) {
        console.error('[AZ_SMOKE] failed:', err);
      }
      app.quit();
    }, SMOKE_WAIT_MS);
  });

  mainWindow.loadURL(`http://127.0.0.1:${gamePort}/`);
}

// Single instance: a second launch focuses the running game window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      await startEmbeddedServer();
    } catch (err) {
      console.error('[AFTERZERO] Failed to start embedded server:', err);
      app.quit();
      return;
    }
    // Genuine Steamworks seam — inactive unless steamworks.js + a real App ID are provided.
    const steam = tryInitSteam();
    console.log(`[AFTERZERO] Steam bridge: ${steam.active ? 'active' : 'inactive'} (${steam.reason})`);
    createWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
