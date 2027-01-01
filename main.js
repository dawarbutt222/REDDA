const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, Notification, screen } = require('electron');
const path = require('path');
const fs = require('fs');

let win, tray;
const asset = name => path.join(__dirname, 'src', 'assets', name);
const dataFile = () => path.join(app.getPath('userData'), 'redda-data.json');
const boundsFile = () => path.join(app.getPath('userData'), 'redda-window.json');
const emptyData = () => ({ notes: [], settings: { alwaysOnTop: true, launchAtLogin: false, sound: true, theme: 'sky', compact: false, goal: 3 } });

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function readData() {
  try { return readJson(dataFile()); }
  catch (err) {
    if (err.code === 'ENOENT') return emptyData();
    // keep a copy of a damaged file, then try the last good backup
    try { fs.copyFileSync(dataFile(), dataFile() + `.damaged-${Date.now()}`); } catch {}
    try { return readJson(dataFile() + '.bak'); } catch { return emptyData(); }
  }
}
function writeData(data) {
  const file = dataFile(), tmp = file + '.tmp';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  try { readJson(file); fs.copyFileSync(file, file + '.bak'); } catch {}
  fs.renameSync(tmp, file);
}

// reuse the last window position, but only if it is still on a screen
function startBounds() {
  const { workArea } = screen.getPrimaryDisplay();
  const height = Math.min(680, workArea.height - 40);
  const fallback = { width: 390, height, x: workArea.x + workArea.width - 420, y: workArea.y + 20 };
  try {
    const b = readJson(boundsFile());
    const visible = screen.getAllDisplays().some(({ workArea: a }) =>
      b.x < a.x + a.width - 60 && b.x + b.width > a.x + 60 && b.y >= a.y - 10 && b.y < a.y + a.height - 60);
    return visible ? b : fallback;
  } catch { return fallback; }
}

function createWindow() {
  win = new BrowserWindow({
    ...startBounds(), minWidth: 340, minHeight: 520,
    frame: false, resizable: true, maximizable: false, fullscreenable: false, show: false,
    alwaysOnTop: readData().settings?.alwaysOnTop !== false,
    backgroundColor: '#fffdfb', icon: asset('icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.once('ready-to-show', () => win.show());
  win.on('close', () => { try { fs.writeFileSync(boundsFile(), JSON.stringify(win.getBounds())); } catch {} });
  win.on('hide', () => { try { fs.writeFileSync(boundsFile(), JSON.stringify(win.getBounds())); } catch {} });
  win.on('closed', () => { win = null; });
}

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

if (!app.requestSingleInstanceLock()) {
  app.quit(); // a second copy would overwrite the first one's tasks
} else {
  app.on('second-instance', showWindow);
  app.whenReady().then(() => {
    app.setAppUserModelId('com.redda.desktop'); // needed for Windows notifications
    createWindow();
    tray = new Tray(nativeImage.createFromPath(asset('tray.png')));
    tray.setToolTip('REDDA – your tiny task buddy');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open REDDA', click: showWindow },
      { label: 'Add a task', click: () => { showWindow(); win.webContents.send('quick-add'); } },
      { type: 'separator' },
      { label: 'Quit REDDA', click: () => app.quit() }
    ]));
    tray.on('click', showWindow);
  });
  app.on('window-all-closed', () => { /* keep running in the tray */ });
}

ipcMain.handle('load-data', () => readData());
ipcMain.handle('save-data', (_, data) => { writeData(data); return true; });
ipcMain.handle('notify', (_, payload) => {
  if (Notification.isSupported()) {
    const n = new Notification({ title: payload.title || 'Redda reminder', body: payload.body || 'You have a task to do.', icon: asset('icon.png'), silent: !payload.sound });
    n.on('click', showWindow);
    n.show();
  }
  return true;
});
ipcMain.handle('set-always-on-top', (_, value) => { win?.setAlwaysOnTop(!!value); return true; });
ipcMain.handle('set-login', (_, value) => { app.setLoginItemSettings({ openAtLogin: !!value }); return true; });
ipcMain.handle('window-hide', () => { win?.hide(); return true; });
ipcMain.handle('window-minimize', () => { win?.minimize(); return true; });
ipcMain.handle('window-close', () => { win?.hide(); return true; });
