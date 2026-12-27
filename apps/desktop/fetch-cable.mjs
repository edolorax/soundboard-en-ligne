// Récupère le paquet officiel VB-CABLE (www.vb-cable.com, donationware de VB-Audio), inclus tel quel dans l'app.
// Règles de distribution : https://vb-audio.com/Services/licensing.htm
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
const URL_ZIP = 'https://download.vb-audio.com/Download_CABLE/VBCABLE_Driver_Pack46.zip';
const SHA256 = 'bc44e8974191a5a2427d6c979e2dab08dbb09925f3f435dfa2f0ba3e45b6eb90';
const res = await fetch(URL_ZIP);
if (!res.ok) throw new Error('VB-CABLE : HTTP ' + res.status);
const zip = Buffer.from(await res.arrayBuffer());
const sum = createHash('sha256').update(zip).digest('hex');
if (sum !== SHA256) throw new Error('VB-CABLE : empreinte inattendue ' + sum);
rmSync('vbcable', { recursive: true, force: true });
mkdirSync('vbcable');
writeFileSync('vbcable.zip', zip);
if (process.platform === 'win32') execFileSync(process.env.SystemRoot + '\\System32\\tar.exe', ['-xf', 'vbcable.zip', '-C', 'vbcable']);
else execFileSync('unzip', ['-q', 'vbcable.zip', '-d', 'vbcable']);
console.log('VB-CABLE prêt');
