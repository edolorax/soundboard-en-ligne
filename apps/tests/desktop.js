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
  await app.close();
})().catch(e => { console.error(e); process.exit(1); });
