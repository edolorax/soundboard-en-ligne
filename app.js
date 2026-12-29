'use strict';
// Clé publique : elle est faite pour être visible. La sécurité est dans les règles de la base.
// « Rester connecté » : la connexion est gardée sur l'appareil. Sinon elle disparaît à la fermeture complète de la page ou de l'app.
const TOKEN = 'sb-pxjilinacxctuqxprtzv-auth-token';
const passing = () => { try { return sessionStorage.getItem('sb-passage') === '1'; } catch { return false; } };
const keeper = () => passing() ? sessionStorage : localStorage;
const safe = make => { try { return make(); } catch { return null; } };
const db = supabase.createClient('https://pxjilinacxctuqxprtzv.supabase.co', 'sb_publishable_GlyebdDIpL6--F4wZXYrAg_3_82eARV',
  { auth: { storageKey: TOKEN, storage: { getItem: k => safe(() => keeper().getItem(k)), setItem: (k, v) => safe(() => keeper().setItem(k, v)), removeItem: k => safe(() => keeper().removeItem(k)) } }, realtime: { worker: true } }); // la connexion reste active quand la page est en arrière-plan
const MAX = 60, RATE = 44100, PAGE = 48;
// Les mêmes limites sont imposées par la base.
const PLANS = { gratuit: { nom: 'Gratuit', sons: 50, favoris: 100, secondes: 10, chez: 0 }, premium: { nom: 'Premium', sons: 200, favoris: 300, secondes: 20, chez: 10 }, extra: { nom: 'Extra', sons: 1000, favoris: 2000, secondes: 60, chez: 50 } };
const limits = () => PLANS[me?.plan] || PLANS.gratuit;
const COLORS = ['rouge', 'orange', 'jaune', 'brique', 'corail', 'creme'];
const MORE = ['rose', 'violet', 'bleu', 'ciel', 'turquoise', 'vert', 'citron', 'noir', 'gris', 'chocolat']; // Premium et Extra
const COLS = 'id,user_id,title,color,audio_path,image_path,duration_ms,is_public,score,layout,created_at,author:profiles!sounds_user_id_fkey(username,plan,grade)';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const main = $('#main');

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v);
  }
  n.append(...kids.filter(k => k !== null && k !== undefined && k !== false));
  return n;
}
const ICONS = {
  up: 'M12 4 4 13h5v7h6v-7h5z', down: 'M12 20 4 11h5V4h6v7h5z',
  star: 'm12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z',
  friend: 'M10 11a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM3 20c0-4 3-6.3 7-6.3s7 2.3 7 6.3M19.5 6.5v6M16.5 9.5h6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  fx: 'M6 4v6M6 14v6M12 4v2M12 10v10M18 4v9M18 17v3M3.5 12h5M9.5 8h5M15.5 15h5',
};
function icon(name, label, onclick, pressed) {
  const b = el('button', { class: 'ico', type: 'button', 'aria-label': label, title: label, onclick, 'aria-pressed': pressed === undefined ? null : String(pressed) });
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
  return b;
}
let toastTimer;
function toast(msg, ...more) {
  const t = $('#toast'); t.replaceChildren(msg, ...more);
  if (t.showPopover) { t.popover = 'manual'; if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } // devant les fenêtres ouvertes
  t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), more.length ? 7000 : 4000);
}
const check = r => { if (r.error) throw r.error; return r.data; };
// La base rend 1 000 lignes au plus par demande.
async function every(make) {
  const all = [];
  for (let page; !page || page.length === 1000;) all.push(...page = check(await make().range(all.length, all.length + 999)));
  return all;
}
function explain(e) {
  const m = String(e?.message || e);
  if (/limite_50/.test(m)) return full();
  if (/limite_favoris/.test(m)) return `Tu as déjà ${limits().favoris} favoris, c'est le maximum de ta formule. Retires-en un pour ajouter celui-ci.`;
  const known = { ami_inconnu: 'Aucun compte trouvé avec ce pseudo.', ami_soi: "C'est ton propre pseudo.", ami_deja: 'Vous êtes déjà amis, ou ta demande attend une réponse.', ami_bloque: "Tu as bloqué cette personne. Débloque-la d'abord.", ami_limite: "Tu as trop d'amis ou de demandes en attente.", message_trop: 'Doucement ! Attends quelques secondes.',
    limite_duree: `Ce son est trop long : ${limits().secondes} secondes maximum avec ta formule.`, couleur_formule: 'Cette couleur est réservée aux formules Premium et Extra.', image_formule: 'Les images animées sont réservées à la formule Extra.',
    lancer_formule: 'Lancer un son chez un ami demande la formule Premium ou Extra.', lancer_ami: "Vous n'êtes plus amis.", lancer_coupe: 'Cette personne ne reçoit pas tes sons surprise pour le moment.', lancer_son: "Ce son n'est plus public.",
    lancer_places: `Tu as déjà coché ${limits().chez} amis, c'est le maximum de ta formule. Décoches-en un dans l'onglet Sortie.`,
    lancer_calme: 'Cette personne est en mode Ne pas déranger.', lancer_appareil: "Choisir l'appareil d'un ami est réservé à la formule Extra.", lancer_absent: "Cet appareil n'existe plus chez ton ami.", lancer_vite: 'Doucement ! Attends deux secondes.',
    limite_montages: 'Tu as déjà 30 montages, le maximum. Supprimes-en un pour en créer un autre.', hasard_formule: 'Lancer le mode hasard demande la formule Premium ou Extra.', hasard_effets: 'Les effets au hasard sont réservés à la formule Extra.',
    hasard_temps: 'Choisis un temps entre 30 secondes et 180 minutes.', hasard_fini: 'Cette partie est terminée.', retrait_trop: "Trop de demandes aujourd'hui. Réessaie demain.", abonnement_actif: "Ton abonnement est encore actif. Résilie-le d'abord dans l'onglet Premium." };
  for (const k in known) if (m.includes(k)) return known[k];
  if (/row-level security/.test(m) && /"messages"/.test(m)) return "Impossible d'envoyer : vous n'êtes plus amis, ou ce son n'est plus public.";
  if (/invalid login/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/not confirmed/i.test(m)) return "Confirme d'abord ton adresse avec le lien reçu par e-mail.";
  if (/already registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail.';
  if (/saving new user/i.test(m)) return 'Ce pseudo est déjà pris.';
  if (/rate limit|security purposes/i.test(m)) return "Trop d'e-mails demandés. Réessaie un peu plus tard.";
  if (/password/i.test(m)) return 'Mot de passe refusé : choisis-en un autre, de 8 caractères minimum.';
  if (/fetch|network/i.test(m)) return 'Connexion impossible. Vérifie ton réseau et réessaie.';
  return e?.friendly ? m : "Ça n'a pas marché. Réessaie dans un instant.";
}
const full = () => `Tu as déjà ${limits().sons} sons publiés, c'est le maximum de ta formule. Supprime-en un, ou choisis « Moi seulement ».`;
const oops = msg => Object.assign(new Error(msg), { friendly: true });

/* ---------- Son ---------- */
let ctx;
const buffers = new Map(), playing = new Map(), asked = new Map();
function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  }
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}
async function audioFile(s) {
  if (!s.is_public) return check(await db.storage.from('sounds-private').download(s.audio_path));
  const r = await fetch(db.storage.from('sounds-public').getPublicUrl(s.audio_path).data.publicUrl);
  if (!r.ok) throw new Error('fetch');
  return r.blob();
}
async function downloadSound(s) {
  try {
    const name = (s.title.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/^[. ]+|[. ]+$/g, '') || 'son') + '.wav';
    // Trop gros pour l'app Android : le navigateur du téléphone s'en charge.
    if (window.SoundboardAndroid && s.duration_ms > 20000) {
      location.href = s.is_public ? db.storage.from('sounds-public').getPublicUrl(s.audio_path, { download: name }).data.publicUrl
        : check(await db.storage.from('sounds-private').createSignedUrl(s.audio_path, 300, { download: name })).signedUrl;
      return;
    }
    let blob = await audioFile(s);
    if (window.SoundboardAndroid) {
      // L'app Android refuse les fichiers de plus de 1 Mo une fois encodés : au-delà, on allège un peu.
      if (blob.size > 740000) { const buf = await load(s); blob = (await cutWav(buf, 0, buf.duration, Math.min(32000, Math.floor(360000 / buf.duration)))).blob; }
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
      if (!window.SoundboardAndroid.save(name, data)) throw new Error('save');
      toast('Son enregistré dans Téléchargements.');
      return;
    }
    const a = el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch (e) { console.error(e); toast("Ce son n'a pas pu être téléchargé."); }
}
function load(s) {
  if (!buffers.has(s.id)) {
    const p = (async () => {
      const data = await (await audioFile(s)).arrayBuffer();
      return audio().decodeAudioData(data);
    })();
    p.catch(() => buffers.delete(s.id));
    buffers.set(s.id, p);
  }
  return buffers.get(s.id);
}
const padsOf = id => $$(`.pad[data-id="${id}"], .key[data-id="${id}"]`);
function stop(id) {
  for (const src of playing.get(id) || []) { src.onended = null; src.stop(); src.before?.stop(); }
  playing.delete(id);
  padsOf(id).forEach(p => p.classList.remove('playing', 'looping'));
}
// Un clic = une lecture. Le même son se coupe et repart, les autres continuent.
const lengthOf = s => Math.min(s.fx ? MAX * 2 : MAX, // ralenti, un son peut durer deux fois plus
  (s.duration_ms || 10000) / 1000 + .05);
async function play(s, loop = false) {
  audio();
  stop(s.id);
  const turn = (asked.get(s.id) || 0) + 1;
  asked.set(s.id, turn);
  padsOf(s.id).forEach(p => p.classList.add('loading'));
  try {
    const buf = await readySound(s);
    if (asked.get(s.id) !== turn) return;
    startBuffer(s.id, buf, 0, loop, lengthOf(s));
  } catch { toast("Ce son n'a pas pu être chargé."); }
  finally { padsOf(s.id).forEach(p => p.classList.remove('loading')); }
}
// Appui long : les 0,2 premières secondes, avec des bords adoucis pour éviter les « clacs ».
const LOOP = .2, snips = new WeakMap();
function snip(buf) {
  if (snips.has(buf)) return snips.get(buf);
  const n = Math.max(1, Math.min(buf.length, Math.round(LOOP * buf.sampleRate))), edge = Math.min(n >> 1, Math.round(.002 * buf.sampleRate));
  const b = new AudioBuffer({ length: n, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate });
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = buf.getChannelData(c).slice(0, n);
    for (let i = 0; i < edge; i++) { d[i] *= i / edge; d[n - 1 - i] *= i / edge; }
    b.copyToChannel(d, c);
  }
  snips.set(buf, b);
  return b;
}
// Relâché : la répétition en cours se termine, puis le son continue jusqu'à sa fin.
function finish(s) {
  const srcs = playing.get(s.id);
  if (!srcs) return play(s); // encore en chargement : on joue le son normalement
  if (!srcs[0].loop) return;
  let wait = 0;
  const { full } = srcs[0], all = Math.min(lengthOf(s), full.duration), rest = all - LOOP;
  playing.set(s.id, srcs.map((old, i) => {
    const c = old.context, d = old.buffer.duration, at = old.t0 + Math.max(1, Math.ceil((c.currentTime + .01 - old.t0) / d)) * d;
    old.onended = null; old.stop(at);
    if (!i) wait = at - c.currentTime;
    const src = c.createBufferSource();
    src.buffer = full; src.connect(old.dest); src.before = old;
    if (!i) src.onended = () => stop(s.id);
    src.start(at, Math.min(LOOP, full.duration), Math.max(0, rest));
    return src;
  }));
  animate(s.id, all, false, wait - LOOP);
}
function startBuffer(id, buf, from, loop = false, len = MAX) {
  stop(id);
  const outs = [], toMic = mic.on && id !== 'preview' && !String(id).startsWith('ami-'); // le son d'un ami ne part jamais dans ton micro
  if (!toMic || out.hear) outs.push([audio(), ctx.destination]);
  if (toMic) outs.push([mic.ctx, mic.sounds]);
  playing.set(id, outs.map(([c, dest], i) => {
    const src = c.createBufferSource();
    src.buffer = loop ? snip(buf) : buf; src.connect(dest);
    Object.assign(src, { full: buf, dest, t0: c.currentTime + .01 });
    if (!i) src.onended = () => stop(id);
    src.loop = loop;
    loop ? src.start(src.t0) : src.start(0, from, len);
    return src;
  }));
  animate(id, Math.min(len, buf.duration - from), loop);
}
function animate(id, seconds, loop = false, delay = 0) {
  padsOf(id).forEach(p => {
    p.classList.remove('playing', 'looping');
    void p.offsetWidth; // relance l'animation depuis le début
    p.style.setProperty('--dur', seconds + 's'); p.style.setProperty('--late', delay + 's');
    p.classList.add('playing'); p.classList.toggle('looping', loop);
  });
}

/* ---------- Envoi dans le micro ----------
   Voix + sons sont mélangés puis envoyés vers un câble audio virtuel,
   que Discord utilise ensuite comme micro. */
const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
let out = { micId: '', cableId: '', voice: 100, sounds: 100, hear: true };
try { out = { ...out, ...JSON.parse(store('sb-sortie')) }; } catch {}
const setOut = part => { Object.assign(out, part); store('sb-sortie', JSON.stringify(out)); };
const mic = { on: false, turn: 0, mics: [], cables: [] };
const CABLE = /cable|vb-audio|voicemeeter|blackhole|virtual/i;
const onPhone = /Android|iPhone|iPad/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
const oldApp = /Electron/.test(navigator.userAgent) && /SoundboardApp\/1\.0/.test(navigator.userAgent);
const canMic = !onPhone && !oldApp && !!navigator.mediaDevices && 'setSinkId' in (window.AudioContext?.prototype || {});
const openMic = id => navigator.mediaDevices.getUserMedia({ audio: { ...(id && { deviceId: { exact: id } }), echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
async function listAudio() {
  const all = await navigator.mediaDevices.enumerateDevices();
  // Un câble choisi comme micro ferait une boucle : on ne le propose pas.
  mic.mics = all.filter(d => d.kind === 'audioinput' && d.label && !CABLE.test(d.label));
  mic.cables = all.filter(d => d.kind === 'audiooutput' && CABLE.test(d.label) && !['default', 'communications'].includes(d.deviceId));
}
function micOff() {
  mic.turn++;
  [...playing.keys()].forEach(stop);
  mic.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
  mic.ctx?.close();
  mic.on = false; mic.stream = mic.ctx = null;
  $('[data-nav=sortie]').classList.remove('live');
}
async function micOn() {
  micOff();
  const turn = mic.turn;
  let stream, c;
  try {
    stream = await openMic('');
    await listAudio();
    const input = mic.mics.find(d => d.deviceId === out.micId) || mic.mics[0];
    const cable = mic.cables.find(d => d.deviceId === out.cableId) || mic.cables.find(d => /cable input/i.test(d.label)) || mic.cables.find(d => !/16 ?ch/i.test(d.label)) || mic.cables[0];
    if (!cable) throw oops("Aucun câble audio virtuel trouvé. Installe-le (étape 1), redémarre l'ordinateur, puis réessaie.");
    if (!input) throw oops('Aucun micro trouvé. Branche ton micro, puis réessaie.');
    if (stream.getAudioTracks()[0].getSettings().deviceId !== input.deviceId) { stream.getTracks().forEach(t => t.stop()); stream = await openMic(input.deviceId); }
    c = new AudioContext({ latencyHint: 'interactive' });
    await c.setSinkId(cable.deviceId);
    await c.resume();
    if (turn !== mic.turn) throw null;
    const voice = c.createGain(), sounds = c.createGain();
    voice.gain.value = out.voice / 100; sounds.gain.value = out.sounds / 100;
    c.createMediaStreamSource(stream).connect(voice).connect(c.destination);
    sounds.connect(c.destination);
    stream.getAudioTracks()[0].onended = () => { micOff(); toast('Micro débranché : envoi arrêté.'); refreshOutput(); };
    Object.assign(mic, { on: true, stream, ctx: c, voice, sounds, input: input.deviceId, cable: cable.deviceId });
    $('[data-nav=sortie]').classList.add('live');
    takePlayer(true);
  } catch (e) {
    stream?.getTracks().forEach(t => t.stop()); c?.close();
    if (!e) return;
    if (e.name === 'NotAllowedError') throw oops("L'accès au micro est refusé. Autorise-le dans les réglages de ton navigateur ou de Windows, puis réessaie.");
    if (e.name === 'NotFoundError') throw oops('Aucun micro trouvé. Branche ton micro, puis réessaie.');
    if (e.name === 'NotReadableError') throw oops('Ton micro est bloqué par une autre application. Ferme-la, puis réessaie.');
    throw e;
  }
}

/* ---------- Plusieurs appareils ---------- */
let DEVICE = store('sb-appareil');
if (!/^[0-9a-f-]{36}$/.test(DEVICE || '')) { DEVICE = crypto.randomUUID(); store('sb-appareil', DEVICE); }
let devices = [], online = new Set(), line = null, lineUp = false;
function deviceName() {
  const ua = navigator.userAgent, app = /SoundboardApp/.test(ua);
  const kind = /iPhone/.test(ua) ? 'iPhone' : onPhone ? 'Téléphone' : 'Ordinateur';
  return kind + (app ? ' (app)' : /Edg\//.test(ua) ? ' (Edge)' : /Firefox/.test(ua) ? ' (Firefox)' : /Chrome/.test(ua) ? ' (Chrome)' : /Safari/.test(ua) ? ' (Safari)' : '');
}
// Si le site est ouvert dans plusieurs onglets, un seul joue les sons venus d'ailleurs.
let player = !navigator.locks, playerAsk = 0;
function takePlayer(steal = false) {
  const n = ++playerAsk;
  navigator.locks?.request('sb-lecteur', steal ? { steal: true } : {}, () => { player = true; return new Promise(() => {}); })
    .catch(() => { if (n === playerAsk) { player = false; takePlayer(); } });
}
takePlayer();
// Seule la demande la plus récente compte : une réponse en retard n'écrase pas un choix.
let devicesAsk = 0;
async function loadDevices() {
  if (!me) return;
  const n = ++devicesAsk, read = async () => check(await db.from('devices').select('id,name,plays,uses').order('created_at'));
  let list = await read();
  if (n !== devicesAsk) return;
  if (!list.some(d => d.id === DEVICE)) {
    check(await db.from('devices').upsert({ id: DEVICE, name: deviceName() }, { onConflict: 'user_id,id', ignoreDuplicates: true }));
    list = await read();
    if (n !== devicesAsk) return;
    tellDevices();
  }
  devices = list; showUp();
  keepAwake(); refreshOutput();
}
// La présence met quelques secondes à se propager : un message direct annonce tout de suite un changement ou un départ.
let shown = '';
const fresh = new Map();
const tellUp = state => { if (lineUp) line.send({ type: 'broadcast', event: 'etat', payload: { id: DEVICE, ...state } }); };
addEventListener('pagehide', () => { if (player) tellUp({ gone: true }); });
addEventListener('pageshow', e => { if (e.persisted) { shown = ''; showUp(); } });
function showUp() {
  const mine = { uses: devices.find(d => d.id === DEVICE)?.uses || 0, calm: calm() }, text = JSON.stringify(mine);
  if (lineUp && text !== shown) { shown = text; line.track(mine); tellUp(mine); }
}
// Toutes les 5 minutes passées sur le site, cet appareil gagne un point : on sait ainsi lequel sert le plus.
setInterval(() => { if (me && !document.hidden) db.rpc('device_used', { dev: DEVICE }).then(check).catch(console.error); }, 300000);
const tellDevices = () => { if (lineUp) line.send({ type: 'broadcast', event: 'devices', payload: {} }); };
// Rattrape ce qui est arrivé pendant une coupure ou quand la page était cachée.
const catchUp = () => { if (me) loadParties().catch(console.error); if (me) loadFriends().then(() => chatWith && $('#chat') && loadChat()).catch(console.error); };
async function connectLine() {
  if (line) { db.removeChannel(line); line = null; }
  lineUp = false; devices = []; online = new Set();
  if (!me) { keepAwake(); loadFriends(); return; }
  const l = line = db.channel('user:' + me.id, { config: { private: true, broadcast: { self: false }, presence: { key: DEVICE } } });
  l.on('broadcast', { event: 'devices' }, () => loadDevices().catch(console.error))
    .on('broadcast', { event: 'amis' }, () => loadFriends(true).then(() => { if (chatWith && !realFriends().some(f => f.id === chatWith)) location.hash = '#/amis'; }).catch(console.error))
    .on('broadcast', { event: 'message' }, ({ payload }) => onMessage(payload).catch(console.error))
    .on('broadcast', { event: 'pris' }, ({ payload }) => taken.set(payload.key, Date.now()))
    .on('broadcast', { event: 'etat' }, ({ payload }) => fresh.set(payload.id, { ...payload, at: Date.now() }))
    .on('broadcast', { event: 'effets' }, () => loadFx().catch(console.error))
    .on('broadcast', { event: 'partie' }, () => loadParties().catch(console.error))
    .on('broadcast', { event: 'formule' }, ({ payload }) => { planIs(payload.plan); if (payload.changed) toast(payload.plan === 'gratuit' ? 'Ton abonnement est terminé : tu es en Gratuit.' : `Formule ${PLANS[payload.plan].nom} activée.`); loadPay().catch(console.error); })
    .on('broadcast', { event: 'raccourcis' }, () => loadKeys().catch(console.error))
    .on('broadcast', { event: 'surprise' }, ({ payload }) => onSurprise(payload))
    .on('broadcast', { event: 'play' }, ({ payload }) => {
      if (payload.from === DEVICE || !player || !payload.to?.includes(DEVICE)) return;
      play(payload.sound);
      if (ctx.state !== 'running') toast('Clique une fois sur la page pour autoriser le son sur cet appareil.');
    })
    .on('broadcast', { event: 'hold' }, ({ payload }) => {
      if (payload.from === DEVICE || !player || !payload.to?.includes(DEVICE)) return;
      const id = payload.sound.id, old = remoteHolds.get(id);
      const end = () => { clearTimeout(remoteHolds.get(id)); remoteHolds.delete(id); finish(payload.sound); };
      if (!payload.down) { if (old) end(); return; }
      if (!old) play(payload.sound, true);
      // Si l'autre appareil disparaît pendant l'appui, la boucle s'arrête seule.
      clearTimeout(old); remoteHolds.set(id, setTimeout(end, 3000));
    })
    .on('presence', { event: 'sync' }, () => {
      if (l !== line) return;
      online = new Set(Object.keys(l.presenceState()));
      if ([...online].some(id => !devices.some(d => d.id === id))) loadDevices().catch(console.error);
      refreshOutput();
    })
    .subscribe(status => {
      if (l !== line) return;
      lineUp = status === 'SUBSCRIBED';
      if (lineUp) { shown = ''; loadDevices().catch(console.error); catchUp(); }
    });
  await loadDevices();
}
// Sans appareil coché, le son joue ici. Sinon, il joue seulement sur les appareils cochés.
const remoteHolds = new Map();
function targets() {
  const on = me ? devices.filter(d => d.plays) : [], others = on.filter(d => d.id !== DEVICE);
  const here = !on.length || others.length < on.length, ready = lineUp && others.some(d => online.has(d.id));
  if (!here && !ready) toast(others.map(d => d.name).join(', ') + ' : pas connecté. Ouvre le site ou l\'app dessus, ou change la sortie.');
  const l = line, to = others.map(d => d.id);
  return { here, ready, send: (event, s, more) => ready && l.send({ type: 'broadcast', event, payload: { from: DEVICE, to, ...more, sound: { id: s.id, is_public: s.is_public, audio_path: s.audio_path, title: s.title, duration_ms: s.duration_ms, fx: s.fx } } }) };
}
function launch(s, solo) {
  if (!solo) s = tuned(s);
  audio(); if (!solo) atFriends(s, 'play');
  const { here, ready, send } = targets();
  if (here) play(s);
  send('play', s);
  if (ready && !here) mimic(s, 0);
}
// Le son joue ailleurs : on montre quand même sa progression ici.
const mimics = new Map();
function mimic(s, from) {
  const secs = s.duration_ms / 1000;
  stop(s.id); clearTimeout(mimics.get(s.id));
  animate(s.id, secs, false, -from);
  mimics.set(s.id, setTimeout(() => playing.has(s.id) || padsOf(s.id).forEach(p => p.classList.remove('playing')), Math.max(0, secs - from) * 1000));
}
// Appui long : boucle jusqu'au relâchement. Renvoie de quoi l'arrêter.
function hold(s, solo) {
  if (!solo) s = tuned(s);
  audio();
  const sent = solo ? null : atFriends(s, 'down');
  const { here, ready, send } = targets();
  if (here) play(s, true);
  else if (ready) { stop(s.id); clearTimeout(mimics.get(s.id)); animate(s.id, LOOP, true); }
  send('hold', s, { down: true });
  const beat = ready && setInterval(() => send('hold', s, { down: true }), 1000);
  return () => { clearInterval(beat); sent?.then(ok => ok && atFriends(s, 'up')); send('hold', s, { down: false }); if (here) finish(s); else if (ready) mimic(s, LOOP); };
}
const HOLD = 250, presses = new Map();
function endPress(id) { const p = presses.get(id); if (p) { presses.delete(id); p(); } }
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, e => endPress(e.pointerId), true);
addEventListener('blur', () => [...presses.keys()].forEach(endPress));
document.addEventListener('visibilitychange', () => { if (document.hidden) [...presses.keys()].forEach(endPress); });
// Les écoutes dans une conversation ou en choisissant un son restent chez toi.
const isSolo = pad => !!pad.closest('[data-solo]');
function pressable(pad, s) {
  let held = false, release = null;
  pad.addEventListener('pointerdown', e => {
    if (e.button || release) return;
    held = false; audio(); load(s).catch(() => {});
    const timer = setTimeout(() => { held = true; release = hold(s, isSolo(pad)); }, HOLD);
    presses.set(e.pointerId, () => { clearTimeout(timer); release?.(); release = null; });
  });
  pad.addEventListener('click', () => { if (held) held = false; else launch(s, isSolo(pad)); });
  pad.addEventListener('keydown', () => { held = false; });
  pad.addEventListener('touchmove', e => { if (release) e.preventDefault(); }, { passive: false });
  pad.addEventListener('contextmenu', e => e.preventDefault());
  return pad;
}

/* Téléphone coché comme sortie : il doit continuer à jouer écran éteint ou app en arrière-plan.
   L'app Android garde un service actif ; dans un navigateur, un fond quasi muet garde la page éveillée. */
let quiet = null, awake = false;
function keepAwake() {
  const on = onPhone && !!me && devices.some(d => d.id === DEVICE && d.plays), was = awake;
  awake = on;
  if (window.SoundboardAndroid) { if (on !== was) window.SoundboardAndroid.background?.(on); return; }
  if (!on) { quiet?.pause(); return; }
  if (!quiet) {
    const rate = 8000, pcm = Int16Array.from({ length: rate * 10 }, () => Math.random() * 40 - 20);
    quiet = new Audio(URL.createObjectURL(wavOf(pcm, rate)));
    quiet.loop = true;
    if (navigator.mediaSession && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: 'Prêt à jouer tes sons', artist: 'Soundboard En Ligne' });
  }
  if (quiet.paused) quiet.play().catch(() => {}); // refusé avant le premier appui sur la page
}
document.addEventListener('pointerup', keepAwake);

const refreshOutput = () => { if (location.hash === '#/sortie' && $('#sortie')) outputPage(); };
let micError = '', micBusy = false;
function outputPage() {
  if (main.contains(document.activeElement) && /^(range|select-one)$/.test(document.activeElement.type)) return;
  const desk = window.SoundboardDesktop?.setStartup ? startupPanel() : '';
  main.replaceChildren(el('div', { class: 'bar' }, el('h1', {}, 'Où jouent tes sons')), el('div', { class: 'outs', id: 'sortie' }, devicesPanel(), aimPanel(), keysPanel(), micPanel(), desk));
}
/* ---------- Raccourcis clavier (Extra) ----------
   Liés au compte : les mêmes sur le site, l'app et le téléphone. Une touche est rangée par sa place sur le clavier.
   Quand l'app Windows est derrière une autre fenêtre, elle écoute elle-même les touches qui n'empêchent pas d'écrire. */
const desktopKeys = window.SoundboardDesktop?.setShortcuts;
let shortcuts = new Map(), refused = new Set(), heard = new Map();
async function loadKeys() {
  const who = me;
  let list = [];
  if (who?.plan === 'extra') {
    list = check(await db.from('shortcuts').select(`key,sound:sounds(${COLS})`).order('key'));
    // Les raccourcis de l'app 1.4.0 étaient gardés sur l'ordinateur : ils rejoignent le compte une seule fois.
    const old = store('sb-raccourcis-' + who.id);
    if (old) {
      let rows = [];
      try { rows = JSON.parse(old).map(k => ({ key: fromAccel(k.key), sound_id: k.sound.id })).filter(k => k.key && !list.some(x => x.key === k.key)); } catch {}
      for (const row of rows) await db.from('shortcuts').insert(row);
      localStorage.removeItem('sb-raccourcis-' + who.id);
      if (rows.length) return loadKeys();
    }
  }
  if (who !== me) return;
  shortcuts = new Map(list.filter(k => k.sound).map(k => [k.key, k.sound]));
  listen(); refreshOutput(); paintKeys();
}
async function setKey(key, s) {
  check(await (s ? db.from('shortcuts').upsert({ key, sound_id: s.id }, { onConflict: 'user_id,key' }) : db.from('shortcuts').delete().eq('user_id', me.id).eq('key', key)));
  s ? shortcuts.set(key, s) : shortcuts.delete(key);
  if (lineUp) line.send({ type: 'broadcast', event: 'raccourcis', payload: {} });
  listen(); refreshOutput(); paintKeys();
}

// Nom des touches : celui du vrai clavier si le navigateur le donne, sinon AZERTY pour un appareil en français.
const AZERTY = { KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', KeyM: ',', Semicolon: 'M', Comma: ';', Period: ':', Slash: '!', Backquote: '²', Minus: ')', Equal: '=', BracketLeft: '^', BracketRight: '$', Quote: 'ù', Backslash: '*', IntlBackslash: '<' };
const QWERTY = { Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Quote: "'", Backslash: '\\', IntlBackslash: '<' };
const NAMED = { Space: 'Espace', Enter: 'Entrée', Backspace: '⌫', Insert: 'Inser', Delete: 'Suppr', Home: '↖', End: 'Fin', PageUp: 'Pg ↑', PageDown: 'Pg ↓', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
const PADS = { Add: '+', Subtract: '-', Multiply: '*', Divide: '/', Decimal: '.', Enter: '↵' };
let caps = {};
if (!onPhone) navigator.keyboard?.getLayoutMap?.().then(m => { caps = Object.fromEntries([...m].map(([c, t]) => [c, t.toUpperCase()])); listen(); paintKeys(); }).catch(() => {});
function capOf(code) {
  if (NAMED[code]) return NAMED[code];
  if (/^Digit/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return PADS[code.slice(6)] || code.slice(6);
  return caps[code] || (/^fr(-(FR|BE|LU|MC))?$/i.test(navigator.language) && AZERTY[code]) || QWERTY[code] || code.replace('Key', '');
}
const MODS = [['Control', 'Ctrl'], ['Alt', 'Alt'], ['Shift', 'Maj']];
function showKey(key) {
  const parts = key.split('+'), code = parts.pop();
  return [...parts.map(m => MODS.find(x => x[0] === m)[1]), (/^Numpad/.test(code) ? 'Pavé ' : '') + capOf(code)].join(' + ');
}
const BINDABLE = /^(Key[A-Z]|Digit\d|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal|Enter)|F([1-9]|1[0-2])|Space|Enter|Backspace|Insert|Delete|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|IntlBackslash)$/;
const keyOf = e => BINDABLE.test(e.code) ? [e.ctrlKey && 'Control+', e.altKey && 'Alt+', e.shiftKey && 'Shift+', e.code].filter(Boolean).join('') : '';

/* App Windows : F1 à F11, pavé numérique, et Ctrl ou Alt avec une lettre ou un chiffre.
   Une lettre seule prise partout empêcherait d'écrire dans les autres apps. */
function toAccel(key) {
  const parts = key.split('+'), code = parts.pop(), cap = capOf(code);
  const base = /^F([1-9]|1[01])$/.test(code) ? code : /^Numpad\d$/.test(code) ? 'num' + code.slice(6) : /^(Key|Digit|Semicolon)/.test(code) && /^[A-Z0-9]$/.test(cap) && /Control|Alt/.test(key) ? cap : '';
  return base && [...parts, base].join('+');
}
function fromAccel(accel) {
  const parts = accel.split('+'), base = parts.pop(), all = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => 'Key' + c).concat('Semicolon');
  const code = /^F\d/.test(base) ? base : /^num/.test(base) ? 'Numpad' + base.slice(3) : /^\d$/.test(base) ? 'Digit' + base : all.find(c => capOf(c) === base);
  return code ? [...['Control', 'Alt', 'Shift'].filter(m => parts.includes(m)), code].join('+') : '';
}
// Devant, la page écoute elle-même : l'appui long marche. Derrière, l'app prend le relais.
let listenJob = Promise.resolve();
function listen() {
  if (!desktopKeys) return;
  listenJob = listenJob.then(async () => {
    heard = new Map([...shortcuts.keys()].map(k => [toAccel(k), k]).filter(x => x[0]));
    refused = new Set((await desktopKeys([...heard.keys()])).map(a => heard.get(a)));
    if (document.hasFocus()) await desktopKeys([]);
  }).catch(console.error);
}
addEventListener('focus', () => { if (desktopKeys) listenJob = listenJob.then(() => document.hasFocus() && desktopKeys([])).catch(console.error); });
addEventListener('blur', listen);
window.SoundboardDesktop?.onShortcut?.(accel => { const s = shortcuts.get(heard.get(accel)); if (s) launch(s); });

const writing = t => t?.closest?.('input:not([type=checkbox],[type=radio],[type=range]), textarea, select, [contenteditable]');
document.addEventListener('keydown', e => {
  if (!me || !BINDABLE.test(e.code) || writing(e.target)) return;
  const dlg = $('#dlg-keys'), open = $$('dialog[open]');
  if (open.length && (open.length > 1 || open[0] !== dlg)) return;
  // Entrée et Espace gardent leur rôle quand on se déplace au clavier.
  if (/^(Enter|Space)$/.test(e.code) && e.target !== document.body && e.target.matches?.(':focus-visible') && e.target !== dlg) return;
  const key = keyOf(e);
  if (dlg.open && kb.mode === 'set') { e.preventDefault(); if (!e.repeat) pickKey(key); return; }
  const s = shortcuts.get(key);
  if (!s) return;
  e.preventDefault();
  if (e.repeat || presses.has(e.code)) return;
  launch(s);
  let release = null;
  const timer = setTimeout(() => { release = hold(s); }, LOOP * 1000);
  presses.set(e.code, () => { clearTimeout(timer); release?.(); });
});
document.addEventListener('keyup', e => { if (presses.has(e.code)) { e.preventDefault(); endPress(e.code); } });

/* Le clavier vu de haut. Chaque rangée : [touche, largeur], en quarts de touche ; sans largeur, 4. */
const row = text => text.split(' ').map(t => { const [code, w] = t.split(':'); return [code, +w || 4]; });
const BOARD = {
  main: [row('Esc:6 F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12:10'), row('Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace:8'),
    row('Tab:6 KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Enter:6'), row('CapsLock:6 KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backslash _:6'),
    row('Shift:5 IntlBackslash KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash Shift:11'), row('Control:6 Win:5 Alt:5 Space:28 Win:5 Win:5 Control:6')],
  nav: [row('_ _ _'), row('Insert Home PageUp'), row('Delete End PageDown'), row('_ _ _'), row('_ ArrowUp _'), row('ArrowLeft ArrowDown ArrowRight')],
  num: [row('_ _ _ _'), row('_ NumpadDivide NumpadMultiply NumpadSubtract'), row('Numpad7 Numpad8 Numpad9 NumpadAdd'), row('Numpad4 Numpad5 Numpad6 _'), row('Numpad1 Numpad2 Numpad3 NumpadEnter'), row('Numpad0:8 NumpadDecimal _')],
};
// Sur téléphone : les touches utiles, assez larges pour le doigt.
const SMALL = { main: [row('F1 F2 F3 F4 F5 F6'), row('F7 F8 F9 F10 F11 F12'), row('Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0'), row('KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP'), row('KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon'), row('KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash'), row('Control:6 Alt:6 Shift:6 Space:14')],
  num: [row('Numpad1 Numpad2 Numpad3 Numpad4 Numpad5'), row('Numpad6 Numpad7 Numpad8 Numpad9 Numpad0')] };
const small = matchMedia('(max-width:900px)');
small.addEventListener('change', () => paintKeys());
const kb = { mode: 'play', mods: new Set(), key: '', sound: null };
const withMods = code => [...['Control', 'Alt', 'Shift'].filter(m => kb.mods.has(m)), code].join('+');

function openKeys(s = null) {
  if (needAccount()) return;
  if (me.plan !== 'extra') {
    confirmBox('Raccourcis clavier', ['Avec la formule ', el('b', {}, 'Extra'), ', chaque touche de ton clavier peut lancer un son, sur le site, dans l\'app et sur ton téléphone.'], 'Voir les formules', 'Plus tard').then(yes => { if (yes) location.hash = '#/premium'; });
    return;
  }
  Object.assign(kb, { mode: s || !shortcuts.size ? 'set' : 'play', key: '', sound: s });
  kb.mods.clear(); paintKeys(true);
  const dlg = $('#dlg-keys');
  if (!dlg.open) dlg.showModal();
  dlg.focus();
}
// Choisir une touche : pour le son demandé, ou pour ouvrir la liste des sons.
async function pickKey(key) {
  if (!key) return;
  const parts = key.split('+'); parts.pop(); kb.mods = new Set(parts);
  if (kb.sound) {
    const s = kb.sound, old = shortcuts.get(key);
    kb.sound = null; kb.mode = 'play';
    try { await setKey(key, s); toast(`${showKey(key)} joue maintenant « ${s.title} »` + (old && old.id !== s.id ? `, à la place de « ${old.title} ».` : '.')); } catch (e) { toast(explain(e)); }
    return;
  }
  kb.key = kb.key === key ? '' : key; paintKeys();
  if (kb.key) $('#key-side').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function keyCap([code, w]) {
  const at = `grid-column:span ${w}`;
  if (code === '_') return el('span', { style: at });
  const mod = MODS.find(m => m[0] === code);
  if (mod) return el('button', { class: 'key mod', style: at, type: 'button', 'aria-pressed': String(kb.mods.has(code)), onclick: () => { kb.mods.has(code) ? kb.mods.delete(code) : kb.mods.add(code); kb.key = ''; paintKeys(); } }, el('b', {}, mod[1]));
  if (!BINDABLE.test(code)) return el('span', { class: 'key off', style: at, 'aria-hidden': 'true' }, el('b', {}, { Esc: 'Échap', Tab: 'Tab', CapsLock: 'Verr' }[code] || ''));
  const key = withMods(code), s = shortcuts.get(key), play = kb.mode === 'play';
  const cap = el('button', { class: 'key' + (s ? ' c-' + s.color + ' used' : '') + (code === 'Enter' ? ' tall' : ''), style: at, type: 'button', title: s ? `${showKey(key)} : ${s.title}` : showKey(key), 'aria-label': s ? `${showKey(key)} : ${s.title}` : showKey(key), 'data-id': play && s ? s.id : null, 'aria-pressed': play ? null : String(kb.key === key) },
    el('b', {}, capOf(code)), s ? el('small', {}, s.title) : '');
  if (!play) cap.addEventListener('click', () => pickKey(key));
  else if (s) { pressable(cap, s); if (playing.has(s.id)) cap.classList.add('playing'); }
  else cap.addEventListener('click', () => toast(`${showKey(key)} n'a pas encore de son. Clique sur « Choisir les sons » pour en mettre un.`));
  return cap;
}
let sideFor;
function paintKeys(fresh) {
  const dlg = $('#dlg-keys');
  if (!fresh && !dlg.open) return;
  const board = small.matches ? SMALL : BOARD;
  $('#key-head').replaceChildren(
    tabs([['play', 'Jouer'], ['set', 'Choisir les sons']], kb.mode, m => { kb.mode = m; kb.key = ''; kb.sound = null; paintKeys(); }),
    el('p', {}, ...[].concat(kb.sound ? ['Appuie sur une touche pour ', el('b', {}, kb.sound.title), '.'] : kb.mode === 'set' ? (kb.key ? ['Quel son pour ', el('b', {}, showKey(kb.key)), ' ?'] : 'Clique sur une touche, puis choisis son son.') : onPhone ? 'Une touche joue son son. Reste appuyé pour répéter le début.' : 'Clique sur une touche ou appuie dessus sur ton clavier. Reste appuyé pour répéter le début du son.')));
  const at = document.activeElement?.closest?.('#key-board') && document.activeElement.title;
  $('#key-board').replaceChildren(...Object.entries(board).map(([name, rows]) => el('div', { class: 'kb ' + name }, name === 'num' && small.matches ? el('small', {}, 'Pavé numérique') : '', ...rows.map(r => el('div', { class: 'kr', style: `grid-template-columns:repeat(${r.reduce((n, k) => n + k[1], 0)},minmax(0,1fr))` }, ...r.map(keyCap))))));
  if (at) $$('.key', $('#key-board')).find(k => k.title === at)?.focus({ preventScroll: true });
  const want = kb.mode === 'set' && kb.key ? kb.key : '';
  if (want && sideFor === want && !fresh) return;
  sideFor = want;
  const side = $('#key-side');
  if (want) {
    const cur = shortcuts.get(want);
    side.replaceChildren(cur ? el('div', { class: 'dev' }, el('kbd', {}, showKey(want)), el('span', {}, cur.title), el('button', { class: 'link', type: 'button', onclick: () => { kb.key = ''; setKey(want).catch(e => toast(explain(e))); } }, 'Retirer')) : '',
      ...browse(s => [el('button', { class: 'btn red wide', type: 'button', onclick: async () => {
        kb.key = '';
        try { await setKey(want, s); toast(`${showKey(want)} joue maintenant « ${s.title} ».`); } catch (e) { toast(explain(e)); }
      } }, 'Choisir')], true));
    return;
  }
  side.replaceChildren(...(shortcuts.size ? [el('h3', {}, shortcuts.size > 1 ? `Tes ${shortcuts.size} raccourcis` : 'Ton raccourci'), el('div', { class: 'key-list' }, ...[...shortcuts].map(([key, s]) => el('div', { class: 'dev' }, el('kbd', {}, showKey(key)),
    el('span', {}, s.title, refused.has(key) ? el('small', {}, 'Prise par une autre app : elle marche seulement quand Soundboard est devant') : ''), el('button', { class: 'link', type: 'button', onclick: () => setKey(key).catch(e => toast(explain(e))) }, 'Retirer'))))] : []),
    el('small', {}, onPhone ? 'Tes raccourcis sont les mêmes sur ton ordinateur.' : "Les touches marchent quand le site ou l'app est devant. Avec l'app Windows, F1 à F11, le pavé numérique, et Ctrl ou Alt avec une lettre marchent aussi pendant un jeu."));
}
function keysPanel() {
  if (!me) return '';
  const extra = me.plan === 'extra', n = shortcuts.size;
  return el('section', { class: 'panel' }, el('h2', {}, 'Raccourcis clavier'),
    el('p', {}, !extra ? "Avec la formule Extra, une touche lance un son. Tes raccourcis te suivent sur le site, l'app et le téléphone." : n ? `${n} touche${n > 1 ? 's lancent' : ' lance'} un son. Tes raccourcis sont les mêmes sur tous tes appareils.` : "Choisis une touche, puis le son qu'elle lance. Tes raccourcis te suivent sur le site, l'app et le téléphone."),
    el('button', { class: 'btn red wide', type: 'button', onclick: () => openKeys() }, 'Ouvrir le clavier'));
}

/* ---------- Jouer aussi chez ses amis ---------- */
let choices = 0; // un choix fait pendant une lecture n'est pas écrasé par elle
let aims = new Map(), dnd = false, told = new Set();
const friendDevs = new Map();
const aimed = () => realFriends().filter(f => aims.get(f.id)?.active);
const names = list => list.map(f => f.username).join(', ').replace(/, ([^,]*)$/, ' et $1');
// phase : play, down (appui long), up (relâché). Renvoie vrai si le son est parti.
async function atFriends(s, phase) {
  if (!me || !limits().chez || !aimed().length) return false;
  if (!s.is_public) { if (phase !== 'up') toast('Ce son est privé : il ne joue pas chez tes amis.'); return false; }
  try {
    const missed = check(await db.rpc('launch_aimed', { sound: s.id, phase, fx: s.fx || null })).filter(n => !told.has(n));
    if (missed.length) { missed.forEach(n => told.add(n)); toast(`Pas joué chez ${names(missed.map(username => ({ username })))} : sons surprise coupés ou mode Ne pas déranger.`); }
    return true;
  } catch (e) { if (!/lancer_vite/.test(e.message)) toast(explain(e)); return false; }
}
async function aim(f, active, device = null) {
  const old = aims.get(f.id); choices++;
  aims.set(f.id, { active, device }); told.delete(f.username); paintAims();
  try { check(await db.rpc('aim_friend', { other: f.id, checked: active, dev: device })); if (lineUp) line.send({ type: 'broadcast', event: 'amis', payload: {} }); }
  catch (e) { old ? aims.set(f.id, old) : aims.delete(f.id); toast(explain(e)); }
  choices++; paintAims(); refreshOutput();
}
async function setDnd(on) {
  dnd = on; choices++; paintAims(); refreshOutput();
  try { check(await db.from('settings').upsert({ user_id: me.id, quiet: on })); if (lineUp) line.send({ type: 'broadcast', event: 'amis', payload: {} }); }
  catch (e) { dnd = !on; toast(explain(e)); paintAims(); refreshOutput(); return; }
  choices++;
  toast(on ? 'Ne pas déranger activé : aucun ami ne peut lancer de son chez toi.' : 'Tes amis peuvent de nouveau lancer des sons chez toi.');
}
const dndButton = () => el('button', { class: 'btn dnd ' + (dnd ? 'red' : 'ghost-dark'), type: 'button', 'aria-pressed': String(dnd), onclick: () => setDnd(!dnd) }, dnd ? 'Ne pas déranger : activé' : 'Ne pas déranger');
// Bandeau sous l'en-tête : on voit toujours si un clic part chez quelqu'un.
function paintAims() {
  const list = me && limits().chez ? aimed() : [], box = $('#aims');
  box.replaceChildren(
    ...(list.length ? [el('span', {}, 'Tes sons jouent aussi chez ', el('b', {}, list.length > 4 ? `${list.length} amis` : names(list)), '.'),
      el('a', { href: '#/sortie' }, 'Modifier'), el('button', { type: 'button', onclick: async () => { for (const f of aimed()) await aim(f, false, aims.get(f.id).device); } }, 'Arrêter')] : []),
    ...(me ? partyNotes() : []),
    ...(me && dnd ? [el('span', {}, el('b', {}, 'Ne pas déranger'), ' est activé.'), el('button', { type: 'button', onclick: () => setDnd(false) }, 'Désactiver')] : []));
  box.hidden = !box.childElementCount;
  $('#dnd')?.replaceChildren(dndButton());
}
function aimPanel() {
  if (!me) return '';
  const list = realFriends(), max = limits().chez, box = el('section', { class: 'panel' }, el('h2', {}, 'Chez quels amis ?'));
  if (!max) box.append(el('p', {}, "Avec Premium ou Extra, coche des amis : les sons que tu lances jouent aussi chez eux, par surprise."), el('a', { class: 'btn red wide', href: '#/premium' }, 'Voir les formules'));
  else if (!list.length) box.append(el('p', {}, "Coche des amis pour que tes sons jouent aussi chez eux. Tu n'as pas encore d'ami."), el('a', { class: 'btn red wide', href: '#/amis' }, 'Ajouter un ami'));
  else {
    const n = aimed().length;
    box.append(el('p', {}, 'Chaque son public que tu lances joue aussi chez les amis cochés. ', el('b', {}, `${n} sur ${max}`), max === 10 ? '. Le son part sur leur appareil connecté, ou le plus utilisé des appareils connectés.' : '. Tu peux choisir leur appareil.'));
    for (const f of list) {
      const a = aims.get(f.id) || {}, row = el('div', { class: 'dev' }, el('label', {}, el('input', { type: 'checkbox', checked: a.active ? '' : null, onchange: e => aim(f, e.target.checked, a.device || null) }), nick(f)));
      if (max === 50) {
        const pick = el('select', { 'aria-label': `Appareil de ${f.username}`, onchange: e => { e.target.blur(); aim(f, true, e.target.value || null); } });
        const fill = () => pick.replaceChildren(el('option', { value: '' }, 'Son appareil le plus utilisé'), ...(friendDevs.get(f.id) || []).map(d => el('option', { value: d.id, selected: d.id === a.device ? '' : null }, d.name)));
        fill(); row.append(pick);
        if (!friendDevs.has(f.id)) { friendDevs.set(f.id, []); db.rpc('friend_devices', { other: f.id }).then(check).then(d => { friendDevs.set(f.id, d); fill(); }).catch(console.error); }
      }
      box.append(row);
    }
  }
  box.append(el('h3', {}, 'Et chez toi ?'), el('p', {}, 'En mode Ne pas déranger, aucun ami ne peut lancer de son sur tes appareils.'), dndButton());
  return box;
}
function startupPanel() {
  const box = el('input', { type: 'checkbox', disabled: '', onchange: async () => {
    try { box.checked = await window.SoundboardDesktop.setStartup(box.checked); }
    catch { box.checked = !box.checked; toast("Le réglage n'a pas pu être enregistré."); }
  } });
  window.SoundboardDesktop.getStartup().then(on => { box.checked = on; box.disabled = false; }).catch(() => {});
  return el('section', { class: 'panel' }, el('h2', {}, "L'app en arrière-plan"),
    el('p', {}, "Quand tu fermes la fenêtre, l'app reste ouverte près de l'horloge de Windows et joue toujours tes sons. Pour la quitter vraiment, fais un clic droit sur son icône, puis « Quitter »."),
    el('label', { class: 'set chk' }, box, " Ouvrir l'app en arrière-plan au démarrage de Windows"));
}
function devicesPanel() {
  const box = el('section', { class: 'panel' }, el('h2', {}, 'Sur quels appareils ?'));
  if (!me) {
    box.append(el('p', {}, "Connecte-toi pour lancer un son sur un appareil depuis un autre, par exemple sur l'ordinateur depuis ton téléphone."), el('button', { class: 'btn red', type: 'button', onclick: () => openAuth('login') }, 'Me connecter'));
    return box;
  }
  const save = async (d, part) => {
    devicesAsk++;
    devices = devices.map(x => x.id === d.id ? { ...x, ...part } : x);
    refreshOutput();
    try { check(await db.from('devices').update(part).eq('id', d.id).eq('user_id', me.id)); tellDevices(); }
    catch (e) { toast(explain(e)); }
    loadDevices().catch(console.error);
  };
  box.append(el('p', {}, devices.some(d => d.plays) ? "Quel que soit l'appareil où tu cliques, le son joue seulement sur les appareils cochés." : "Rien n'est coché : chaque son joue sur l'appareil où tu cliques. Coche un ou plusieurs appareils pour choisir."));
  for (const d of devices) {
    const here = d.id === DEVICE, up = here || online.has(d.id);
    box.append(el('div', { class: 'dev' },
      el('label', {}, el('input', { type: 'checkbox', checked: d.plays ? '' : null, onchange: e => save(d, { plays: e.target.checked }) }),
        el('span', {}, d.name, el('small', {}, here ? 'Cet appareil' : up ? 'Connecté' : 'Pas connecté'))),
      el('button', { class: 'link', type: 'button', onclick: () => renameDevice(d, name => save(d, { name })) }, 'Renommer'),
      here || up ? '' : el('button', { class: 'link', type: 'button', onclick: async () => {
        try { check(await db.from('devices').delete().eq('id', d.id).eq('user_id', me.id)); devicesAsk++; devices = devices.filter(x => x.id !== d.id); tellDevices(); } catch (e) { toast(explain(e)); }
        refreshOutput();
      } }, 'Oublier')));
  }
  box.append(el('label', { class: 'set chk' }, el('input', { type: 'checkbox', checked: calm() ? null : '', onchange: e => { store('sb-calme', e.target.checked ? '0' : '1'); showUp(); } }), " Laisser mes amis lancer des sons sur cet appareil"));
  box.append(el('small', {}, "Pour ajouter un appareil, ouvre le site ou l'app dessus avec le même compte. Il doit rester ouvert pour jouer les sons." + (onPhone ? " Si ce téléphone est coché, il joue aussi écran éteint ou quand tu utilises une autre app, tant que tu ne fermes pas la page." : '')));
  return box;
}
function renameDevice(d, done) {
  $('#more-title').textContent = "Renommer l'appareil";
  const input = el('input', { maxlength: 30, required: '', value: d.name });
  $('#more-body').replaceChildren(el('form', { onsubmit: e => {
    e.preventDefault();
    const n = input.value.trim(); if (!n) return;
    $('#dlg-more').close(); if (n !== d.name) done(n);
  } }, el('label', {}, 'Nom', input), el('button', { class: 'btn red wide' }, 'Enregistrer')));
  $('#dlg-more').showModal();
}
let cableState = '';
function cableStep(link) {
  const credit = el('small', {}, link('https://www.vb-cable.com', 'VB-CABLE (www.vb-cable.com)'), " est un donationware de VB-Audio : toutes les participations sont les bienvenues.");
  if (mic.cables.length) return el('li', {}, 'Le câble audio est installé. ', credit);
  if (!window.SoundboardDesktop) return el('li', {}, "Installe le câble audio qui relie le site à Discord. Le plus simple : la ", link('https://github.com/edolorax/soundboard-en-ligne/releases/latest/download/Soundboard-En-Ligne-Windows.exe', "dernière version de l'app Windows"), " l'installe en un clic. ", credit);
  const text = { wait: 'Installation…', ok: "Câble installé. Redémarre l'ordinateur, puis reviens ici.", refus: "L'installation n'a pas abouti. Réessaie et accepte la demande de Windows." }[cableState];
  return el('li', {}, "Installe le câble audio qui relie l'app à Discord, puis redémarre l'ordinateur. Windows te demandera ton accord.",
    el('button', { class: 'btn red wide', type: 'button', style: 'margin:10px 0', disabled: cableState === 'wait' ? '' : null, onclick: async () => {
      cableState = 'wait'; refreshOutput();
      cableState = await window.SoundboardDesktop.installCable().catch(() => 'refus');
      await listAudio().catch(() => {}); refreshOutput();
    } }, 'Installer le câble audio'),
    text ? el('p', { role: 'status', class: 'on-air' }, text) : '', credit);
}
function micPanel() {
  const box = el('section', { class: 'panel' }, el('h2', {}, 'Dans ton micro (Discord, jeux…)'));
  const link = (href, t) => el('a', { href, target: '_blank', rel: 'noopener' }, t);
  if (onPhone) {
    box.append(el('p', {}, "Android et iPhone empêchent une app d'envoyer du son dans le micro d'une autre. Mais ton téléphone peut servir de télécommande :"),
      el('ol', {}, el('li', {}, "Rejoins l'appel depuis ton ordinateur."), el('li', {}, "Sur l'ordinateur, ouvre cette page et active l'envoi dans le micro."), el('li', {}, "Coche l'ordinateur dans la liste des appareils."), el('li', {}, "Lance tes sons depuis le téléphone : tout l'appel les entend.")));
    return box;
  }
  if (!canMic) {
    box.append(el('p', {}, oldApp ? "Ta version de l'app est trop ancienne pour cette fonction. Installe la nouvelle par-dessus, sans rien désinstaller." : "Ton navigateur ne permet pas cette fonction. Utilise l'app Windows, Chrome ou Edge."),
      link('https://github.com/edolorax/soundboard-en-ligne/releases/latest/download/Soundboard-En-Ligne-Windows.exe', "Télécharger l'app Windows"));
    return box;
  }
  const toggle = async on => {
    if (micBusy) return;
    micBusy = true; micError = ''; refreshOutput();
    try { on ? await micOn() : micOff(); } catch (e) { console.error(e); micError = explain(e); }
    micBusy = false; refreshOutput();
  };
  const pick = (label, list, cur, key) => el('label', { class: 'set' }, label, el('select', { onchange: e => { setOut({ [key]: e.target.value }); toggle(true); } },
    ...list.map(d => el('option', { value: d.deviceId, selected: d.deviceId === cur ? '' : null }, d.label))));
  const vol = (label, key) => { const node = el('output', {}, out[key] + ' %'); return el('label', { class: 'set' }, label + ' : ', node, el('input', { type: 'range', min: 0, max: 200, step: 5, value: out[key], oninput: e => { setOut({ [key]: +e.target.value }); node.textContent = out[key] + ' %'; if (mic.on) mic[key].gain.value = out[key] / 100; } })); };
  if (mic.on) box.append(el('p', { class: 'on-air' }, 'Actif : ta voix et tes sons partent dans le câble.'), pick('Ton micro', mic.mics, mic.input, 'micId'), pick('Câble virtuel', mic.cables, mic.cable, 'cableId'), vol('Volume de ta voix', 'voice'), vol('Volume des sons pour les autres', 'sounds'));
  else box.append(el('p', {}, "Les personnes en appel entendent ta voix et tes sons, même plusieurs à la fois."));
  if (micError) box.append(el('p', { class: 'error', role: 'alert' }, micError));
  box.append(el('label', { class: 'set chk' }, el('input', { type: 'checkbox', checked: out.hear ? '' : null, onchange: e => setOut({ hear: e.target.checked }) }), " J'entends aussi mes sons"),
    el('button', { class: 'btn wide ' + (mic.on ? 'ghost-dark' : 'red'), type: 'button', disabled: micBusy ? '' : null, onclick: () => toggle(!mic.on) }, mic.on ? 'Arrêter' : micBusy ? 'Activation…' : "Activer l'envoi dans le micro"),
    el('details', { open: mic.on ? null : '' }, el('summary', {}, 'À régler une seule fois'),
      el('ol', {},
        cableStep(link),
        el('li', {}, 'Dans Windows, Paramètres, Système, Son : vérifie que ton casque et ton vrai micro sont toujours choisis par défaut.'),
        el('li', {}, "Clique sur « Activer l'envoi dans le micro » ici."),
        el('li', {}, 'Dans Discord, Paramètres utilisateur, Voix et vidéo : choisis « CABLE Output » comme périphérique d\'entrée (son nom contient « VB-Audio Virtual Cable »). Garde ton casque en sortie.'),
        el('li', {}, "Toujours dans Discord, désactive la suppression du bruit, l'annulation de l'écho et le contrôle automatique du gain : sinon, Discord coupe tes sons."))),
    el('small', {}, "Quand l'envoi est arrêté, remets ton micro habituel dans Discord, sinon on ne t'entend plus."));
  return box;
}

/* ---------- Compte ---------- */
let me = null, votes = new Map(), favs = new Set(), folders = [], inFolder = new Set(), admin = false, pending = 0;
const fkey = (f, s) => f + '/' + s;
async function loadMe(user) {
  me = null; votes = new Map(); favs = new Set(); folders = []; inFolder = new Set(); admin = false; pending = 0;
  if (user) {
    const [p, v, f, d, c, ad, g] = (await Promise.all([
      db.from('profiles').select('username,plan,grade').eq('id', user.id).maybeSingle(),
      db.from('votes').select('sound_id,value'),
      every(() => db.from('favorites').select('sound_id').order('sound_id')).then(data => ({ data })),
      db.from('folders').select('id,name,color,image_path,layout').order('created_at'),
      db.from('folder_sounds').select('folder_id,sound_id'),
      db.from('admins').select('user_id'),
      db.from('suggestions').select('id,sounds!inner(user_id)').eq('sounds.user_id', user.id),
    ])).map(check);
    if (!p) { await db.auth.signOut(); return; }
    me = { id: user.id, username: p.username, plan: p.plan, grade: p.grade };
    votes = new Map(v.map(x => [x.sound_id, x.value]));
    favs = new Set(f.map(x => x.sound_id));
    folders = d; admin = ad.length > 0; pending = g.length;
    inFolder = new Set(c.map(x => fkey(x.folder_id, x.sound_id)));
  }
  showAccount();
  $('[data-nav=signalements]').hidden = !admin; showPending();
  if (admin) showReports().catch(console.error);
  connectLine().catch(console.error); loadKeys().catch(console.error); loadFx().catch(console.error); loadParties().catch(console.error);
}
// Le pseudo prend l'effet de la formule, partout où il s'affiche.
// Le grade admin passe avant la formule : même taille que l'Extra, en rubis.
const look = a => a?.grade === 'admin' ? 'extra is-admin' : a?.plan || 'gratuit';
const nick = a => el('span', { class: 'nick is-' + look(a) }, el('span', {}, a?.username || '?'));
const rankTag = a => a?.grade === 'admin' ? el('b', { class: 'tag' }, 'Admin') : '';
function showAccount() {
  $('#account').className = 'btn ghost-dark' + (me && look(me) !== 'gratuit' ? ' vip is-' + look(me) : '');
  $('#account').replaceChildren(el('span', {}, me ? me.username : 'Connexion'));
}
const showPending = () => $('[data-nav=liste]').classList.toggle('live', pending > 0);
function needAccount() {
  if (me) return false;
  openAuth('signup'); return true;
}
let authMode;
function openAuth(mode) {
  authMode = mode;
  const f = $('#auth-form');
  $('#auth-title').textContent = { signup: 'Créer un compte', login: 'Connexion', forgot: 'Mot de passe oublié', reset: 'Nouveau mot de passe' }[mode];
  $('#auth-submit').textContent = { signup: 'Créer mon compte', login: 'Me connecter', forgot: 'Recevoir un lien', reset: 'Enregistrer' }[mode];
  $$('[data-for]', f).forEach(l => {
    const on = l.dataset.for.split(' ').includes(mode);
    l.hidden = !on; const i = $('input', l); i.disabled = !on; i.required = on;
  });
  $('#auth-note').hidden = mode !== 'signup';
  f.password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $$('[data-mode]', f).forEach(b => b.hidden = mode === 'reset' || b.dataset.mode === mode || (b.dataset.mode === 'forgot' && mode === 'signup'));
  $('.error', f).textContent = '';
  if (!$('#dlg-auth').open) $('#dlg-auth').showModal();
}
function onSubmit(form, run) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const b = $('button.wide', form), err = $('.error', form);
    if (b.disabled) return;
    b.disabled = true; err.textContent = '';
    try { await run(form); } catch (x) { console.error(x); err.textContent = explain(x); }
    finally { b.disabled = false; }
  });
}
onSubmit($('#auth-form'), async f => {
  const email = f.email.value.trim(), password = f.password.value, back = location.origin + location.pathname;
  const done = msg => { $('#dlg-auth').close(); f.reset(); toast(msg); };
  if (authMode === 'login') { check(await db.auth.signInWithPassword({ email, password })); done('Te voilà connecté.'); }
  else if (authMode === 'forgot') { check(await db.auth.resetPasswordForEmail(email, { redirectTo: back })); done('Si un compte existe, le lien vient de partir par e-mail.'); }
  else if (authMode === 'reset') { check(await db.auth.updateUser({ password })); done('Mot de passe changé.'); }
  else {
    const username = f.username.value.trim();
    const taken = check(await db.from('profiles').select('id').ilike('username', username.replace(/_/g, '\\_')).limit(1));
    if (taken.length) throw oops('Ce pseudo est déjà pris.');
    const { session } = check(await db.auth.signUp({ email, password, options: { data: { username }, emailRedirectTo: back } }));
    done(session ? 'Bienvenue !' : 'Presque fini : ouvre le lien que tu viens de recevoir par e-mail.');
  }
});

/* ---------- Affichage ---------- */
const signed = new Map();
async function signImages(items) {
  const paths = items.filter(x => x.image_path && !x.is_public && !signed.has(x.image_path)).map(x => x.image_path);
  if (!paths.length) return;
  const { data } = await db.storage.from('images-private').createSignedUrls(paths, 86400);
  (data || []).forEach(d => d.signedUrl && signed.set(d.path, d.signedUrl));
}
const imageOf = x => !x.image_path ? null : x.is_public ? db.storage.from('images-public').getPublicUrl(x.image_path).data.publicUrl : signed.get(x.image_path);

/* Disposition : centre x,y et taille w,h en % du carré, rotation r en degrés.
   Pour le texte, w et h étirent la taille de base. null = disposition par défaut. */
const INKS = { auto: '', blanc: '#fff', noir: '#3a0b06', jaune: '#ffcb2e', rouge: '#d92316' };
const clamp = (v, min, max, def) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const cleanBox = (o, d) => ({ x: clamp(o.x, -50, 150, d.x), y: clamp(o.y, -50, 150, d.y), w: clamp(o.w, 5, 500, d.w), h: clamp(o.h, 5, 500, d.h), r: clamp(o.r, -180, 180, 0) });
const MAX_TEXTS = 5;
const imageBox = i => i ? cleanBox(i, { x: 50, y: 50, w: 100, h: 100 }) : { x: 50, y: 50, w: 100, h: 100, r: 0 };
function textBox(t, text, hasImg) {
  const size = text.length > 14 || text.split(/\s/).some(w => w.length > 9) ? 100 : 130;
  const dt = hasImg ? { x: 50, y: 80, w: 82, h: 82, r: 0 } : { x: 50, y: 50, w: size, h: size, r: 0 };
  return { ...(t ? cleanBox(t, dt) : dt), c: t && INKS[t.c] ? t.c : 'auto', b: t ? !!t.b : hasImg };
}
/* Les textes du bouton. layout.x en donne la liste, même vide ; sans elle, il y a un seul texte, le nom.
   s : ce qui est écrit ; null = le nom du son ou du dossier. p : disposition. */
const textsOf = layout => Array.isArray(layout?.x)
  ? layout.x.slice(0, MAX_TEXTS).map(p => ({ s: typeof p?.s === 'string' ? p.s.slice(0, 40) : null, p: p || {} }))
  : [{ s: null, p: layout?.t || null }];
// L'image cache-t-elle tout le carré, même penchée ?
function covers({ x, y, w, h, r }) {
  const a = r * Math.PI / 180;
  return [[0, 0], [100, 0], [0, 100], [100, 100]].every(([cx, cy]) => {
    const dx = cx - x, dy = cy - y;
    return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= w / 2 + .5 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= h / 2 + .5;
  });
}
function fillPad(pad, { color, text, img, layout }) {
  const I = imageBox(layout?.i), texts = textsOf(layout).map(t => { const s = t.s ?? text; return { s, ...textBox(t.p, s, !!img), own: t.s !== null }; });
  [...COLORS, ...MORE].forEach(c => pad.classList.toggle('c-' + c, c === color));
  // Une image plein cadre et rien d'autre : la couleur du bouton disparaît, même sur les bords.
  pad.classList.toggle('bare', !!img && !texts.some(t => t.s.trim()) && covers(I));
  if (texts.some(t => !t.own)) { pad.removeAttribute('aria-label'); pad.removeAttribute('title'); } else { pad.setAttribute('aria-label', text); pad.title = text; }
  let face = $('.face', pad);
  if (!face) { face = el('span', { class: 'face' }, el('i')); pad.replaceChildren(face); }
  let pic = $('img', face);
  if (!img) pic?.remove();
  else {
    if (!pic) face.prepend(pic = el('img', { alt: '', loading: 'lazy', draggable: 'false' }));
    if (pic.getAttribute('src') !== img) pic.setAttribute('src', img);
    Object.assign(pic.style, { left: I.x + '%', top: I.y + '%', width: I.w + '%', height: I.h + '%', transform: `translate(-50%,-50%) rotate(${I.r}deg)` });
  }
  $$('b', face).slice(texts.length).forEach(b => b.remove());
  texts.forEach((t, n) => {
    let b = $$('b', face)[n];
    if (!b) face.insertBefore(b = el('b'), $('i', face));
    b.textContent = t.s; b.classList.toggle('band', t.b && !!t.s.trim());
    Object.assign(b.style, { left: t.x + '%', top: t.y + '%', color: INKS[t.c], transform: `translate(-50%,-50%) rotate(${t.r}deg) scale(${t.w / 100},${t.h / 100})` });
  });
  return pad;
}
function soundPad(s) {
  const pad = fillPad(pressable(el('button', { class: 'pad', type: 'button', 'data-id': s.id, onpointerenter: () => ctx && load(s).catch(() => {}) }), s), { color: s.color, text: s.title, img: imageOf(s), layout: s.layout });
  if (playing.has(s.id)) pad.classList.add('playing');
  return pad;
}
// La durée s'affiche sous le bouton, jamais dessus : elle cacherait le texte ou l'image.
const timeOf = s => el('span', { class: 'time' }, fr(s.duration_ms / 1000) + ' s');
// Les flèches de vote d'un son, avec son score au milieu.
function voteButtons(s, changed) {
  const up = icon('up', 'Pour', () => vote(1), votes.get(s.id) === 1);
  const down = icon('down', 'Contre', () => vote(-1), votes.get(s.id) === -1);
  const score = el('output', { 'aria-label': 'Score' }, String(s.score));
  let busy = false;
  async function vote(v) {
    if (needAccount() || busy) return;
    busy = true;
    const old = votes.get(s.id) || 0, now = old === v ? 0 : v;
    const show = x => { up.setAttribute('aria-pressed', x === 1); down.setAttribute('aria-pressed', x === -1); };
    show(now); score.textContent = s.score + now - old;
    try {
      const t = db.from('votes');
      check(await (!now ? t.delete().eq('sound_id', s.id).eq('user_id', me.id)
        : old ? t.update({ value: now }).eq('sound_id', s.id).eq('user_id', me.id)
        : t.insert({ sound_id: s.id, value: now })));
      s.score += now - old;
      now ? votes.set(s.id, now) : votes.delete(s.id);
      changed?.(now - old);
    } catch (e) { show(old); score.textContent = s.score; toast(explain(e)); }
    busy = false;
  }
  return [up, score, down];
}
function soundCard(s) {
  const pad = soundPad(s);
  const star = icon('star', 'Favori', fav, favs.has(s.id));
  let busy = false;
  async function fav() {
    if (needAccount() || busy) return;
    busy = true;
    const on = !favs.has(s.id);
    star.setAttribute('aria-pressed', on);
    try {
      check(await (on ? db.from('favorites').insert({ sound_id: s.id }) : db.from('favorites').delete().eq('sound_id', s.id).eq('user_id', me.id)));
      on ? favs.add(s.id) : favs.delete(s.id);
      toast(on ? 'Ajouté à ta liste.' : 'Retiré de tes favoris.');
    } catch (e) { star.setAttribute('aria-pressed', !on); toast(explain(e)); }
    busy = false;
  }
  return el('article', { class: 'card' }, pad, fxButton(s),
    el('p', { class: 'who with-time' }, el('span', { class: 'by' }, ...(s.is_public ? [playerLink(s.author)] : ['Privé'])), timeOf(s)),
    el('div', { class: 'acts' },
      el('div', { class: 'votes' }, ...(s.is_public ? voteButtons(s) : [])),
      el('div', { class: 'votes' }, me?.id !== s.user_id ? friendIcon(s) : '', star, icon('more', "Plus d'options", () => openMore(s, star)))));
}
const empty = (title, text, label, onclick) => el('div', { class: 'empty' }, el('h2', {}, title), el('p', {}, text), label && el('button', { class: 'btn red', type: 'button', onclick }, label));
const tabs = (items, cur, pick) => el('div', { class: 'tabs' }, ...items.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: () => pick(k) }, t)));

let sort = 'top', query = '', span = 0, wanted = '', tab = 'tout', run = 0;
async function render() {
  const mine = ++run, [, page, id] = location.hash.split('/');
  const text = page && $('#page-' + CSS.escape(page));
  const cur = page === 'liste' || page === 'dossier' ? 'liste' : page === 'signalements' && admin ? page : ['app', 'sortie', 'premium', 'amis', 'podium', 'joueur', 'comptes', 'hasard'].includes(page) ? page : text ? 'texte' : 'accueil';
  $$('[data-nav]').forEach(a => a.dataset.nav === cur ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const stale = () => mine !== run;
  $('#add').hidden = cur !== 'accueil' && cur !== 'joueur';
  if (cur !== 'amis') chatWith = null;
  mtStop();
  document.body.classList.toggle('mid', cur === 'podium' || cur === 'premium');
  // Ma liste s'affiche seule, sans l'en-tête du site.
  document.body.classList.toggle('solo', cur === 'liste' && !!me);
  try {
    if (text) { main.replaceChildren(text.content.cloneNode(true)); if (page === 'premium') showPlans(); scrollTo(0, 0); }
    else if (cur === 'sortie') { friendDevs.clear(); outputPage(); if (window.SoundboardDesktop && !mic.cables.length) listAudio().then(() => mic.cables.length && refreshOutput()).catch(() => {}); }
    else if (cur === 'signalements') await reportsPage(stale);
    else if (cur === 'accueil') await home(stale);
    else if (cur === 'podium') await podiumPage(stale);
    else if (cur === 'comptes') await accountsPage(stale);
    else if (cur === 'hasard') await partyPage(stale);
    else if (cur === 'joueur') await playerPage(id, stale);
    else if (cur === 'amis') {
      if (me) await friendsPage(id, stale);
      else main.replaceChildren(empty('Retrouve tes amis', 'Crée un compte pour ajouter tes amis, leur écrire et leur envoyer des sons.', 'Créer un compte', () => openAuth('signup')));
    }
    else if (!me) main.replaceChildren(empty('Ta liste à toi', 'Crée un compte pour garder tes sons préférés, ajouter les tiens et les ranger dans des dossiers.', 'Créer un compte', () => openAuth('signup')));
    else if (page === 'dossier') await folderPage(id, stale);
    else await listPage(stale);
  } catch (e) {
    console.error(e);
    if (!stale()) main.replaceChildren(empty('Impossible de charger les sons', explain(e), 'Réessayer', render));
  }
}
/* Abonnements : la fonction « abonnement » parle à Stripe. mode : off, test ou live ; can : ce compte peut payer ; sub : abonnement en cours. */
let pay = { mode: 'off', can: false, sub: null }, payAsk = 0;
async function billing(action, more) {
  const { data, error } = await db.functions.invoke('abonnement', { body: { action, ...more } });
  if (error) throw oops('Le paiement ne répond pas. Réessaie dans un instant.');
  if (data.error) throw oops({ connexion: "Connecte-toi d'abord.", aucun: "Tu n'as pas d'abonnement en cours.", deja: 'Tu as déjà cette formule.', ferme: "Les abonnements ne sont pas encore ouverts." }[data.error] || "Ça n'a pas marché. Réessaie dans un instant.");
  return data;
}
async function loadPay(action = 'etat') {
  const n = ++payAsk;
  let got = { mode: 'off', can: false };
  try { got = await billing(action); } catch (e) { console.error(e); if (action !== 'etat') throw e; }
  if (n !== payAsk) return;
  pay = { sub: null, ...got };
  $('#stop-sub').hidden = !pay.sub || pay.sub.cancels;
  if ($('.plans', main)) showPlans();
}
const dayOf = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
let paying = false;
// Ouvre une page de Stripe. Dans les apps, elle s'ouvre dans le navigateur.
async function goPay(action, plan) {
  if (plan && needAccount()) return;
  if (paying) return;
  paying = true;
  toast('Ouverture de la page de paiement…');
  try { const { url } = await billing(action, { plan }); if (appVersion) toast("La page de paiement s'ouvre dans ton navigateur. Reviens ici quand c'est fini."); location.href = url; } catch (e) { toast(explain(e)); }
  paying = false;
}
async function stopSub() {
  const { sub } = pay;
  if (!sub || !await confirmBox('Résilier ton abonnement ?', [`Tu gardes ${PLANS[sub.plan].nom} jusqu'au ${dayOf(sub.until)}, puis tu passes en Gratuit. Tu ne seras plus prélevé.`], 'Oui, résilier', 'Non, le garder')) return;
  try { await loadPay('resilier'); toast(`C'est résilié. ${PLANS[sub.plan].nom} reste actif jusqu'au ${dayOf(sub.until)}.`); } catch (e) { toast(explain(e)); }
}
function showPlans() {
  const cur = me?.plan || 'gratuit', { sub, can, mode } = pay;
  $$('.plan', main).forEach(card => {
    const plan = card.dataset.plan, on = plan === cur, free = plan === 'gratuit', buy = can && !admin && !on && !free;
    card.classList.toggle('active', on);
    card.classList.toggle('pick', (admin || buy) && !on);
    card.lastElementChild.replaceWith(on ? el('p', { class: 'on' }, 'Activé')
      : el('button', { class: 'btn', type: 'button', disabled: !admin && !buy }, admin ? (free ? 'Revenir au gratuit' : 'Activer') : free ? 'Inclus' : !buy ? 'Bientôt disponible' : sub ? 'Passer à ' + PLANS[plan].nom : "S'abonner"));
    card.onclick = admin && !on ? () => choosePlan(plan) : buy ? () => goPay('payer', plan) : null;
  });
  const btn = (text, cls, onclick) => el('button', { class: 'btn ' + cls, type: 'button', onclick }, text), box = $('#sub-state', main), late = sub?.status === 'past_due';
  box.replaceChildren(...(sub ? [el('div', { class: 'sub-card' + (late ? ' late' : '') }, el('p', {}, el('b', {}, 'Abonnement ' + PLANS[sub.plan].nom), late ? ' : le dernier paiement a échoué. Mets ta carte à jour pour garder ta formule.' : sub.cancels ? ` : résilié, actif jusqu'au ${dayOf(sub.until)}.` : ` : prochain paiement le ${dayOf(sub.until)}.`),
      btn(late ? 'Mettre ma carte à jour' : 'Carte et factures', 'ghost-dark', () => goPay('gerer')),
      sub.cancels ? btn('Garder mon abonnement', 'red', async () => { try { await loadPay('reprendre'); toast('Ton abonnement continue.'); } catch (e) { toast(explain(e)); } }) : btn('Résilier mon abonnement', 'ghost-dark', stopSub))] : []),
    ...(admin && can ? [el('div', { class: 'sub-card' }, el('p', {}, el('b', {}, mode === 'live' ? 'Paiement réel' : 'Paiement en test'), mode === 'live' ? ' : ces boutons te font vraiment payer.' : ' : visible par toi seul. Carte de test : 4242 4242 4242 4242.'),
      ...['premium', 'extra'].map(p => btn('Payer ' + PLANS[p].nom, 'ghost-dark', () => goPay('payer', p))))] : []));
  $('#sale-terms', main).hidden = !can;
}
// Retour de la page de paiement : on relit tout de suite la formule chez Stripe.
async function backFromPay(done) {
  if (!me) { if (done) toast("Merci ! Ta formule est active sur ton compte : tu peux revenir dans l'app."); return; }
  try {
    await loadPay('relire');
    const { data } = await db.from('profiles').select('plan').eq('id', me.id).single();
    if (data) planIs(data.plan);
    if (done) toast(pay.sub ? `Merci ! ${PLANS[pay.sub.plan].nom} est activé.` : 'Paiement en cours de validation. Ta formule arrive dans un instant.');
  } catch (e) { toast(explain(e)); }
}
function planIs(plan) {
  if (!me || me.plan === plan) return;
  me.plan = plan; showAccount(); paintAims(); loadKeys().catch(console.error); loadFx().catch(console.error);
  if (!$('dialog[open]')) render();
}
let choosing = false;
async function choosePlan(plan) {
  if (choosing) return;
  choosing = true;
  try {
    check(await db.rpc('choose_plan', { p: plan }));
    me.plan = plan; showAccount(); showPlans(); paintAims(); loadKeys().catch(console.error); loadFx().catch(console.error);
    toast(`Formule ${PLANS[plan].nom} activée.`);
  } catch (e) { toast(explain(e)); }
  choosing = false;
}
let searchTimer;
// Tranches de durée de l'accueil, en secondes : ]de, à].
const SPANS = [[0, 5], [5, 10], [10, 20], [20, 30], [30, 40], [40, 50], [50, 60]];
const spanBar = () => el('div', { class: 'spans', role: 'group', 'aria-label': 'Durée des sons' },
  el('button', { type: 'button', 'aria-pressed': String(!span), onclick: () => { span = 0; render(); } }, 'Toutes'),
  ...SPANS.map(([from, to]) => el('button', { type: 'button', 'aria-pressed': String(span === to), title: `De ${from + 1} à ${to} secondes`, 'aria-label': `De ${from + 1} à ${to} secondes`,
    onclick: () => { span = span === to ? 0 : to; render(); } }, to + ' s')));
async function home(stale) {
  let grid = $('#home-grid');
  if (!grid) {
    grid = el('div', { class: 'grid', id: 'home-grid' });
    main.replaceChildren(el('div', { class: 'bar' }, el('h1', {}, 'Tous les sons'),
      el('input', { class: 'search', type: 'search', placeholder: 'Chercher un son', 'aria-label': 'Chercher un son', value: query,
        oninput: e => { query = e.target.value.trim(); clearTimeout(searchTimer); searchTimer = setTimeout(render, 250); } }), el('span', { id: 'sort' })),
      el('div', { class: 'under' }, el('p', { class: 'hint' }, 'Un clic joue le son. Reste appuyé pour répéter son début en boucle.'), el('span', { id: 'spans' })), grid);
  }
  $('#spans').replaceChildren(spanBar());
  $('#sort').replaceChildren(tabs([['top', 'Les mieux votés'], ['new', 'Nouveaux']], sort, k => { sort = k; render(); }));
  const fetchPage = async from => {
    let q = db.from('sounds').select(COLS).eq('is_public', true);
    if (query) q = q.ilike('title', '%' + query.replace(/[\\%_]/g, '\\$&') + '%');
    if (span) q = q.gt('duration_ms', SPANS.find(x => x[1] === span)[0] * 1000).lte('duration_ms', span * 1000);
    if (sort === 'top') q = q.order('score', { ascending: false });
    return check(await q.order('created_at', { ascending: false }).order('id').range(from, from + PAGE - 1));
  };
  const seen = new Set();
  const cards = list => list.filter(s => !seen.has(s.id) && seen.add(s.id)).map(soundCard);
  const first = await fetchPage(0);
  if (stale()) return;
  $$('.more, .empty', main).forEach(n => n.remove());
  grid.replaceChildren(...cards(first));
  if (!first.length) main.append(span ? empty('Aucun son de cette durée', query ? 'Essaie une autre durée ou un autre mot.' : 'Choisis une autre durée pour écouter des sons.') : query ? empty('Aucun son trouvé', 'Essaie un autre mot.') : empty('Aucun son pour le moment', 'Publie le premier !', 'Ajouter un son', openSound));
  if (first.length === PAGE) {
    let from = PAGE;
    const b = el('button', { class: 'btn red more', type: 'button', onclick: async () => {
      b.disabled = true;
      try {
        const next = await fetchPage(from);
        if (stale()) return;
        from += PAGE; grid.append(...cards(next));
        if (next.length < PAGE) b.remove();
      } catch (e) { toast(explain(e)); }
      b.disabled = false;
    } }, 'Voir plus de sons');
    main.append(b);
  }
}
const go = k => () => { tab = tab === k ? 'tout' : k; scrollTo(0, 0); render(); };
function listTop() {
  const mine = tab === 'miens' || tab === 'propositions';
  return el('div', { class: 'top' },
    el('button', { class: 'btn ghost-dark', type: 'button', onclick: () => { tab = 'tout'; location.hash = '#/'; } }, 'Quitter ma liste'),
    el('div', { class: 'picks' },
      el('button', { type: 'button', class: pending ? 'live' : '', 'aria-pressed': String(mine), onclick: go(tab === 'propositions' ? 'propositions' : 'miens') }, 'Mes créations'),
      el('button', { type: 'button', 'aria-pressed': String(tab === 'favoris'), onclick: go('favoris') }, 'Mes favoris'),
      el('button', { type: 'button', onclick: () => openKeys() }, 'Raccourcis'),
      el('button', { type: 'button', onclick: () => { location.hash = '#/hasard'; } }, 'Mode hasard')));
}
const plusPad = (text, onclick, cls = '') => el('button', { class: 'plus ' + cls, type: 'button', onclick }, el('b', { 'aria-hidden': 'true' }, '+'), text);
async function listPage(stale) {
  if (tab === 'propositions') return suggestionsPage(stale);
  const [own, fav] = (await Promise.all([
    every(() => db.from('sounds').select(COLS).eq('user_id', me.id).order('created_at', { ascending: false }).order('id')).then(data => ({ data })),
    every(() => db.from('favorites').select(`created_at,sounds(${COLS})`).order('created_at', { ascending: false }).order('sound_id')).then(data => ({ data })),
  ])).map(check);
  const favSounds = fav.map(f => f.sounds).filter(Boolean);
  const all = [...new Map([...own, ...favSounds].map(s => [s.id, s])).values()];
  await Promise.all([signImages(all), signImages(folders)]);
  if (stale()) return;
  const shown = { tout: all, favoris: favSounds, miens: own }[tab];
  const sounds = shown.map(soundCard);
  main.replaceChildren(listTop(),
    tab === 'miens' && pending ? el('button', { class: 'btn red', style: 'margin-bottom:var(--gap)', type: 'button', onclick: go('propositions') }, pending > 1 ? `Voir les ${pending} propositions reçues` : 'Voir la proposition reçue') : '',
    tab === 'tout' ? el('div', { class: 'grid' }, ...folders.map(f =>
      fillPad(el('button', { class: 'pad folder', type: 'button', onclick: () => { location.hash = '#/dossier/' + f.id; } }), { color: f.color, text: f.name, img: imageOf(f), layout: f.layout })), plusPad('Nouveau dossier', () => openFolder(), 'folder')) : '',
    tab === 'favoris' && !shown.length ? empty('Pas encore de favori', "Mets un son en favori pour le retrouver ici.", 'Voir les sons', () => { location.hash = '#/'; })
      : el('div', { class: 'grid' }, ...sounds, tab === 'favoris' ? '' : plusPad('Ajouter un son', openSound)));
}
async function folderPage(id, stale) {
  const f = folders.find(x => x.id === id);
  await signImages(folders);
  if (!f) { location.hash = '#/liste'; return; }
  const list = check(await db.from('folder_sounds').select(`created_at,sounds(${COLS})`).eq('folder_id', id).order('created_at')).map(x => x.sounds).filter(Boolean);
  await signImages(list);
  if (stale()) return;
  main.replaceChildren(
    el('div', { class: 'top' }, el('button', { class: 'btn ghost-dark', type: 'button', onclick: () => { location.hash = '#/liste'; } }, 'Retour à ma liste'), el('h1', {}, f.name)),
    list.length ? el('div', { class: 'grid' }, ...list.map(soundCard))
      : empty('Ce dossier est vide', "Sous chaque son, clique sur les trois points pour le ranger ici.", 'Voir ma liste', () => { location.hash = '#/liste'; }),
    el('div', { class: 'under' }, el('button', { class: 'link', type: 'button', onclick: () => openFolder(f) }, 'Modifier le dossier'),
      el('button', { class: 'link', type: 'button', onclick: async () => {
        if (!await confirmBox('Supprimer ce dossier ?', `« ${f.name} » sera supprimé, mais pas les sons qu'il contient.`, 'Oui, supprimer')) return;
        try {
          check(await db.from('folders').delete().eq('id', id));
          if (f.image_path) await db.storage.from('images-private').remove([f.image_path]);
          folders = folders.filter(x => x.id !== id); location.hash = '#/liste'; toast('Dossier supprimé.');
        } catch (e) { toast(explain(e)); }
      } }, 'Supprimer le dossier')));
}

/* ---------- Ranger / supprimer ---------- */
function openMore(s, star) {
  $('#more-title').textContent = s.title;
  const body = $('#more-body');
  body.replaceChildren(
    el('button', { class: 'btn yellow wide edit on-tel', type: 'button', onclick: () => { $('#dlg-more').close(); star.click(); } }, favs.has(s.id) ? 'Retirer des favoris' : 'Mettre en favori'),
    el('button', { class: 'btn yellow wide edit', type: 'button', onclick: () => downloadSound(s) }, 'Télécharger le son'),
    me ? el('button', { class: 'btn yellow wide edit', type: 'button', onclick: () => { $('#dlg-more').close(); openKeys(s); } }, 'Raccourci clavier') : '',
    me && s.is_public ? el('button', { class: 'btn yellow wide edit', type: 'button', onclick: () => sendToFriend(s) }, 'Lancer ou envoyer à un ami') : '',
    me?.id !== s.user_id ? el('button', { class: 'btn yellow wide edit on-tel', type: 'button', onclick: () => { $('#dlg-more').close(); askFriend({ id: s.user_id, ...s.author }); } }, friendState(s.user_id)) : '',
    me?.id === s.user_id ? el('button', { class: 'btn yellow wide edit', type: 'button', onclick: () => { $('#dlg-more').close(); editSound(s); } }, 'Modifier ce son') : '',
    ...folders.map(f => {
      const state = el('span'), row = el('button', { class: 'row', type: 'button', onclick: async () => {
        const k = fkey(f.id, s.id), on = !inFolder.has(k);
        row.disabled = true;
        try {
          check(await (on ? db.from('folder_sounds').insert({ folder_id: f.id, sound_id: s.id }) : db.from('folder_sounds').delete().eq('folder_id', f.id).eq('sound_id', s.id)));
          on ? inFolder.add(k) : inFolder.delete(k);
          paint(); if (location.hash === '#/dossier/' + f.id) render();
        } catch (e) { toast(explain(e)); }
        row.disabled = false;
      } }, f.name, state);
      const paint = () => { const on = inFolder.has(fkey(f.id, s.id)); row.setAttribute('aria-pressed', on); state.textContent = on ? 'Rangé' : 'Ranger'; };
      paint(); return row;
    }),
    folders.length || !me ? '' : el('p', {}, "Tu n'as pas encore de dossier."),
    el('button', { class: 'btn red wide', type: 'button', onclick: () => { $('#dlg-more').close(); openFolder(null, s); } }, 'Nouveau dossier'),
    me?.id !== s.user_id && s.is_public ? el('button', { class: 'btn ghost-dark wide', style: 'margin-top:8px', type: 'button', onclick: () => { $('#dlg-more').close(); openSuggest(s).catch(e => toast(explain(e))); } }, 'Proposer un titre ou une image') : '',
    me?.id !== s.user_id && s.is_public ? el('button', { class: 'link', type: 'button', onclick: () => { $('#dlg-more').close(); if (!needAccount()) openReport(s); } }, 'Signaler ce son') : '',
    me?.id !== s.user_id && s.is_public ? el('button', { class: 'link', type: 'button', onclick: () => { $('#dlg-more').close(); openTakedown(s); } }, 'Demander le retrait') : '',
    me?.id === s.user_id || (admin && s.is_public) ? el('button', { class: 'link danger', type: 'button', onclick: async () => {
      if (await removeSound(s)) { $('#dlg-more').close(); render(); }
    } }, 'Supprimer ce son') : '');
  $('#dlg-more').showModal();
}

async function removeSound(s) {
  if (!await confirmBox('Supprimer ce son ?', `« ${s.title} » sera supprimé définitivement.`, 'Oui, supprimer')) return false;
  try {
    const kind = s.is_public ? 'public' : 'private';
    check(await db.storage.from('sounds-' + kind).remove([s.audio_path]));
    if (s.image_path) check(await db.storage.from('images-' + kind).remove([s.image_path]));
    if (me.id === s.user_id) {
      const files = check(await db.from('suggestions').select('image_path').eq('sound_id', s.id).not('image_path', 'is', null)).map(x => x.image_path);
      if (files.length) await db.storage.from('images-private').remove(files);
    }
    check(await db.from('sounds').delete().eq('id', s.id));
    stop(s.id); toast('Son supprimé.'); return true;
  } catch (e) { toast(explain(e)); return false; }
}

/* ---------- Amis ----------
   Seuls deux amis peuvent s'écrire ; la base l'impose et prévient les appareils en direct. */
let friends = [], blocked = [], unread = new Map(), chatWith = null, chatFirst = null, chatLast = 0, chatJob = Promise.resolve();
const realFriends = () => friends.filter(f => f.accepted);
async function loadFriends(news = false) {
  const who = me, turn = choices, known = new Set(friends.map(f => f.id));
  if (!who) { friends = []; blocked = []; unread = new Map(); aims = new Map(); dnd = false; showUnread(); paintAims(); return; }
  const [f, b, u, r, q] = await Promise.all([
    db.from('friendships').select('sender,accepted,mute_sender,mute_receiver,a:profiles!friendships_sender_fkey(id,username,plan,grade),b:profiles!friendships_receiver_fkey(id,username,plan,grade)').then(check),
    db.from('blocks').select('who:profiles!blocks_blocked_fkey(id,username)').then(check),
    every(() => db.from('messages').select('sender').eq('receiver', who.id).is('read_at', null).order('id')),
    db.from('launch_friends').select('friend,active,device').then(check),
    db.from('settings').select('quiet').then(check),
  ]);
  if (who !== me) return;
  friends = f.map(x => ({ ...(x.a.id === who.id ? x.b : x.a), accepted: x.accepted, asked: x.sender === who.id, muted: x.sender === who.id ? x.mute_sender : x.mute_receiver }))
    .sort((x, y) => x.username.localeCompare(y.username, 'fr'));
  blocked = b.map(x => x.who); if (turn === choices) { aims = new Map(r.map(x => [x.friend, x])); dnd = !!q[0]?.quiet; }
  unread = new Map();
  u.forEach(x => unread.set(x.sender, (unread.get(x.sender) || 0) + 1));
  showUnread(); paintFriends(); paintAims(); refreshOutput();
  const asks = news && friends.find(f => !f.accepted && !f.asked && !known.has(f.id));
  if (asks) toast(`${asks.username} te demande en ami.`, el('button', { type: 'button', onclick: () => { $('#toast').classList.remove('on'); askFriend(asks); } }, 'Répondre'));
}
function showUnread() {
  $('[data-nav=amis]').classList.toggle('live', unread.size > 0 || friends.some(f => !f.accepted && !f.asked));
  paintFriendButtons();
}
async function onMessage({ sender, receiver }) {
  if (!me) return;
  const other = sender === me.id ? receiver : sender;
  if (chatWith === other && $('#chat') && !document.hidden) return loadChat();
  await loadFriends();
  if (sender !== me.id && !dnd) toast(`Nouveau message de ${friends.find(f => f.id === sender)?.username || 'un ami'}.`);
}
const act = run => async e => {
  const b = e.currentTarget; b.disabled = true;
  try { await run(); await loadFriends(); } catch (x) { toast(explain(x)); }
  b.disabled = false;
};
const dropFriend = id => db.from('friendships').delete().or(`sender.eq.${id},receiver.eq.${id}`).then(check);

async function friendsPage(id, stale) {
  const isId = /^[0-9a-f-]{36}$/.test(id || '');
  if (!$('#friends')) {
    const form = el('form', { class: 'add-friend' },
      el('label', {}, 'Ajouter un ami', el('input', { name: 'pseudo', placeholder: 'Son pseudo', maxlength: 20, required: '', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' })),
      el('small', {}, "Un ami en Premium ou Extra peut lancer des sons chez toi sans que tu t'y attendes."),
      el('p', { class: 'error', role: 'alert' }), el('button', { class: 'btn red wide' }, 'Envoyer la demande'));
    onSubmit(form, async f => {
      const name = f.pseudo.value.trim(), p = check(await db.from('profiles').select('id,username,plan,grade').ilike('username', name.replace(/[\\%_]/g, '\\$&')).maybeSingle());
      if (!p) throw new Error('ami_inconnu');
      if (p.id === me.id) throw new Error('ami_soi');
      if (await askFriend(p)) f.reset();
    });
    main.replaceChildren(el('div', { class: 'bar' }, el('h1', {}, 'Amis'), el('a', { class: 'btn yellow hz-link', href: '#/hasard' }, 'Mode hasard'), el('span', { id: 'dnd' }, dndButton())),
      el('div', { id: 'friends' }, el('section', { class: 'panel' }, form, el('div', { id: 'friend-list' })), el('section', { id: 'chat-box', class: 'panel' })));
  }
  await loadFriends();
  if (stale()) return;
  const f = isId && realFriends().find(x => x.id === id);
  if (isId && !f) { location.replace('#/amis'); return; }
  openChat(f || null);
}
function paintFriends() {
  const box = $('#friend-list');
  if (!box) return;
  const line = (f, ...more) => el('div', { class: 'friend' }, nick(f), ...more);
  const small = (text, run, red) => el('button', { class: 'btn ' + (red ? 'red' : 'ghost-dark'), type: 'button', onclick: act(run) }, text);
  const group = (title, list, make) => list.length ? [el('h2', {}, title), ...list.map(make)] : [];
  const got = friends.filter(f => !f.accepted && !f.asked), sent = friends.filter(f => !f.accepted && f.asked), ok = realFriends();
  box.replaceChildren(
    ...group('Demandes reçues', got, f => el('div', { class: 'friend ask' }, nick(f), small('Accepter', () => askFriend(f), true), small('Refuser', () => dropFriend(f.id)),
      small('Bloquer', () => block(f)))),
    ...group('Tes amis', ok, f => {
      const n = unread.get(f.id);
      return el('a', { class: 'friend', href: '#/amis/' + f.id, 'aria-current': chatWith === f.id ? 'true' : null }, nick(f), n ? el('b', { class: 'count', 'aria-label': n + ' non lus' }, n > 99 ? '99+' : String(n)) : '');
    }),
    ...group('Demandes envoyées', sent, f => line(f, small('Annuler', () => dropFriend(f.id)))),
    ...group('Bloqués', blocked, f => line(f, small('Débloquer', async () => check(await db.from('blocks').delete().eq('user_id', me.id).eq('blocked', f.id))))),
    ok.length || got.length || sent.length ? '' : el('p', {}, "Tu n'as pas encore d'ami. Entre le pseudo de quelqu'un pour lui envoyer une demande."));
}
async function block(f) {
  if (!await confirmBox(`Bloquer ${f.username} ?`, 'Vos messages seront effacés, et cette personne ne pourra plus te demander en ami.', 'Oui, bloquer')) return;
  check(await db.rpc('block_user', { other: f.id }));
  if (chatWith === f.id) location.hash = '#/amis';
}

function openChat(f) {
  const box = $('#chat-box');
  $('#friends').classList.toggle('open', !!f);
  if (f && chatWith === f.id && $('#chat')) { paintFriends(); return; }
  chatWith = f?.id || null; chatFirst = null; chatLast = 0;
  paintFriends();
  if (!f) { box.replaceChildren(el('p', { class: 'nobody' }, realFriends().length ? 'Choisis un ami pour lui écrire, lui envoyer un son ou en lancer un chez lui.' : 'Tes conversations apparaîtront ici.')); return; }
  const form = el('form', { id: 'chat-form' },
    el('button', { class: 'btn yellow', type: 'button', onclick: () => pickSound(f) }, 'Choisir un son'),
    el('input', { name: 'body', 'aria-label': 'Ton message', placeholder: 'Ton message', maxlength: 500, autocomplete: 'off' }),
    el('button', { class: 'btn red' }, 'Envoyer'));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const input = form.elements.body, body = input.value.trim();
    if (!body || form.busy) return;
    form.busy = true; input.value = '';
    try { await sendMessage(f, { body }); } catch (x) { if (!input.value) input.value = body; toast(explain(x)); }
    form.busy = false;
  });
  box.replaceChildren(
    el('div', { class: 'chat-top' }, el('a', { class: 'btn ghost-dark back', href: '#/amis' }, 'Retour'), playerLink(f), rankTag(f), icon('more', "Plus d'options", () => friendMenu(f))),
    el('div', { id: 'chat', 'data-solo': '', role: 'log', tabindex: 0, 'aria-label': 'Messages avec ' + f.username }), form);
  loadChat().catch(e => toast(explain(e)));
}
// Lance un son sur les appareils d'un ami, sans le prévenir avant. La base vérifie la formule et l'accord.
async function surprise(f, s) {
  if (!limits().chez) {
    if (await confirmBox('Lancer chez un ami', ['Avec ', el('b', {}, 'Premium'), ' ou ', el('b', {}, 'Extra'), `, le son part directement chez ${f.username}, par surprise.`], 'Voir les formules', 'Plus tard')) location.hash = '#/premium';
    return false;
  }
  check(await db.rpc('launch_sound', { other: f.id, sound: s.id, fx: tuned(s).fx || null }));
  return true;
}
const calm = () => store('sb-calme') === '1';
// Le premier du classement joue et le confirme aux autres. S'il vient d'être fermé, le suivant prend le relais.
const taken = new Map();
// Un seul appareil joue : celui que l'ami a choisi s'il est ouvert, sinon le plus utilisé de ceux qui le sont.
function rankFor(device) {
  const all = new Map(Object.entries(line?.presenceState() || {}).map(([id, tabs]) => [id, { id, uses: Math.max(...tabs.map(t => t.uses || 0)), calm: tabs.some(t => t.calm) }]));
  for (const [id, state] of fresh) if (Date.now() - state.at < 15000) all.set(id, state); else fresh.delete(id);
  all.set(DEVICE, { id: DEVICE, ...JSON.parse(shown || '{"uses":0}') });
  const up = [...all.values()].filter(d => !d.calm && !d.gone);
  return up.sort((a, b) => (b.id === device) - (a.id === device) || b.uses - a.uses || (a.id < b.id ? -1 : 1)).findIndex(d => d.id === DEVICE);
}
async function onSurprise({ sender, username, sound, phase = 'play', device, game }) {
  if (!player) return;
  const s = { ...sound, id: 'ami-' + sound.id }, key = sender + sound.id, held = remoteHolds.get(key);
  const end = () => { clearTimeout(remoteHolds.get(key)); remoteHolds.delete(key); finish(s); };
  if (phase === 'up') { if (held) end(); return; }
  if (calm() || (dnd && sender !== me?.id) || (!game && friends.find(f => f.id === sender)?.muted)) return;
  // Mode hasard : le son sort sur les appareils cochés dans l'onglet Sortie, s'il y en a un de connecté.
  const chosen = game ? devices.filter(d => d.plays && (d.id === DEVICE || online.has(d.id))) : [];
  const rank = chosen.length ? (chosen.some(d => d.id === DEVICE) ? 0 : -1) : rankFor(device), since = Date.now();
  if (rank < 0) return;
  if (rank) {
    await new Promise(done => setTimeout(done, rank * 700));
    if ((taken.get(key) || 0) >= since - 300) return;
    phase = 'play'; // le relâchement a pu passer entre-temps
  }
  play(s, phase === 'down');
  // Sans nouvelle du relâchement, la boucle s'arrête seule.
  if (phase === 'down') { clearTimeout(held); remoteHolds.set(key, setTimeout(end, 10000)); }
  if (ctx.state !== 'running') { toast(`${game ? 'Le mode hasard' : username} t'a lancé un son. Clique une fois sur la page pour entendre les prochains.`); return; }
  if (lineUp) line.send({ type: 'broadcast', event: 'pris', payload: { key } });
  toast(game ? `Mode hasard : « ${sound.title} »` : `${username} a lancé « ${sound.title} » chez toi.`, el('button', { type: 'button', onclick: () => { clearTimeout(remoteHolds.get(key)); remoteHolds.delete(key); asked.set(s.id, (asked.get(s.id) || 0) + 1); stop(s.id); $('#toast').classList.remove('on'); } }, 'Couper'));
}
function friendMenu(f) {
  const close = run => async () => { $('#dlg-more').close(); try { await run(); } catch (e) { toast(explain(e)); } };
  $('#more-title').textContent = f.username;
  $('#more-body').replaceChildren(
    el('button', { class: 'btn yellow wide', type: 'button', onclick: close(async () => {
      check(await db.rpc('mute_friend', { other: f.id, quiet: !f.muted })); f.muted = !f.muted;
      toast(f.muted ? `${f.username} ne peut plus lancer de son chez toi.` : `${f.username} peut de nouveau lancer des sons chez toi.`);
    }) }, f.muted ? 'Accepter ses sons surprise' : 'Couper ses sons surprise'),
    limits().chez ? el('button', { class: 'btn ghost-dark wide', type: 'button', onclick: close(async () => { const a = aims.get(f.id); await aim(f, !a?.active, a?.device || null); }) }, aims.get(f.id)?.active ? 'Ne plus jouer mes sons chez cet ami' : 'Jouer aussi mes sons chez cet ami') : '',
    el('button', { class: 'btn red wide', type: 'button', onclick: close(async () => {
      if (!await confirmBox(`Retirer ${f.username} de tes amis ?`, 'Vos messages seront effacés pour vous deux.', 'Oui, retirer')) return;
      await dropFriend(f.id); location.hash = '#/amis';
    }) }, 'Retirer de mes amis'),
    el('button', { class: 'link danger', type: 'button', onclick: close(() => block(f)) }, 'Bloquer cette personne'));
  $('#dlg-more').showModal();
}
async function sendMessage(f, row) {
  check(await db.from('messages').insert({ receiver: f.id, ...row }));
  if (chatWith === f.id && $('#chat')) await loadChat();
}
const STEP = 40;
const chatQuery = id => db.from('messages').select(`id,sender,body,created_at,sound:sounds(${COLS})`)
  .or(`and(sender.eq.${me.id},receiver.eq.${id}),and(sender.eq.${id},receiver.eq.${me.id})`);
// Une demande à la fois, pour ne jamais afficher deux fois le même message.
function loadChat(older = false) {
  const run = async () => {
    const id = chatWith, box = $('#chat');
    if (!id || !box || !me) return;
    const first = !chatLast;
    let q = chatQuery(id);
    if (older) q = q.lt('id', chatFirst); else if (!first) q = q.gt('id', chatLast);
    const list = check(await (first || older ? q.order('id', { ascending: false }).limit(STEP) : q.order('id').limit(200)));
    if (id !== chatWith || box !== $('#chat')) return;
    if (first || older) list.reverse();
    const low = box.scrollHeight - box.scrollTop - box.clientHeight < 80, height = box.scrollHeight, top = box.scrollTop;
    const rows = list.map(bubble);
    if (older) { $('.older', box)?.remove(); box.prepend(...rows); } else { if (list.length) $('.nobody', box)?.remove(); box.append(...rows); }
    if (list.length) { if (older || first) chatFirst = list[0].id; if (!older) chatLast = list.at(-1).id; }
    if ((first || older) && list.length === STEP) box.prepend(el('button', { class: 'btn yellow older', type: 'button', onclick: e => { e.currentTarget.disabled = true; loadChat(true).catch(x => toast(explain(x))); } }, 'Messages plus anciens'));
    if (first && !list.length) box.replaceChildren(el('p', { class: 'nobody' }, 'Aucun message pour le moment. Écris le premier !'));
    if (older) box.scrollTop = top + box.scrollHeight - height;
    else if (first || low || list.at(-1)?.sender === me.id) box.scrollTop = box.scrollHeight;
    if (!older && !document.hidden && (unread.has(id) || list.some(m => m.sender === id))) {
      check(await db.rpc('read_messages', { other: id }));
      unread.delete(id); showUnread(); paintFriends();
    }
  };
  return chatJob = chatJob.catch(() => {}).then(run);
}
function bubble(m) {
  const d = new Date(m.created_at), today = d.toDateString() === new Date().toDateString();
  return el('div', { class: 'msg' + (m.sender === me.id ? ' mine' : '') },
    m.body ? el('p', {}, m.body) : m.sound ? el('div', { class: 'sent' }, soundPad(m.sound), timeOf(m.sound)) : el('p', {}, "Ce son n'est plus disponible."),
    el('time', { datetime: m.created_at }, d.toLocaleString('fr-FR', today ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })));
}

/* Choisir un son à envoyer : seulement des sons publics, que l'autre peut entendre. */
// Liste de sons avec recherche et onglets. buttons(s) donne les boutons sous chaque son ; all ajoute ses sons privés.
function browse(buttons, all = false) {
  let from = favs.size ? 'favoris' : 'tous', text = '', turn = 0, timer;
  const grid = el('div', { class: 'grid' }), bar = el('div');
  async function show() {
    const mine = ++turn;
    bar.replaceChildren(tabs([['favoris', 'Favoris'], ['miens', 'Mes créations'], ['tous', 'Tous']], from, k => { from = k; show(); }));
    try {
      const like = '%' + text.replace(/[\\%_]/g, '\\$&') + '%';
      let q = from === 'favoris' ? db.from('favorites').select(`created_at,sounds!inner(${COLS})`) : db.from('sounds').select(COLS);
      if (!all || from === 'tous') q = q.eq(from === 'favoris' ? 'sounds.is_public' : 'is_public', true);
      if (from === 'miens') q = q.eq('user_id', me.id);
      if (text) q = q.ilike(from === 'favoris' ? 'sounds.title' : 'title', like);
      if (from === 'tous') q = q.order('score', { ascending: false });
      const list = check(await q.order('created_at', { ascending: false }).limit(PAGE)).map(x => x.sounds || x);
      if (mine !== turn) return;
      grid.replaceChildren(...list.map(s => el('div', { class: 'card' }, soundPad(s), timeOf(s), ...buttons(s))));
      if (!list.length) grid.replaceChildren(el('p', {}, text ? 'Aucun son trouvé.' : from === 'favoris' ? "Tu n'as pas encore de favori." : 'Aucun son ici.'));
    } catch (e) { if (mine === turn) grid.replaceChildren(el('p', {}, explain(e))); }
  }
  show();
  return [el('input', { class: 'search', type: 'search', placeholder: 'Chercher un son', 'aria-label': 'Chercher un son', oninput: e => { text = e.target.value.trim(); clearTimeout(timer); timer = setTimeout(show, 250); } }), bar, grid];
}
function pickSound(f) {
  const dlg = $('#dlg-pick');
  $('#pick-title').textContent = 'Choisir un son';
  $('#pick-body').replaceChildren(...browse(s => [el('button', { class: 'btn red wide', type: 'button', onclick: async e => {
    const b = e.currentTarget; b.disabled = true;
    try { if (await surprise(f, s)) toast(`Son lancé chez ${f.username}.`); } catch (x) { toast(explain(x)); }
    setTimeout(() => { b.disabled = false; }, 2000);
  } }, 'Lancer'), el('button', { class: 'btn ghost-dark wide', type: 'button', onclick: async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await sendMessage(f, { sound_id: s.id }); dlg.close(); toast('Son envoyé.'); } catch (x) { b.disabled = false; toast(explain(x)); }
  } }, 'Envoyer')]));
  dlg.showModal();
}
async function sendToFriend(s) {
  $('#more-title').textContent = 'Chez un ami';
  $('#more-body').replaceChildren();
  try { await loadFriends(); } catch (e) { $('#dlg-more').close(); toast(explain(e)); return; }
  $('#more-body').replaceChildren(realFriends().length ? el('p', {}, '« Lancer » joue le son tout de suite sur ses appareils connectés. « Envoyer » le met dans votre conversation.') : '', ...(realFriends().length ? realFriends().map(f => {
    const state = el('span', {}, 'Envoyer');
    const row = el('button', { class: 'btn ghost-dark', type: 'button', onclick: async () => {
      row.disabled = true;
      try { await sendMessage(f, { sound_id: s.id }); row.setAttribute('aria-pressed', 'true'); state.textContent = 'Envoyé'; } catch (e) { row.disabled = false; toast(explain(e)); }
    } }, state);
    const now = el('button', { class: 'btn red', type: 'button', onclick: async () => {
      now.disabled = true;
      try { if (await surprise(f, s)) toast(`Son lancé chez ${f.username}.`); } catch (e) { toast(explain(e)); }
      setTimeout(() => { now.disabled = false; }, 2000);
    } }, 'Lancer');
    return el('div', { class: 'friend' }, nick(f), now, row);
  }) : [el('p', {}, "Tu n'as pas encore d'ami."), el('button', { class: 'btn red wide', type: 'button', onclick: () => { $('#dlg-more').close(); location.hash = '#/amis'; } }, 'Ajouter un ami')]));
}

/* ---------- Podium et joueurs ---------- */
const playerLink = a => a?.username ? el('a', { class: 'player', href: '#/joueur/' + encodeURIComponent(a.username), title: `Voir les sons de ${a.username}` }, nick(a)) : nick(a);
const BOARDS = {
  votes: { nom: 'Total des votes', unit: n => plural(n, 'vote') },
  best: { nom: 'Meilleur son', unit: n => plural(n, 'vote') },
  sons: { nom: 'Sons publiés', unit: n => plural(n, 'son') },
};
const plural = (n, word) => n.toLocaleString('fr-FR') + ' ' + word + (Math.abs(n) > 1 ? 's' : '');
let board = 'votes', upside = false;
// Joue le son le mieux voté sans dire lequel.
function secretPlay(p) {
  const b = pressable(el('button', { class: 'pad disc', type: 'button', 'data-id': p.sound.id, 'aria-label': `Écouter le meilleur son de ${p.username}`, title: 'Surprise !' }), p.sound);
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg>';
  if (playing.has(p.sound.id)) b.classList.add('playing');
  return b;
}
async function podiumPage(stale) {
  let box = $('#podium');
  if (!box) {
    box = el('div', { id: 'podium' });
    main.replaceChildren(el('h1', { class: 'page-title' }, 'Podium'), el('div', { class: 'board-bar' }, el('span', { id: 'boards' }), el('button', { class: 'btn ghost-dark', id: 'flip', type: 'button', onclick: () => { upside = !upside; render(); } })), el('p', { id: 'board-note' }), box);
  }
  $('#boards').replaceChildren(tabs(Object.entries(BOARDS).map(([k, v]) => [k, v.nom]), board, k => { board = k; render(); }));
  $('#flip').textContent = upside ? 'Remettre à l\'endroit' : 'Inverser le podium';
  $('#flip').setAttribute('aria-pressed', upside);
  $('#board-note').textContent = !upside ? 'Écoute leur meilleur son et vote pour lui. Clique sur un pseudo pour voir tous ses sons.'
    : board === 'sons' ? 'Ils débutent : écoute leur son et encourage-les avec un vote !' : 'Ils ont besoin de force : écoute leur son et vote pour eux !';
  const list = check(await db.rpc('podium', { kind: board, reverse: upside }));
  if (stale()) return;
  const { unit } = BOARDS[board];
  // Le score du son est celui de son meilleur son : c'est lui que le bouton joue et pour lui qu'on vote.
  const row = (p, i) => {
    const total = el('b', { class: 'score' }, unit(p[board]));
    const arrows = voteButtons({ id: p.sound.id, score: p.best }, d => { p.votes += d; p.best += d; total.textContent = unit(p[board]); });
    return el('li', { class: 'rank' + (i < 3 ? ' top' + (i + 1) : '') + (p.id === me?.id ? ' me' : ''), value: i + 1 },
      el('span', { class: 'place', 'aria-hidden': 'true' }, String(i + 1)), el('div', { class: 'name-score' }, playerLink(p), el('span', { class: 'tags' }, rankTag(p), total)),
      secretPlay(p), el('div', { class: 'votes', role: 'group', 'aria-label': 'Voter pour ce son' }, ...arrows));
  };
  box.replaceChildren(list.length ? el('ol', {}, ...list.map(row)) : empty('Le podium est vide', 'Publie le premier son pour monter dessus.'));
}
// Tous les comptes, par ordre alphabétique, même ceux qui n'ont rien publié.
async function accountsPage(stale) {
  let box = $('#accounts');
  if (!box) {
    box = el('div', { id: 'accounts' });
    main.replaceChildren(el('div', { class: 'bar' }, el('h1', {}, 'Comptes')), el('div', { class: 'under' }, el('p', { class: 'hint', id: 'how-many' }),
      el('input', { class: 'search', type: 'search', placeholder: 'Chercher un pseudo', 'aria-label': 'Chercher un pseudo', value: wanted, maxlength: 20,
        oninput: e => { wanted = e.target.value.trim(); clearTimeout(searchTimer); searchTimer = setTimeout(render, 250); } })), box);
  }
  const fetchPage = async from => {
    let q = db.from('profiles').select('id,username,plan,grade,created_at,sounds!sounds_user_id_fkey(count)', { count: 'exact' }).eq('sounds.is_public', true);
    if (wanted) q = q.ilike('username', '%' + wanted.replace(/[\\%_]/g, '\\$&') + '%');
    const r = await q.order('username').order('id').range(from, from + PAGE - 1);
    return { list: check(r), total: r.count };
  };
  const row = p => el('li', {}, el('a', { class: 'account-row' + (p.id === me?.id ? ' me' : ''), href: '#/joueur/' + encodeURIComponent(p.username) },
    el('span', { class: 'tags' }, nick(p), rankTag(p)),
    el('span', {}, plural(p.sounds[0]?.count || 0, 'son') + ' · depuis ' + new Date(p.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }))));
  const { list, total } = await fetchPage(0);
  if (stale()) return;
  $('#how-many').textContent = plural(total, 'compte');
  if (!list.length) { box.replaceChildren(empty('Aucun compte trouvé', 'Essaie un autre pseudo.')); return; }
  const ul = el('ul', { class: 'accounts' }, ...list.map(row));
  let from = PAGE;
  const more = total > PAGE ? el('button', { class: 'btn red more', type: 'button', onclick: async () => {
    more.disabled = true;
    try { const next = await fetchPage(from); if (stale()) return; from += PAGE; ul.append(...next.list.map(row)); if (from >= next.total) more.remove(); } catch (e) { toast(explain(e)); }
    more.disabled = false;
  } }, 'Voir plus de comptes') : '';
  box.replaceChildren(ul, more);
}
async function playerPage(name, stale) {
  let who; try { who = decodeURIComponent(name || ''); } catch { who = ''; }
  const p = /^[\w-]{3,20}$/.test(who) && check(await db.from('profiles').select('id,username,plan,grade').ilike('username', who.replace(/_/g, '\\_')).maybeSingle());
  if (stale()) return;
  if (!p) { main.replaceChildren(empty('Joueur introuvable', 'Ce compte n\'existe pas ou a été supprimé.', 'Voir le podium', () => { location.hash = '#/podium'; })); return; }
  const list = await every(() => db.from('sounds').select(COLS).eq('user_id', p.id).eq('is_public', true).order('score', { ascending: false }).order('created_at', { ascending: false }).order('id'));
  if (stale()) return;
  const add = me?.id === p.id ? '' : el('button', { class: 'btn red', type: 'button', 'data-friend': p.id, onclick: () => askFriend(p) }, el('span', {}, 'Ajouter en ami'));
  main.replaceChildren(el('div', { class: 'player-top' }, el('h1', {}, nick(p)), rankTag(p), el('p', {}, plural(list.length, 'son') + ' · ' + plural(list.reduce((n, s) => n + s.score, 0), 'vote')), add),
    list.length ? el('div', { class: 'grid' }, ...list.map(soundCard)) : empty('Aucun son public', `${p.username} n'a encore rien publié.`));
  paintFriendButtons();
}

/* Bouton « ajouter en ami », sous chaque son et sur la page d'un joueur */
const friendState = id => { const f = friends.find(x => x.id === id); return !f ? 'Ajouter en ami' : f.accepted ? 'Lui écrire' : f.asked ? 'Demande envoyée' : 'Répondre à sa demande'; };
function paintFriendButtons() {
  $$('[data-friend]').forEach(b => {
    const text = friendState(b.dataset.friend), known = text === 'Lui écrire' || text === 'Demande envoyée';
    if (b.classList.contains('ico')) { b.setAttribute('aria-pressed', known); b.setAttribute('aria-label', text); b.title = text; }
    else b.firstChild.textContent = text;
  });
}
function friendIcon(s) {
  const b = icon('friend', friendState(s.user_id), () => askFriend({ id: s.user_id, ...s.author }), ['Lui écrire', 'Demande envoyée'].includes(friendState(s.user_id)));
  b.dataset.friend = s.user_id; b.title = friendState(s.user_id);
  return b;
}
// Ce que l'autre pourra faire chez toi, selon sa formule.
function powers(p) {
  const text = { extra: ["Des sons surprise, n'importe quand", `${p.username} a la formule Extra : ce compte peut lancer des sons chez toi sans prévenir, jusqu'à 3 fois plus fort, voir le nom de tes appareils et choisir lequel joue.`],
    premium: ["Des sons surprise, n'importe quand", `${p.username} a la formule Premium : ce compte peut lancer des sons chez toi sans prévenir, sur l'appareil que tu utilises le plus.`] }[p.plan]
    || ['Pas de sons surprise pour le moment', `${p.username} a la formule Gratuite. Avec Premium ou Extra, ce compte pourrait lancer des sons chez toi sans prévenir.`];
  return el('span', { class: 'powers' }, el('b', {}, text[0]), text[1], el('small', {}, 'Tu peux tout couper avec « Ne pas déranger », ou seulement ses sons.'));
}
async function askFriend(p) {
  if (needAccount()) return;
  const f = friends.find(x => x.id === p.id);
  if (f?.accepted) { location.hash = '#/amis/' + p.id; return; }
  if (f?.asked) { toast(`Ta demande attend la réponse de ${p.username}.`); return; }
  const first = f ? [nick(p), ' veut devenir ton ami. Vous pourrez vous écrire et vous envoyer des sons.'] : ['Si ', nick(p), ' accepte, vous pourrez vous écrire et vous envoyer des sons.'];
  if (!await confirmBox(f ? 'Accepter sa demande ?' : "Envoyer une demande d'ami ?", [...first, powers(p)], f ? 'Oui, accepter' : 'Oui, envoyer')) return;
  try {
    const r = check(await db.rpc('ask_friend', { name: p.username }));
    await loadFriends();
    toast(r === 'ami' ? `${p.username} et toi êtes maintenant amis.` : `Demande envoyée à ${p.username}.`);
    return true;
  } catch (e) { toast(explain(e)); }
}
function confirmBox(title, text, yes, no = 'Non') {
  const d = $('#dlg-ask');
  $('#ask-title').textContent = title;
  $('#ask-text').replaceChildren(...[].concat(text));
  $('#ask-yes').textContent = yes; $('#ask-no').textContent = no;
  return new Promise(done => {
    d.returnValue = ''; d.addEventListener('close', () => done(d.returnValue === 'oui'), { once: true });
    d.showModal(); $('#ask-no').focus();
  });
}

/* ---------- Propositions ----------
   N'importe qui peut proposer un titre, une image ou une couleur ; l'auteur du son décide. */
let suggestFor = null, suggestOld = null;
const dropSuggestion = async g => {
  if (g.image_path) await db.storage.from('images-private').remove([g.image_path]);
  check(await db.from('suggestions').delete().eq('id', g.id));
};
async function openSuggest(s) {
  if (needAccount()) return;
  suggestFor = s; suggestOld = check(await db.from('suggestions').select('id,image_path').eq('sound_id', s.id).eq('user_id', me.id).maybeSingle());
  suggestEd.reset(s, s.author?.plan);
  $('#suggest-old').hidden = !suggestOld;
  $('#dlg-suggest').showModal(); suggestEd.frame();
}
$('#suggest-drop').addEventListener('click', async () => {
  try { await dropSuggestion(suggestOld); $('#dlg-suggest').close(); toast('Proposition retirée.'); } catch (e) { toast(explain(e)); }
});
onSubmit($('#suggest-form'), async f => {
  const s = suggestFor, title = f.title.value.trim(), file = suggestEd.image();
  if (!title) throw oops('Donne un nom au son.');
  const image_mode = file ? 'nouvelle' : suggestEd.changed() && s.image_path ? 'aucune' : 'garder';
  const row = { sound_id: s.id, title, color: f.color.value, layout: suggestEd.layout(), image_mode };
  if (image_mode === 'garder' && title === s.title && row.color === s.color && !suggestEd.touched()) throw oops("Change le texte, l'image ou la couleur avant d'envoyer.");
  if (file) row.image_path = await upload('images-private', extOf(file), file);
  try {
    if (suggestOld) { await dropSuggestion(suggestOld); suggestOld = null; $('#suggest-old').hidden = true; }
    const { error } = await db.from('suggestions').insert(row);
    if (error?.code === '42501') throw oops("Ce son n'est plus disponible.");
    if (error) throw error;
  } catch (e) { if (row.image_path) await removeFiles('images-private', [row.image_path]); throw e; }
  $('#dlg-suggest').close(); toast('Proposition envoyée. ' + (s.author?.username || "L'auteur") + ' choisira de la garder ou non.');
});
async function acceptSuggestion(g) {
  const s = g.sounds, kind = s.is_public ? 'public' : 'private', row = { title: g.title, color: g.color, layout: g.layout };
  if (g.image_mode === 'nouvelle') row.image_path = await copyFile('images-private', 'images-' + kind, g.image_path);
  if (g.image_mode === 'aucune') row.image_path = null;
  try { check(await db.from('sounds').update(row).eq('id', s.id).select('id').single()); }
  catch (e) { if (row.image_path) await removeFiles('images-' + kind, [row.image_path]); throw e; }
  if ('image_path' in row && s.image_path) await removeFiles('images-' + kind, [s.image_path]);
  await dropSuggestion(g);
}
async function suggestionsPage(stale) {
  const list = check(await db.from('suggestions').select(`id,title,color,layout,image_mode,image_path,author:profiles!suggestions_user_id_fkey(username,plan,grade),sounds!inner(${COLS})`).eq('sounds.user_id', me.id).order('created_at', { ascending: false }));
  await signImages([...list.map(g => g.sounds), ...list.filter(g => g.image_path).map(g => ({ image_path: g.image_path, is_public: false }))]);
  if (stale()) return;
  pending = list.length; showPending();
  const face = (label, o) => el('div', {}, fillPad(el('div', { class: 'pad' }), o), el('p', { class: 'who' }, label));
  main.replaceChildren(listTop(), el('h1', { class: 'sub' }, 'Propositions reçues'),
    list.length ? el('div', { class: 'props' }, ...list.map(g => {
      const s = g.sounds, now = imageOf(s), img = g.image_mode === 'nouvelle' ? signed.get(g.image_path) : g.image_mode === 'garder' ? now : null;
      let busy = false;
      const act = (run, msg) => async () => {
        if (busy) return;
        busy = true;
        try { await run(g); toast(msg); render(); } catch (e) { toast(explain(e)); }
        busy = false;
      };
      return el('article', { class: 'panel' }, el('p', {}, el('b', {}, playerLink(g.author)), ' propose :'),
        el('div', { class: 'duo' }, face('Maintenant', { color: s.color, text: s.title, img: now, layout: s.layout }), face('Proposition', { color: g.color, text: g.title, img, layout: g.layout })),
        el('div', { class: 'mod' }, el('button', { class: 'btn red', type: 'button', onclick: act(acceptSuggestion, 'Ton son est mis à jour.') }, 'Accepter'),
          el('button', { class: 'btn ghost-dark', type: 'button', onclick: act(dropSuggestion, 'Proposition refusée.') }, 'Refuser')));
    })) : empty('Aucune proposition', "Quand quelqu'un propose un titre ou une image pour un de tes sons, tu le vois ici et tu décides."));
}

/* ---------- Signalements ---------- */
const REASONS = { haine: 'Insultes, haine ou harcèlement', choquant: 'Sexuel, violent ou choquant', droits: 'Musique ou image protégée', vie_privee: 'Vie privée de quelqu\'un', autre: 'Autre problème' };
$('.reasons').append(...Object.entries(REASONS).map(([k, t]) => el('label', {}, el('input', { type: 'radio', name: 'reason', value: k, required: '' }), ' ' + t)));
let reported = null;
function openReport(s) { reported = s; $('#report-form').reset(); $('#report-form .error').textContent = ''; $('#dlg-report').showModal(); }
onSubmit($('#report-form'), async f => {
  const { error } = await db.from('reports').insert({ sound_id: reported.id, reason: f.elements.reason.value });
  if (error?.code === '23505') throw oops('Tu as déjà signalé ce son.');
  if (error) throw error;
  $('#dlg-report').close(); toast('Merci, ton signalement est envoyé.');
});
/* Demandes de retrait : ouvertes à tous, même sans compte. */
const ROLES = { auteur: 'A créé le contenu ou en a les droits', represente: 'Représente la personne ou la société qui a les droits', personne: 'Sa voix, sa photo ou sa vie privée' };
let claimed = null;
function openTakedown(s) { claimed = s; $('#takedown-form').reset(); $('#takedown-form .error').textContent = ''; $('#takedown-sound').textContent = `« ${s.title} »`; $('#dlg-takedown').showModal(); }
onSubmit($('#takedown-form'), async f => {
  const v = k => f.elements[k].value.trim();
  if (v('name').length < 2 || v('details').length < 10) throw oops('Écris ton nom et une explication un peu plus longue.');
  const { error } = await db.from('takedowns').insert({ sound_id: claimed.id, role: v('role'), name: v('name'), email: v('email'), details: v('details') });
  if (error?.code === '23505') throw oops('Tu as déjà envoyé une demande pour ce son.');
  if (error?.code === '23514') throw oops('Vérifie ton adresse e-mail.');
  if (error?.code === '42501') throw oops("Ce son n'est plus public.");
  if (error) throw error;
  $('#dlg-takedown').close(); toast('Ta demande est envoyée.');
});
// Pastille jaune sur l'onglet quand il reste quelque chose à traiter.
async function showReports() {
  const n = await Promise.all(['reports', 'takedowns'].map(t => db.from(t).select('created_at', { count: 'exact', head: true })));
  n.forEach(check);
  $('[data-nav=signalements]').classList.toggle('live', admin && n.some(r => r.count > 0));
}
function takedownCard(t) {
  const s = t.sounds, subject = `Ta demande de retrait : « ${t.sound_title} »`;
  return el('article', { class: 'panel claim' },
    s ? soundCard(s) : el('p', {}, el('b', {}, `« ${t.sound_title} »`), " : ce son n'est plus en ligne."),
    el('div', {},
      el('p', { class: 'why' }, new Date(t.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), ' · ', ROLES[t.role]),
      el('p', {}, el('b', {}, t.name), el('br'), el('a', { href: `mailto:${encodeURIComponent(t.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}` }, t.email)),
      el('p', { class: 'said' }, t.details),
      el('div', { class: 'mod' },
        s ? el('button', { class: 'btn red', type: 'button', onclick: async () => { if (await removeSound(s)) render(); } }, 'Supprimer le son') : '',
        el('button', { class: 'btn ghost-dark', type: 'button', onclick: async () => {
          if (!await confirmBox('Classer cette demande ?', "Le nom, l'e-mail et l'explication seront effacés. Réponds d'abord à la personne si ce n'est pas fait.", 'Oui, classer')) return;
          try { check(await db.from('takedowns').delete().eq('id', t.id)); toast('Demande classée.'); render(); } catch (e) { toast(explain(e)); }
        } }, 'Classer la demande'))));
}
async function reportsPage(stale) {
  const [rows, claims] = (await Promise.all([
    db.from('reports').select(`reason,sounds(${COLS})`).order('created_at', { ascending: false }),
    db.from('takedowns').select(`id,sound_title,name,email,role,details,created_at,sounds(${COLS})`).order('created_at'),
  ])).map(check);
  if (stale()) return;
  const groups = new Map();
  for (const r of rows) if (r.sounds) {
    const g = groups.get(r.sounds.id) || groups.set(r.sounds.id, { s: r.sounds, n: 0, why: new Map() }).get(r.sounds.id);
    g.n++; g.why.set(r.reason, (g.why.get(r.reason) || 0) + 1);
  }
  const list = [...groups.values()].sort((x, y) => y.n - x.n);
  $('[data-nav=signalements]').classList.toggle('live', list.length + claims.length > 0);
  main.replaceChildren(...(claims.length ? [el('div', { class: 'bar' }, el('h1', {}, 'Demandes de retrait')), el('div', { class: 'claims' }, ...claims.map(takedownCard))] : []),
    el('div', { class: 'bar' }, el('h1', {}, 'Signalements')),
    list.length ? el('div', { class: 'grid large' }, ...list.map(({ s, why }) => {
      const card = soundCard(s);
      $('.acts', card).replaceWith(
        el('p', { class: 'why' }, [...why].map(([k, n]) => `${REASONS[k]} (${n})`).join(', ')),
        el('div', { class: 'mod' },
          el('button', { class: 'btn red', type: 'button', onclick: async () => { if (await removeSound(s)) render(); } }, 'Supprimer le son'),
          el('button', { class: 'btn ghost-dark', type: 'button', onclick: async () => {
            try { check(await db.from('reports').delete().eq('sound_id', s.id)); toast('Signalement classé.'); render(); } catch (e) { toast(explain(e)); }
          } }, 'Garder le son')));
      return card;
    })) : empty('Aucun signalement', 'Les sons signalés par les utilisateurs apparaîtront ici.'));
}

/* ---------- Suppression du compte ---------- */
onSubmit($('#delete-form'), async f => {
  if (f.elements.confirm.value.trim().toLowerCase() !== me.username.toLowerCase()) throw oops('Ce n\'est pas ton pseudo.');
  if (pay.mode !== 'off') await billing('arreter'); // plus aucun prélèvement
  for (const name of ['sounds-public', 'sounds-private', 'images-public', 'images-private']) {
    const bucket = db.storage.from(name);
    for (let files; (files = check(await bucket.list(me.id, { limit: 100 }))).length;) {
      if (!check(await bucket.remove(files.map(x => me.id + '/' + x.name))).length) throw new Error('remove');
    }
  }
  check(await db.rpc('delete_my_account'));
  [...playing.keys()].forEach(stop);
  await db.auth.signOut({ scope: 'local' });
  $('#dlg-delete').close(); location.hash = '#/'; toast('Ton compte est supprimé.');
});

/* ---------- Création ---------- */
// Garde les proportions et la transparence ; l'image pèse 300 Ko au plus.
async function isAnimated(file) {
  if (file.type === 'image/gif') return true;
  if (file.type !== 'image/webp') return false;
  const b = new Uint8Array(await file.slice(0, 21).arrayBuffer());
  return String.fromCharCode(...b.slice(12, 16)) === 'VP8X' && !!(b[20] & 2);
}
async function prepareImage(file, plan) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw oops("Cette image n'est pas lisible. Essaie en JPG ou PNG."); }
  if (await isAnimated(file)) {
    if (plan === 'extra') {
      if (file.size > 2e6) throw oops('Cette image animée est trop lourde (2 Mo maximum).');
      return { blob: file, ratio: bmp.width / bmp.height };
    }
    toast("L'image ne bougera pas : les images animées sont réservées à la formule Extra.");
  }
  const draw = (max, bg) => {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = el('canvas', { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) }), g = c.getContext('2d');
    if (bg) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(bmp, 0, 0, c.width, c.height); return c;
  };
  const blobOf = (c, type, q) => new Promise(ok => c.toBlob(ok, type, q));
  const tries = file.type === 'image/jpeg' ? [] : [[640, 'image/webp', .85], [400, 'image/webp', .8]];
  let blob;
  for (const [max, type, q] of [...tries, [640, 'image/jpeg', .82], [480, 'image/jpeg', .7]]) {
    blob = await blobOf(draw(max, type === 'image/jpeg'), type, q);
    if (blob && blob.size <= 290000) return { blob, ratio: bmp.width / bmp.height };
  }
  throw oops("Cette image est trop lourde. Essaie avec une autre.");
}
const extOf = blob => ({ 'image/webp': 'webp', 'image/png': 'png', 'image/gif': 'gif' }[blob.type] || 'jpg');
const LONG_RATE = 32000; // au-delà de 10 s, pour garder des fichiers légers
async function cutWav(buf, start, end, rate = RATE) {
  const frames = Math.max(1, Math.floor(Math.min(MAX, end - start) * rate + 1e-6));
  const off = new OfflineAudioContext(1, frames, rate), src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start(0, start);
  const pcm = Int16Array.from((await off.startRendering()).getChannelData(0), x => Math.max(-1, Math.min(1, x)) * 32767);
  return { blob: wavOf(pcm, rate), ms: Math.max(1, Math.round(frames / rate * 1000)) };
}
function wavOf(pcm, rate) {
  const size = pcm.length * 2, v = new DataView(new ArrayBuffer(44 + size));
  const str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + size, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, size, true);
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, x, true));
  return new Blob([v.buffer], { type: 'audio/wav' });
}
function setupEditor(form, cls, fallback) {
  const swatch = (c, i) => el('label', { title: c }, el('input', { type: 'radio', name: 'color', value: c, checked: c === COLORS[0] ? '' : null, 'aria-label': c }), el('span', { class: 'c-' + c }));
  const premium = el('div', { class: 'more-colors' }, ...MORE.map(swatch)), lockNote = el('small', {}, 'Ces couleurs sont réservées aux formules Premium et Extra.');
  $('.colors', form).append(el('div', {}, ...COLORS.map(swatch)), premium, lockNote);
  premium.addEventListener('click', e => { if ($('input', e.target.closest('label') || premium)?.disabled) toast('Cette couleur est réservée aux formules Premium et Extra.'); });
  let plan = 'gratuit';
  const pad = el('div', { class: 'pad ' + cls }), sel = el('div', { class: 'sel' });
  const hd = Object.fromEntries(['se', 'e', 's', 'r'].map(k => [k, el('div', { class: 'hd ' + k, 'data-h': k })]));
  const stage = el('div', { class: 'stage' }, pad, el('div', { class: 'clip' }, sel), ...Object.values(hd));
  const range = (label, min, max, set) => {
    const input = el('input', { type: 'range', min, max, step: 1, oninput: () => set(+input.value) });
    return { input, row: el('label', {}, label, input) };
  };
  const size = range('Taille', 10, 300, v => { const b = box(), f = v / Math.max(b.w, b.h); touch({ w: b.w * f, h: b.h * f }); });
  const width = range('Largeur', 10, 300, w => touch({ w })), height = range('Hauteur', 10, 300, h => touch({ h })), turnR = range('Rotation', -180, 180, r => touch({ r }));
  const seg = el('div'), band = el('input', { type: 'checkbox', onchange: () => touch({ b: band.checked }) });
  const inks = el('div', { class: 'inks', role: 'group', 'aria-label': 'Couleur du texte' }, ...Object.keys(INKS).map(k =>
    el('button', { type: 'button', 'data-ink': k, 'aria-label': 'Texte ' + k, title: k, style: INKS[k] ? `background:${INKS[k]}` : '', onclick: () => touch({ c: k }) }, k === 'auto' ? 'A' : '')));
  const onlyText = el('div', {}, inks, el('label', { class: 'chk' }, band, ' Fond derrière le texte'));
  // Le texte choisi. Tant qu'on n'y touche pas, le premier suit le nom.
  const words = el('input', { type: 'text', maxlength: 40, oninput: () => { texts[cur].s = words.value; moved = true; paint(); } });
  const wordsRow = el('label', { class: 'words' }, 'Écrit', words);
  const add = el('button', { type: 'button', class: 'btn ghost-dark', onclick: () => {
    const s = 'Texte', y = [50, 22, 78, 36, 64].find(y => !texts.some(t => Math.abs(textBox(t.p, t.s ?? text(), !!img).y - y) < 8)) ?? 50;
    texts.push({ s, p: { ...textBox(null, s, !!img), x: 50, y } }); cur = texts.length - 1; moved = true; paint(); words.focus(); words.select();
  } }, 'Ajouter un texte');
  const cutText = el('button', { type: 'button', class: 'btn ghost-dark', onclick: () => { texts.splice(cur, 1); cur = texts.length ? Math.max(0, cur - 1) : 'i'; moved = true; paint(); } }, 'Supprimer ce texte');
  const reset1 = el('button', { type: 'button', class: 'link', onclick: () => { if (cur === 'i') image = cover(); else texts[cur].p = null; moved = true; paint(); } }, 'Remettre par défaut');
  const note = el('small', { class: 'bare-note' }, "L'image couvre tout : la couleur ne se voit pas sur le bouton.");
  $('.preview', form).append(stage, el('div', { class: 'tools' }, seg, el('div', { class: 'text-acts' }, add, cutText), wordsRow, size.row, width.row, height.row, turnR.row, onlyText, reset1, note));
  const drop = $('.drop-img', form);
  let img = null, blob = null, turn = 0, changed = false, moved = false, texts = [{ s: null, p: null }], image = null, cur = 0, ratio = 1; // cur : numéro du texte choisi, ou 'i' pour l'image
  const text = () => form.title.value.trim() || fallback;
  const some = () => cur === 'i' ? !!img : !!texts[cur];
  const box = () => cur === 'i' ? imageBox(image) : textBox(texts[cur].p, texts[cur].s ?? text(), !!img);
  const now = () => ({ i: image, x: texts.map(t => ({ ...textBox(t.p, t.s ?? text(), !!img), ...(t.s === null ? {} : { s: t.s }) })) });
  const cover = () => ({ x: 50, y: 50, w: 100 * Math.max(ratio, 1), h: 100 * Math.max(1 / ratio, 1), r: 0 });
  function touch(part) {
    if (!some()) return;
    const n = { ...box(), ...part };
    for (const k of ['x', 'y', 'w', 'h', 'r']) n[k] = Math.round(n[k] * 10) / 10;
    Object.assign(n, cleanBox(n, n));
    if (cur === 'i') image = n; else texts[cur].p = n;
    moved = true; paint();
  }
  function paint() {
    if (!some()) cur = texts.length ? 0 : 'i';
    drop.hidden = !img;
    fillPad(pad, { color: form.color.value, text: text(), img, layout: now() });
    const names = [...texts.map((t, n) => [n, texts.length > 1 ? 'Texte ' + (n + 1) : 'Texte']), ...(img ? [['i', 'Image']] : [])];
    seg.hidden = !names.length;
    seg.replaceChildren(names.length ? tabs(names, cur, k => { cur = k; paint(); }) : '');
    const on = some(), isText = on && cur !== 'i';
    add.hidden = texts.length >= MAX_TEXTS; cutText.hidden = onlyText.hidden = wordsRow.hidden = !isText;
    note.hidden = !pad.classList.contains('bare');
    for (const x of [size.row, width.row, height.row, turnR.row, reset1, sel, ...Object.values(hd)]) x.hidden = !on;
    if (!on) return;
    const b = box();
    size.input.value = Math.max(b.w, b.h); width.input.value = b.w; height.input.value = b.h; turnR.input.value = b.r;
    if (isText) {
      const s = texts[cur].s ?? form.title.value;
      if (words.value !== s) words.value = s;
      words.placeholder = texts[cur].s === null ? fallback : 'Vide';
    }
    band.checked = !!b.b;
    $$('button', inks).forEach(x => x.setAttribute('aria-pressed', x.dataset.ink === b.c));
    frameSel();
  }
  const pxSize = () => { const b = box(), W = stage.clientWidth, t = $$('b', pad)[cur]; return cur === 'i' ? [b.w / 100 * W, b.h / 100 * W] : [t.offsetWidth * b.w / 100, t.offsetHeight * b.h / 100]; };
  // Les poignées restent toujours dans le carré, même si l'élément en sort.
  function frameSel() {
    const W = stage.clientWidth; if (!W || !some()) return;
    const b = box(), [w, h] = pxSize(), a = b.r * Math.PI / 180, cx = b.x / 100 * W, cy = b.y / 100 * W;
    Object.assign(sel.style, { width: w + 'px', height: h + 'px', left: cx - w / 2 + 'px', top: cy - h / 2 + 'px', transform: `rotate(${b.r}deg)` });
    for (const [k, dx, dy] of [['se', w / 2, h / 2], ['e', w / 2, 0], ['s', 0, h / 2], ['r', 0, -h / 2 - 18]]) {
      const lim = v => Math.min(W, Math.max(0, v));
      hd[k].style.left = lim(cx + dx * Math.cos(a) - dy * Math.sin(a)) + 'px';
      hd[k].style.top = lim(cy + dx * Math.sin(a) + dy * Math.cos(a)) + 'px';
      hd[k].style.rotate = b.r + 'deg';
    }
  }
  let drag = null;
  stage.addEventListener('pointerdown', e => {
    if (drag || e.button) return;
    const h = e.target.dataset.h;
    if (!h) { const next = e.target.tagName === 'B' ? $$('b', pad).indexOf(e.target) : e.target.tagName === 'IMG' ? 'i' : cur; if (next !== cur) { cur = next; paint(); } }
    if (!some()) return;
    stage.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, h, x: e.clientX, y: e.clientY, b: box(), px: pxSize() };
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const W = stage.clientWidth, dx = e.clientX - drag.x, dy = e.clientY - drag.y, { b, px: [w, h] } = drag, a = b.r * Math.PI / 180;
    const lx = dx * Math.cos(a) + dy * Math.sin(a), ly = dy * Math.cos(a) - dx * Math.sin(a), snap = (v, to, by) => Math.abs(v - to) < by ? to : v;
    if (!drag.h) touch({ x: snap(clamp(b.x + dx / W * 100, 0, 100), 50, 2), y: snap(clamp(b.y + dy / W * 100, 0, 100), 50, 2) });
    else if (drag.h === 'e') touch({ w: Math.max(10, b.w * (1 + 2 * lx / w)) });
    else if (drag.h === 's') touch({ h: Math.max(10, b.h * (1 + 2 * ly / h)) });
    else if (drag.h === 'se') { const f = Math.max(10 / Math.min(b.w, b.h), 1 + 2 * (lx * w + ly * h) / (w * w + h * h)); touch({ w: b.w * f, h: b.h * f }); }
    else {
      const r = stage.getBoundingClientRect(), ang = Math.atan2(e.clientY - r.top - b.y / 100 * W, e.clientX - r.left - b.x / 100 * W) * 180 / Math.PI + 90;
      const deg = ang > 180 ? ang - 360 : ang;
      touch({ r: snap(snap(snap(deg, 0, 5), 90, 5), -90, 5) });
    }
  });
  const end = e => { if (drag?.id === e.pointerId) drag = null; };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  new ResizeObserver(frameSel).observe(stage);
  document.fonts.ready.then(frameSel);
  form.addEventListener('input', e => { if (e.target === form.title || e.target.name === 'color') paint(); });
  drop.addEventListener('click', () => { turn++; form.image.value = ''; img = blob = null; changed = true; image = null; paint(); });
  form.image.addEventListener('change', async () => {
    const t = ++turn, file = form.image.files[0];
    $('.error', form).textContent = '';
    if (!file) return;
    try {
      const p = await prepareImage(file, plan);
      if (t !== turn) return;
      blob = p.blob; ratio = p.ratio; img = URL.createObjectURL(blob); changed = true;
      image = cover(); cur = 'i';
    } catch (e) { form.image.value = ''; $('.error', form).textContent = explain(e); }
    paint();
  });
  return {
    reset(item, forPlan = me?.plan) {
      plan = forPlan || 'gratuit';
      form.reset();
      $$('input', premium).forEach(i => { i.disabled = plan === 'gratuit' && i.value !== item?.color; });
      premium.classList.toggle('locked', plan === 'gratuit'); lockNote.hidden = plan !== 'gratuit';
      turn++; blob = null; changed = moved = false; cur = 0; ratio = 1; img = item ? imageOf(item) : null;
      texts = textsOf(item?.layout); image = item?.layout?.i || null;
      if (item) {
        form.title.value = item.title ?? item.name; form.color.value = item.color;
        if (img) { const n = turn, pic = new Image(); pic.onload = () => { if (n === turn) ratio = pic.naturalWidth / pic.naturalHeight; }; pic.src = img; }
      }
      $('.error', form).textContent = ''; paint();
    },
    frame: frameSel, image: () => blob, changed: () => changed, touched: () => moved,
    layout: () => {
      const kept = texts.filter(t => t.s === null || t.s.trim()), only = kept.length === 1 && kept[0].s === null;
      if (only) return kept[0].p || image ? { t: kept[0].p, i: image } : null;
      return { i: image, x: kept.map(t => ({ ...textBox(t.p, t.s ?? text(), !!img), ...(t.s === null ? {} : { s: t.s.trim() }) })) };
    },
  };
}
const soundEd = setupEditor($('#sound-form'), '', 'Ton texte');
const suggestEd = setupEditor($('#suggest-form'), '', 'Ton texte');
const folderEd = setupEditor($('#folder-form'), 'folder', 'Mon dossier');

/* Extrait : de A à B, réglé avec les deux poignées de l'onde ou au centième avec les boutons. */
let source = null, newAudio = false, audioTurn = 0, editing = null, playedAt = 0, A = 0, B = 0, view = { from: 0, span: 1 };
const sf = $('#sound-form'), wave = $('#wave'), LEAD = 1, MIN = .1;
const fr = n => n.toFixed(2).replace('.', ',');
// Un son déjà plus long que la formule actuelle garde sa durée.
const maxLen = () => Math.max(limits().secondes, newAudio || !editing ? 0 : Math.round(editing.duration_ms / 1000));
const isLong = () => source.duration > maxLen() + .005;
function setSource(buf) {
  source = buf;
  $('#trim').hidden = !buf;
  if (!buf) return;
  $('#slide').hidden = !isLong();
  A = 0; B = Math.min(maxLen(), buf.duration);
  $('#trim-max').textContent = `${maxLen()} secondes maximum` + (me?.plan === 'extra' ? '.' : me?.plan === 'premium' ? ' (60 avec Extra).' : ' (20 avec Premium, 60 avec Extra).');
  showTrim();
}
const shortest = () => Math.min(MIN, source.duration);
function setA(v) {
  A = Math.min(source.duration - shortest(), Math.max(0, v || 0));
  B = Math.min(source.duration, Math.max(A + shortest(), Math.min(B, A + maxLen())));
}
function setB(v) {
  B = Math.min(source.duration, Math.max(shortest(), v || 0));
  A = Math.max(0, Math.min(B - shortest(), Math.max(A, B - maxLen())));
}
function slideTo(v) { const len = B - A; A = Math.max(0, Math.min(source.duration - len, v || 0)); B = A + len; }
// Son court : on le voit en entier. Son long : la vue suit l'extrait, sauf pendant qu'on tire une poignée.
function showTrim(keepView = false, typing = null) {
  if (!keepView) view = isLong() ? { from: A - LEAD, span: maxLen() + 2 * LEAD } : { from: -source.duration * .06, span: source.duration * 1.12 };
  sf.start.max = source.duration - (B - A); sf.start.value = A;
  if (typing !== sf.exactA) sf.exactA.value = A.toFixed(2);
  if (typing !== sf.exactB) sf.exactB.value = B.toFixed(2);
  $('#trim-out').textContent = `Extrait : ${fr(B - A)} s, de ${fr(A)} s à ${fr(B)} s`;
  drawWave();
}
let frame = 0;
function drawWave() { frame ||= requestAnimationFrame(() => { frame = 0; paintWave(); }); }
function paintWave() {
  const w = wave.clientWidth, h = 96, dpr = devicePixelRatio || 1;
  if (!source || !w) return;
  wave.width = w * dpr; wave.height = h * dpr;
  const g = wave.getContext('2d'), data = source.getChannelData(0), rate = source.sampleRate;
  const { from, span } = view, x = t => (t - from) / span * w;
  g.scale(dpr, dpr);
  g.fillStyle = '#fff'; g.fillRect(x(A), 0, x(B) - x(A), h);
  for (let px = 0; px < w; px += 3) {
    const t = from + px / w * span, a = Math.floor(t * rate), b = Math.floor((t + 3 / w * span) * rate);
    if (a < 0 || a >= data.length) continue;
    let peak = 0;
    for (let i = a, step = Math.max(1, (b - a) >> 7); i < b && i < data.length; i += step) peak = Math.max(peak, Math.abs(data[i]));
    const bar = Math.max(2, Math.min(1, peak) * (h - 16));
    g.fillStyle = t >= A - .001 && t < B ? '#d92316' : '#cf9a45';
    g.fillRect(px, (h - bar) / 2, 2, bar);
  }
  // Poignées, tournées vers l'extérieur pour ne pas cacher l'extrait.
  for (const [t, side] of [[A, -1], [B, 1]]) {
    const left = side < 0 ? x(t) - 12 : x(t);
    g.fillStyle = '#3a0b06'; g.beginPath(); g.roundRect(left, 0, 12, h, side < 0 ? [6, 0, 0, 6] : [0, 6, 6, 0]); g.fill();
    g.fillStyle = '#ffcb2e'; g.fillRect(left + 5, h / 2 - 11, 2, 22);
  }
  if (playing.has('preview')) {
    const t = playedAt + ctx.currentTime;
    if (t < B) { g.fillStyle = '#3a0b06'; g.fillRect(x(t), 0, 2, h); }
    drawWave();
  }
}
function preview(from = A) {
  if (!source) return;
  startBuffer('preview', source, from, false, B - from);
  playedAt = from - ctx.currentTime;
  drawWave();
}
// Quand on règle la fin, on n'écoute que la fin.
const previewEnd = () => preview(Math.max(A, B - 1.5));
function openEditor(s) {
  editing = s; soundEd.reset(s); newAudio = false; audioTurn++; setSource(null);
  $('#sound-title').textContent = s ? 'Modifier le son' : 'Ajouter un son';
  $('#sound-submit').textContent = s ? 'Enregistrer' : 'Publier le son';
  $('#audio-label').textContent = s ? 'Remplacer le son (facultatif)' : 'Fichier audio';
  sf.audio.required = !s;
  if (s) sf.vis.value = s.is_public ? 'public' : 'private';
  $('#dlg-sound').showModal();
}
function openSound() { if (!needAccount()) openEditor(null); }
async function editSound(s) {
  audio(); openEditor(s);
  const t = audioTurn;
  try { const buf = await load(s); if (t === audioTurn) setSource(buf); }
  catch { if (t === audioTurn) $('.error', sf).textContent = "Le son actuel n'a pas pu être chargé, mais tu peux modifier le reste."; }
}
sf.audio.addEventListener('change', async () => {
  const t = ++audioTurn, file = sf.audio.files[0];
  stop('preview'); setSource(null); newAudio = false; $('.error', sf).textContent = '';
  if (!file) { if (editing) load(editing).then(b => { if (t === audioTurn) setSource(b); }).catch(() => {}); return; }
  newAudio = true;
  try {
    if (file.size > 40e6) throw oops('Ce fichier est trop lourd (40 Mo maximum).');
    let buf;
    try { buf = await audio().decodeAudioData(await file.arrayBuffer()); } catch { throw oops("Ce fichier audio n'est pas lisible. Essaie en MP3 ou WAV."); }
    if (t === audioTurn) setSource(buf);
  } catch (e) { if (t === audioTurn) { sf.audio.value = ''; $('.error', sf).textContent = explain(e); sf.audio.dispatchEvent(new Event('retry')); } }
});
// Fichier refusé pendant une modification : on revient au son actuel.
sf.audio.addEventListener('retry', () => {
  newAudio = false; const t = audioTurn;
  if (editing) load(editing).then(b => { if (t === audioTurn) setSource(b); }).catch(() => {});
});
sf.start.addEventListener('input', () => { stop('preview'); slideTo(+sf.start.value); showTrim(); });
sf.start.addEventListener('change', () => preview());
for (const [input, set, hear] of [[sf.exactA, setA, () => preview()], [sf.exactB, setB, previewEnd]]) {
  const done = () => { set(+input.value); showTrim(); hear(); };
  input.addEventListener('change', done);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); done(); } });
}
$$('[data-step]').forEach(b => b.addEventListener('click', () => {
  const end = b.dataset.of === 'B', v = Math.round(((end ? B : A) + +b.dataset.step) * 100) / 100;
  end ? setB(v) : setA(v); showTrim(); end ? previewEnd() : preview();
}));
$('#listen').addEventListener('click', () => preview());
let drag = null;
const waveX = t => (t - view.from) / view.span * wave.clientWidth;
wave.addEventListener('pointerdown', e => {
  if (!source || drag || e.button) return;
  const px = e.clientX - wave.getBoundingClientRect().left, toA = Math.abs(px - waveX(A) + 6), toB = Math.abs(px - waveX(B) - 6);
  const part = Math.min(toA, toB) > 24 ? 'all' : toA < toB ? 'A' : 'B';
  wave.setPointerCapture(e.pointerId); stop('preview');
  drag = { id: e.pointerId, part, x: e.clientX, A, B };
});
wave.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dt = (e.clientX - drag.x) / wave.clientWidth * view.span;
  if (drag.part === 'A') setA(drag.A + dt); else if (drag.part === 'B') setB(drag.B + dt);
  else slideTo(drag.A + (isLong() ? -dt : dt)); // son long : on fait glisser l'onde sous l'extrait
  showTrim(drag.part !== 'all');
});
const dropWave = e => { if (drag?.id !== e.pointerId) return; const end = drag.part === 'B'; drag = null; showTrim(); if (e.type === 'pointerup') end ? previewEnd() : preview(); };
wave.addEventListener('pointerup', dropWave); wave.addEventListener('pointercancel', dropWave);
addEventListener('resize', () => source && drawWave());
$('#dlg-sound').addEventListener('close', () => { audioTurn++; stop('preview'); });

async function upload(bucket, ext, blob) {
  const path = `${me.id}/${crypto.randomUUID()}.${ext}`;
  check(await db.storage.from(bucket).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' }));
  return path;
}
const removeFiles = (bucket, paths) => paths.length ? db.storage.from(bucket).remove(paths) : null;
async function copyFile(from, to, path) {
  const old = check(await db.storage.from(from).download(path)), ext = path.split('.').pop();
  return upload(to, ext, new Blob([old], { type: { wav: 'audio/wav', webp: 'image/webp', png: 'image/png', gif: 'image/gif' }[ext] || 'image/jpeg' }));
}
onSubmit(sf, async f => {
  const old = editing, title = f.title.value.trim();
  if (!source && (!old || newAudio)) throw oops('Attends que le fichier audio soit chargé.');
  if (!title) throw oops('Donne un nom au son.');
  const is_public = f.vis.value === 'public', kind = is_public ? 'public' : 'private';
  // Vérifié ici pour répondre avant l'envoi des fichiers ; la base l'impose de toute façon.
  if (is_public && !old?.is_public) {
    const { count, error } = await db.from('sounds').select('id', { count: 'exact', head: true }).eq('user_id', me.id).eq('is_public', true);
    if (error) throw error;
    if (count >= limits().sons) throw oops(full());
  }
  const oldKind = old && (old.is_public ? 'public' : 'private'), moved = old && old.is_public !== is_public;
  const row = { title, color: f.color.value, is_public, layout: soundEd.layout() }, added = { sounds: [], images: [] };
  try {
    if (!old || newAudio || (source && (A > 0 || B < source.duration))) {
      const { blob, ms } = await cutWav(source, A, B, B - A > 10.005 ? LONG_RATE : RATE);
      added.sounds.push(row.audio_path = await upload('sounds-' + kind, 'wav', blob));
      row.duration_ms = ms;
    } else if (moved) added.sounds.push(row.audio_path = await copyFile('sounds-' + oldKind, 'sounds-' + kind, old.audio_path));
    if (soundEd.image()) added.images.push(row.image_path = await upload('images-' + kind, extOf(soundEd.image()), soundEd.image()));
    else if (soundEd.changed()) row.image_path = null;
    else if (moved && old.image_path) added.images.push(row.image_path = await copyFile('images-' + oldKind, 'images-' + kind, old.image_path));
    if (old) { if (!check(await db.from('sounds').update(row).eq('id', old.id).select('id')).length) throw oops("Ce son n'existe plus."); }
    else check(await db.from('sounds').insert(row));
  } catch (e) {
    await removeFiles('sounds-' + kind, added.sounds);
    await removeFiles('images-' + kind, added.images);
    throw e;
  }
  if (old) {
    if (row.audio_path) { stop(old.id); buffers.delete(old.id); await removeFiles('sounds-' + oldKind, [old.audio_path]); }
    if ('image_path' in row && old.image_path) await removeFiles('images-' + oldKind, [old.image_path]);
  }
  $('#dlg-sound').close();
  if (old) { toast('Modifications enregistrées.'); render(); return; }
  toast(is_public ? 'Ton son est en ligne.' : 'Son ajouté à ta liste.');
  const inList = location.hash.startsWith('#/liste');
  if (is_public) sort = 'new'; else if (!inList) tab = 'tout';
  const to = is_public && !inList ? '#/' : '#/liste';
  if (location.hash === to) render(); else location.hash = to;
});

let folderFor = null, folderOld = null;
function openFolder(old = null, s = null) {
  if (needAccount()) return;
  folderFor = s; folderOld = old; folderEd.reset(old);
  $('#folder-title').textContent = old ? 'Modifier le dossier' : 'Nouveau dossier';
  $('#folder-submit').textContent = old ? 'Enregistrer' : 'Créer le dossier';
  $('#dlg-folder').showModal(); folderEd.frame();
}
onSubmit($('#folder-form'), async f => {
  const name = f.title.value.trim(), old = folderOld, file = folderEd.image();
  if (!name) throw oops('Donne un nom au dossier.');
  const row = { name, color: f.color.value, layout: folderEd.layout() }, COL = 'id,name,color,image_path,layout';
  if (file) row.image_path = await upload('images-private', extOf(file), file);
  else if (old && folderEd.changed()) row.image_path = null;
  let saved;
  try { saved = check(await (old ? db.from('folders').update(row).eq('id', old.id) : db.from('folders').insert(row)).select(COL).single()); }
  catch (e) { if (row.image_path) await db.storage.from('images-private').remove([row.image_path]); throw e; }
  if (old) {
    if ('image_path' in row && old.image_path) await db.storage.from('images-private').remove([old.image_path]);
    folders = folders.map(x => x.id === old.id ? saved : x);
  } else folders.push(saved);
  await signImages([saved]);
  $('#dlg-folder').close();
  if (folderFor) {
    check(await db.from('folder_sounds').insert({ folder_id: saved.id, sound_id: folderFor.id }));
    inFolder.add(fkey(saved.id, folderFor.id)); toast('Son rangé dans « ' + saved.name + ' ».');
  } else toast(old ? 'Dossier modifié.' : 'Dossier créé.');
  render();
});

/* ---------- Démarrage ---------- */
// Dans les apps, l'onglet de téléchargement ne sert à rien.
const appVersion = /SoundboardApp\/([\d.]+)/.exec(navigator.userAgent)?.[1];
if (appVersion) { $('[data-nav=app]').hidden = true; $('footer').append(el('span', { id: 'version' }, (window.SoundboardAndroid ? 'App Android' : 'App Windows') + ', version ' + appVersion)); }
$$('dialog').forEach(d => {
  $('.close', d).addEventListener('click', () => d.close());
  let down; d.addEventListener('pointerdown', e => { down = e.target === d; });
  d.addEventListener('click', e => { if (e.target === d && down) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
});
$$('[data-mode]').forEach(b => b.addEventListener('click', () => openAuth(b.dataset.mode)));
$('#add').addEventListener('click', openSound);
$('#account').addEventListener('click', () => {
  if (!me) return openAuth('login');
  $('#more-title').textContent = me.username;
  $('#more-body').replaceChildren(el('button', { class: 'btn red wide', type: 'button', onclick: async () => { $('#dlg-more').close(); if (line) { await db.from('devices').delete().eq('id', DEVICE).eq('user_id', me.id); tellDevices(); } await db.auth.signOut({ scope: 'local' }); location.hash = '#/'; toast('Tu es déconnecté.'); } }, 'Me déconnecter'),
    pay.sub ? el('button', { class: 'btn ghost-dark wide', type: 'button', onclick: () => { $('#dlg-more').close(); location.hash = '#/premium'; } }, 'Mon abonnement') : '',
    el('label', { class: 'pill stay' }, el('input', { type: 'checkbox', checked: passing() ? null : '', onchange: e => { try { stayIn(e.target.checked); } catch { e.target.checked = !e.target.checked; } } }), 'Rester connecté sur cet appareil'),
    el('button', { class: 'link danger', type: 'button', onclick: () => { $('#dlg-more').close(); $('#delete-form').reset(); $('#delete-form .error').textContent = ''; $('#dlg-delete').showModal(); } }, 'Supprimer mon compte'));
  $('#dlg-more').showModal();
});
if (/error_description=/.test(location.hash)) { toast('Ce lien a expiré ou a déjà servi. Demandes-en un nouveau.'); history.replaceState(null, '', location.pathname); }
navigator.mediaDevices?.addEventListener?.('devicechange', async () => { if (mic.on) { await listAudio(); refreshOutput(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && me) { loadDevices().catch(console.error); catchUp(); } });
addEventListener('hashchange', () => { $$('dialog[open]').forEach(d => (d.id === 'dlg-auth' && authMode === 'reset') || d.close()); render(); });
// Une page ou une app laissée ouverte garderait l'ancien code : elle se recharge quand une nouvelle version sort,
// mais jamais pendant un son, l'envoi dans le micro ou une fenêtre ouverte.
const versionIn = text => /app\.js\?v=(\d+)/.exec(text)?.[1];
const VERSION = versionIn($('script[src*="app.js"]').src);
let newer = false;
const idle = () => !playing.size && !presses.size && !mic.on && !micBusy && !$('dialog[open]') && !$('#chat-form')?.elements.body.value;
function refresh() {
  if (!newer || !idle() || store('sb-maj') === newer) return;
  store('sb-maj', newer); // une seule tentative par version
  location.reload();
}
async function checkVersion() {
  try {
    const r = await fetch('./?maj=' + Date.now(), { cache: 'no-store' }), v = r.ok && versionIn(await r.text());
    newer = v && v !== VERSION ? v : false;
  } catch { return; }
  // Dans un navigateur, recharger couperait le droit de jouer du son : on attend que quelqu'un soit devant la page.
  if (appVersion) refresh();
}
setInterval(checkVersion, 5 * 60000);
if (appVersion) setInterval(refresh, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion().then(refresh); });
addEventListener('hashchange', refresh);
function stayIn(yes) {
  if (yes === passing()) {
    const from = keeper(), to = yes ? localStorage : sessionStorage, session = from.getItem(TOKEN);
    if (session) to.setItem(TOKEN, session);
    from.removeItem(TOKEN);
    yes ? sessionStorage.removeItem('sb-passage') : sessionStorage.setItem('sb-passage', '1');
  }
  if (yes) { store('sb-rester-' + me.id, '1'); navigator.storage?.persist?.().catch(() => {}); }
  else localStorage.removeItem('sb-rester-' + me.id);
}
// Demandé une seule fois par appareil quand on répond oui, et à chaque connexion quand on répond non.
let asking = false;
async function askStay() {
  if (asking || !me || passing() || store('sb-rester-' + me.id)) return;
  asking = true;
  const who = me.id;
  while ($('dialog[open]')) await new Promise(next => setTimeout(next, 400));
  if (me?.id === who && !store('sb-rester-' + who)) {
    const thing = appVersion ? "l'app" : 'le site';
    const yes = await confirmBox('Rester connecté ?', [`Si oui, tu retrouveras ton compte à chaque fois que tu ouvres ${thing} sur cet appareil, même après l'avoir fermé ou mis à jour.`,
      el('small', { class: 'stay-note' }, `Si non, tu seras déconnecté quand tu fermeras complètement ${thing}. Choisis non si l'appareil n'est pas à toi.`)], 'Oui, rester connecté', 'Non');
    // Fermée sans réponse : on ne change rien, la question reviendra.
    if (me?.id === who && $('#dlg-ask').returnValue) {
      try { stayIn(yes); toast(yes ? 'Tu resteras connecté sur cet appareil.' : `Tu seras déconnecté en fermant ${thing}.`); } catch { toast("Ce réglage n'a pas pu être enregistré sur cet appareil."); }
    }
  }
  asking = false;
}
// Un autre onglet a repris la connexion pour lui seul : celui-ci se recharge, déconnecté.
addEventListener('storage', e => { if (e.key === TOKEN && !e.newValue && !passing()) setTimeout(() => { if (me && !localStorage.getItem(TOKEN)) location.reload(); }, 1500); });
$('#stop-sub').addEventListener('click', stopSub);
let known;
db.auth.onAuthStateChange((event, session) => setTimeout(async () => {
  if (event === 'PASSWORD_RECOVERY') openAuth('reset');
  const uid = session?.user.id || null;
  if (uid === known) return;
  known = uid;
  if (!uid) safe(() => sessionStorage.removeItem('sb-passage'));
  try { await loadMe(session?.user); } catch (e) { known = undefined; toast(explain(e)); }
  render();
  const back = new URLSearchParams(location.search).get('abonnement');
  if (back) { history.replaceState(null, '', location.pathname + location.hash); backFromPay(back === 'ok'); } else loadPay();
  if (event !== 'PASSWORD_RECOVERY') askStay().catch(console.error);
}));
