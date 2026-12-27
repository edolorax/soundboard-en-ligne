// Lance l'app Windows installée et vérifie qu'elle affiche le site et joue un son.
const { _electron } = require('playwright-core');
(async () => {
  const app = await _electron.launch({ executablePath: process.argv[2] });
  const page = await app.firstWindow();
  await page.waitForSelector('.card', { timeout: 40000 });
  await page.click('.pad >> nth=0');
  await page.waitForSelector('.pad.playing', { timeout: 10000 });
  await page.screenshot({ path: 'windows.png' });
  console.log('Windows OK', page.url());
  // Installe VB-CABLE depuis l'app, comme le bouton du site.
  console.log('installation du câble :', await page.evaluate(() => window.SoundboardDesktop.installCable()));
  let outputs = [];
  for (let i = 0; i < 10 && !outputs.some(x => /cable/i.test(x)); i++) {
    await page.waitForTimeout(1500);
    outputs = await page.evaluate(async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput').map(d => d.label));
  }
  console.log('sorties audio :', outputs);
  await app.close();
})().catch(e => { console.error(e); process.exit(1); });
