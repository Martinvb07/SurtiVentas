// SurtiVentas desktop app (Electron).
//
// Starts a local server that serves the bundled Angular app and forwards the
// API to the central SurtiVentas server, then opens it in a native window.
// On first run it asks for the server address (Archivo > Configurar servidor
// changes it later).
const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const { startLocalServer } = require('./local-server');
const { loadConfig, saveConfig, normalizeServerUrl } = require('./config');

// Fixed port: browser storage (session, offline order queue in IndexedDB) is
// tied to the origin, so it must be the same on every launch.
const LOCAL_PORT = 47820;

let mainWindow = null;
let setupWindow = null;
let config = {};

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = mainWindow || setupWindow;
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(start);
}

function webRoot() {
  return app.isPackaged ? path.join(process.resourcesPath, 'app') : path.join(__dirname, 'app');
}

async function start() {
  config = loadConfig(app.getPath('userData'));
  buildMenu();

  try {
    await startLocalServer({
      webRoot: webRoot(),
      getServerUrl: () => config.serverUrl || null,
      port: LOCAL_PORT,
    });
  } catch (err) {
    dialog.showErrorBox(
      'SurtiVentas',
      `No se pudo iniciar SurtiVentas (puerto ${LOCAL_PORT} ocupado o sin permisos).\n\n${err.message}`,
    );
    app.quit();
    return;
  }

  if (config.serverUrl) openMainWindow();
  else openSetupWindow();
}

function openMainWindow() {
  if (mainWindow) return mainWindow.focus();
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: 'SurtiVentas',
    icon: path.join(__dirname, 'build', 'icon.png'),
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  mainWindow.maximize();
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadURL(`http://127.0.0.1:${LOCAL_PORT}/`);

  // External links (e.g. maps, WhatsApp) open in the default browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !url.startsWith(`http://127.0.0.1:${LOCAL_PORT}`)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });
  mainWindow.on('closed', () => (mainWindow = null));
}

function openSetupWindow() {
  if (setupWindow) return setupWindow.focus();
  setupWindow = new BrowserWindow({
    width: 520,
    height: 420,
    resizable: false,
    title: 'Configurar servidor - SurtiVentas',
    icon: path.join(__dirname, 'build', 'icon.png'),
    parent: mainWindow || undefined,
    modal: !!mainWindow,
    webPreferences: {
      preload: path.join(__dirname, 'setup', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  setupWindow.setMenu(null);
  setupWindow.loadFile(path.join(__dirname, 'setup', 'setup.html'));
  setupWindow.on('closed', () => {
    setupWindow = null;
    if (!mainWindow && !config.serverUrl) app.quit();
  });
}

ipcMain.handle('setup:get', () => ({ serverUrl: config.serverUrl || '' }));

ipcMain.handle('setup:test', async (_e, input) => {
  const serverUrl = normalizeServerUrl(input);
  if (!serverUrl) return { ok: false, message: 'Dirección no válida' };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    // The central server is the nginx entry point that serves the web app and
    // proxies /api; any HTTP answer from its home page means it is reachable.
    const res = await fetch(`${serverUrl}/`, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok
      ? { ok: true, message: 'Servidor encontrado' }
      : { ok: false, message: `El servidor respondió con error (HTTP ${res.status})` };
  } catch {
    return { ok: false, message: 'No se pudo conectar con ese servidor' };
  }
});

ipcMain.handle('setup:save', (_e, input) => {
  const serverUrl = normalizeServerUrl(input);
  if (!serverUrl) return { ok: false, message: 'Dirección no válida' };
  const changed = config.serverUrl && config.serverUrl !== serverUrl;
  config = { ...config, serverUrl };
  saveConfig(app.getPath('userData'), config);
  if (setupWindow) setupWindow.close();
  if (mainWindow) {
    if (changed) mainWindow.reload();
  } else {
    openMainWindow();
  }
  return { ok: true };
});

function buildMenu() {
  const template = [
    {
      label: 'Archivo',
      submenu: [
        { label: 'Configurar servidor…', click: openSetupWindow },
        { type: 'separator' },
        { role: 'quit', label: 'Salir' },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        { role: 'reload', label: 'Recargar' },
        { role: 'resetZoom', label: 'Tamaño normal' },
        { role: 'zoomIn', label: 'Acercar' },
        { role: 'zoomOut', label: 'Alejar' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Pantalla completa' },
        { role: 'toggleDevTools', label: 'Herramientas de desarrollo' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
