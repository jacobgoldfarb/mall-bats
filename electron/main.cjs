const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

function loadSteam() {
  // Steam supplies the app ID at launch. The Spacewar file is for local development only.
  const devFile = path.join(__dirname, '..', 'scripts', 'steam', 'steam_appid.txt');
  const id = Number(process.env.SteamAppId || (!app.isPackaged && fs.existsSync(devFile) && fs.readFileSync(devFile, 'utf8').trim()));
  if (!Number.isSafeInteger(id) || id <= 0 || (app.isPackaged && id === 480)) return null;
  try {
    const steamworks = require('steamworks.js');
    const client = app.isPackaged ? steamworks.init() : steamworks.init(id);
    steamworks.electronEnableSteamOverlay();
    return client;
  } catch (error) {
    console.warn('Steam integration unavailable', error);
    return null;
  }
}

const steam = loadSteam();

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 940,
    minWidth: 1180,
    minHeight: 720,
    backgroundColor: '#0b0a14',
    title: 'Mall Bats',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      backgroundThrottling: false,
    },
  });
  win.setMenuBarVisibility(false);
  const externalLinks = new Set(['https://github.com/jacobgoldfarb/mall-bats/issues', 'https://www.reddit.com/r/mallbats/']);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (externalLinks.has(url)) shell.openExternal(url).catch((err) => console.warn('Could not open link', err));
    return { action: 'deny' };
  });

  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  ipcMain.on('toggle-fullscreen', () => win.setFullScreen(!win.isFullScreen()));
  ipcMain.on('quit', () => app.quit());
  ipcMain.on('achievement', (_event, id) => {
    if (!steam || typeof id !== 'string') return;
    try {
      if (!steam.achievement.isActivated(id)) steam.achievement.activate(id);
    } catch (error) {
      console.warn('Could not unlock Steam achievement', id, error);
    }
  });
}

app.commandLine.appendSwitch('in-process-gpu');
app.commandLine.appendSwitch('disable-direct-composition');

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
