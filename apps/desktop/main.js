'use strict';
// Affiche le site dans une app : mêmes comptes, mêmes sons.
const { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const HOME = 'https://edolorax.github.io/soundboard-en-ligne/';

const isOurs = url => url.startsWith(HOME);
const openOutside = url => { if (/^(https|mailto):/.test(url)) shell.openExternal(url); };
const BACKGROUND = '--en-fond'; // ajouté par Windows quand l'app s'ouvre au démarrage
let win, tray, quitting = false, retry;
const show = () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); };

function createWindow(hidden) {
  win = new BrowserWindow({
    show: !hidden,
    width: 1180, height: 820, minWidth: 360, minHeight: 480,
    title: 'Soundboard En Ligne', backgroundColor: '#ffcb2e', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false },
  });
  const web = win.webContents;
  web.setUserAgent(web.getUserAgent() + ' SoundboardApp/' + app.getVersion());
  // Tout ce qui n'est pas le site s'ouvre dans le navigateur.
  web.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  web.on('will-navigate', (e, url) => { if (!isOurs(url)) { e.preventDefault(); openOutside(url); } });
  web.on('did-fail-load', (e, code, desc, url, isMain) => { if (isMain && code !== -3 && isOurs(url)) {
    win.loadFile('offline.html');
    // En arrière-plan, personne ne clique sur « Réessayer » : au démarrage, le réseau arrive souvent après l'app.
    clearTimeout(retry); retry = setTimeout(() => win.loadURL(HOME), 15000);
  } });
  // Fermer la fenêtre la cache : les sons continuent. On quitte depuis l'icône près de l'horloge.
  win.on('close', e => { if (quitting) return; e.preventDefault(); win.hide(); tellOnce(); });
  win.on('query-session-end', () => { quitting = true; });
  // Le micro (jamais la caméra) et le choix de la sortie audio, pour l'envoi dans Discord.
  const allowed = (permission, url, types) => isOurs(url) && (permission === 'speaker-selection' || (permission === 'media' && !types.includes('video')));
  web.session.setPermissionRequestHandler((_, permission, done, d) => done(allowed(permission, d.requestingUrl || '', d.mediaTypes || [])));
  web.session.setPermissionCheckHandler((_, permission, origin, d) => HOME.startsWith(origin.replace(/\/$/, '') + '/') && (permission === 'speaker-selection' || (permission === 'media' && d.mediaType !== 'video')));
  win.loadURL(HOME);
}

function createTray() {
  tray = new Tray(path.join(__dirname, 'tray.png'));
  tray.setToolTip('Soundboard En Ligne ' + app.getVersion());
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Ouvrir', click: show },
    { type: 'separator' },
    { label: 'Version ' + app.getVersion(), enabled: false },
    { label: 'Quitter', click: () => app.quit() },
  ]));
  tray.on('click', show);
}
// La première fois seulement, explique où est passée l'app.
function tellOnce() {
  const flag = path.join(app.getPath('userData'), 'fond-explique');
  if (process.platform !== 'win32' || fs.existsSync(flag)) return;
  tray.displayBalloon({ title: 'Soundboard reste ouvert', content: "Tes sons jouent toujours. Pour quitter, fais un clic droit sur cette icône.", iconType: 'info' });
  try { fs.writeFileSync(flag, ''); } catch {}
}

// Ouverture au démarrage de Windows, réglée depuis l'onglet Sortie du site.
const fromSite = e => !!e.senderFrame && isOurs(e.senderFrame.url);
const startup = () => app.getLoginItemSettings({ args: [BACKGROUND] }).openAtLogin;
ipcMain.handle('demarrage', (e, on) => {
  if (!fromSite(e)) return false;
  if (typeof on === 'boolean') app.setLoginItemSettings({ openAtLogin: on, args: [BACKGROUND] });
  return startup();
});

// Raccourcis clavier choisis sur le site : ils marchent même quand une autre fenêtre est devant.
// Seules les touches qui n'empêchent pas d'écrire sont acceptées. Renvoie celles que Windows refuse.
const KEY = /^((Control|Alt|Shift)\+)*(F([1-9]|1[01])|num[0-9])$|^(?=.*(Control|Alt)\+)((Control|Alt|Shift)\+)+[A-Z0-9]$/;
ipcMain.handle('raccourcis', (e, keys) => {
  if (!fromSite(e) || !Array.isArray(keys)) return [];
  globalShortcut.unregisterAll();
  return keys.slice(0, 200).filter(k => {
    if (typeof k !== 'string' || !KEY.test(k)) return true;
    try { return !globalShortcut.register(k, () => win.webContents.send('raccourci', k)); } catch { return true; }
  });
});

// Lance l'installateur officiel de VB-CABLE, fourni avec l'app. Windows demande l'accord de l'utilisateur.
let installing = null;
ipcMain.handle('installer-cable', e => {
  if (process.platform !== 'win32' || !fromSite(e)) return 'refus';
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
  app.on('second-instance', show);
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => { Menu.setApplicationMenu(null); createTray(); createWindow(process.argv.includes(BACKGROUND)); });
}
