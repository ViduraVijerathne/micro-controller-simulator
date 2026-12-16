const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { startWindowsStandalone } = require('./windows-standalone.cjs');
const { app, BrowserWindow, dialog, session } = require('electron');
const { allowsRequest } = require('./runtime.cjs');

app.commandLine.appendSwitch('disable-background-networking');

let window;
let runtime;
let starting;
let stopping = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });

  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', (event) => {
    if (stopping || (!runtime && !starting)) return;
    event.preventDefault();
    stopping = true;
    const pending = starting || Promise.resolve(runtime);
    void pending.then((instance) => instance?.stop()).catch(() => {}).finally(() => app.quit());
  });

  app.whenReady().then(async () => {
    const standalone = join(process.resourcesPath, 'standalone', 'manifest.json');
    if (!existsSync(standalone)) throw new Error('The bundled Windows runtime is missing. Reinstall the full standalone edition.');
    const loadingWindow = new BrowserWindow({ width: 550, height: 270, title: 'WellassaRobotic IDE', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
    window = loadingWindow;
    await loadingWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<html><body style="font:16px Segoe UI,sans-serif;padding:32px;background:#101827;color:#f3f6ff"><h2>Starting WellassaRobotic IDE</h2><p>Preparing the bundled offline compiler and emulator. First launch may take several minutes.</p></body></html>'));
    starting = startWindowsStandalone({ resources: process.resourcesPath, dataDir: app.getPath('userData') });
    runtime = await starting;
    starting = undefined;
    if (stopping) return;

    const local = session.fromPartition('persist:wellassa-offline');
    local.webRequest.onBeforeRequest(({ url }, done) => {
      done({ cancel: !allowsRequest(url, runtime.origin) });
    });
    local.setPermissionRequestHandler((_sender, _permission, done) => done(false));

    window = new BrowserWindow({
      title: 'WellassaRobotic IDE',
      width: 1360,
      height: 900,
      webPreferences: {
        session: local,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event, target) => {
      if (!target.startsWith(runtime.origin + '/')) event.preventDefault();
    });
    window.on('closed', () => { window = undefined; });
    await window.loadURL(runtime.origin + '/editor/');
    if (!loadingWindow.isDestroyed()) loadingWindow.close();
  }).catch((error) => {
    starting = undefined;
    if (stopping) return;
    dialog.showErrorBox('WellassaRobotic IDE', error.message);
    app.quit();
  });
}
