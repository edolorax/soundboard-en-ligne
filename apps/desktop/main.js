'use strict';
// Affiche le site dans une app : mêmes comptes, mêmes sons.
const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const HOME = 'https://edolorax.github.io/soundboard-en-ligne/';

const isOurs = url => url.startsWith(HOME);
const openOutside = url => { if (/^(https|mailto):/.test(url)) shell.openExternal(url); };
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 820, minWidth: 360, minHeight: 480,
    title: 'Soundboard En Ligne', backgroundColor: '#ffcb2e', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false },
  });
  const web = win.webContents;
  web.setUserAgent(web.getUserAgent() + ' SoundboardApp/1.2');
  // Tout ce qui n'est pas le site s'ouvre dans le navigateur.
  web.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  web.on('will-navigate', (e, url) => { if (!isOurs(url)) { e.preventDefault(); openOutside(url); } });
  web.on('did-fail-load', (e, code, desc, url, isMain) => { if (isMain && code !== -3 && isOurs(url)) win.loadFile('offline.html'); });
  // Le micro (jamais la caméra) et le choix de la sortie audio, pour l'envoi dans Discord.
  const allowed = (permission, url, types) => isOurs(url) && (permission === 'speaker-selection' || (permission === 'media' && !types.includes('video')));
  web.session.setPermissionRequestHandler((_, permission, done, d) => done(allowed(permission, d.requestingUrl || '', d.mediaTypes || [])));
  web.session.setPermissionCheckHandler((_, permission, origin, d) => HOME.startsWith(origin.replace(/\/$/, '') + '/') && (permission === 'speaker-selection' || (permission === 'media' && d.mediaType !== 'video')));
  win.loadURL(HOME);
}

// Lance l'installateur officiel de VB-CABLE, fourni avec l'app. Windows demande l'accord de l'utilisateur.
let installing = null;
ipcMain.handle('installer-cable', e => {
  if (process.platform !== 'win32' || !e.senderFrame || !isOurs(e.senderFrame.url)) return 'refus';
  installing ||= new Promise(done => {
    const dir = path.join(process.resourcesPath, 'vbcable');
    const script = "$ErrorActionPreference='Stop'; try { Start-Process -FilePath $env:SB_SETUP -WorkingDirectory $env:SB_DIR -ArgumentList '-i','-h' -Verb RunAs -Wait; exit 0 } catch { exit 5 }";
    spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, env: { ...process.env, SB_DIR: dir, SB_SETUP: path.join(dir, 'VBCABLE_Setup_x64.exe') } })
      .on('error', () => done('refus')).on('exit', code => done(code === 0 ? 'ok' : 'refus'));
  }).finally(() => { installing = null; });
  return installing;
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => { Menu.setApplicationMenu(null); createWindow(); });
}
