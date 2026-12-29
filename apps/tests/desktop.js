// Lance l'app Windows installée et vérifie qu'elle affiche le site et joue un son.
const { _electron } = require('playwright-core');
const { execSync } = require('child_process');
const must = (label, ok) => { if (!ok) throw new Error('Échec : ' + label); console.log('OK', label); };
(async () => {
  const app = await _electron.launch({ executablePath: process.argv[2] });
  const page = await app.firstWindow();
  await page.waitForSelector('.card', { timeout: 40000 });
  await page.click('.pad >> nth=0');
  await page.waitForSelector('.pad.playing', { timeout: 10000 });
  await page.screenshot({ path: 'windows.png' });
  console.log('Windows OK', page.url());
  const version = require('../desktop/package.json').version;
  must('version affichée ' + version, (await page.textContent('#version')).endsWith(version));
  // Démarrage avec Windows : la clé du registre apparaît puis disparaît.
  const run = () => execSync('reg query HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run').toString();
  must('démarrage activé', await page.evaluate(() => window.SoundboardDesktop.setStartup(true)) && /en-fond/.test(run()));
  must('démarrage désactivé', !(await page.evaluate(() => window.SoundboardDesktop.setStartup(false))) && !/en-fond/.test(run()));
  // Raccourcis : une touche prise en charge arrive au site, une lettre seule est refusée.
  const bad = await page.evaluate(() => { window.touches = []; window.SoundboardDesktop.onShortcut(k => window.touches.push(k)); return window.SoundboardDesktop.setShortcuts(['F8', 'Control+Alt+B', 'A']); });
  must('raccourcis enregistrés', bad.join() === 'A' && await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('F8') && globalShortcut.isRegistered('Control+Alt+B')));
  execSync('powershell -NoProfile -Command "(New-Object -ComObject WScript.Shell).SendKeys(\'{F8}\')"');
  await page.waitForFunction(() => window.touches.includes('F8'), null, { timeout: 5000 }).then(() => must('raccourci reçu', true));
  await page.evaluate(() => window.SoundboardDesktop.setShortcuts([]));
  must('raccourcis retirés', !(await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('F8'))));
  // Fenêtre fermée : l'app reste ouverte et joue encore.
  await page.waitForSelector('.pad.playing', { state: 'detached', timeout: 10000 });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  must('fenêtre cachée', !(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())));
  await page.evaluate(() => document.querySelector('.pad').click());
  await page.waitForFunction(() => document.querySelector('.pad.playing'), null, { timeout: 10000, polling: 100 });
  must('son joué fenêtre fermée', await page.evaluate(async () => { const t = ctx.currentTime; await new Promise(r => setTimeout(r, 500)); return ctx.currentTime > t; }));
  // Installe VB-CABLE depuis l'app, comme le bouton du site.
  console.log('installation du câble :', await page.evaluate(() => window.SoundboardDesktop.installCable()));
  let outputs = [];
  for (let i = 0; i < 10 && !outputs.some(x => /cable/i.test(x)); i++) {
    await page.waitForTimeout(1500);
    outputs = await page.evaluate(async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput').map(d => d.label));
  }
  console.log('sorties audio :', outputs);
  await app.close();
  // Ouverte par Windows au démarrage : aucune fenêtre visible.
  const back = await _electron.launch({ executablePath: process.argv[2], args: ['--en-fond'] });
  await (await back.firstWindow()).waitForSelector('.card', { state: 'attached', timeout: 40000 });
  must('ouverte en arrière-plan', !(await back.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())));
  await back.close();
})().catch(e => { console.error(e); process.exit(1); });
