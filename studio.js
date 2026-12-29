/* Studio : effets sur un son, montage et mode hasard.
   Chargé avant app.js, dont il utilise les outils (el, db, load, toast…) une fois la page prête. */

/* ---------- Effets (Extra) ----------
   speed : vitesse, pitch : hauteur en demi-tons, sat : saturation de 0 à 1, vol : volume. */
const PLAIN = { speed: 1, pitch: 0, sat: 0, vol: 1 };
const fixFx = f => Object.fromEntries(Object.entries(PLAIN).map(([k, v]) => [k, Number.isFinite(+f?.[k]) && f[k] !== null ? +f[k] : v]));
const isPlain = f => !f || Object.entries(PLAIN).every(([k, v]) => Math.abs((f[k] ?? v) - v) < .001);
let myFx = new Map();
const tuned = s => {
  const fx = me?.plan === 'extra' && !s.fx && myFx.get(s.id);
  return fx ? { ...s, fx, duration_ms: Math.round(s.duration_ms / fx.speed) } : s;
};
async function loadFx() {
  const who = me, list = who?.plan === 'extra' ? await every(() => db.from('tunes').select('sound_id,speed,pitch,sat,vol').order('sound_id')) : [];
  if (who !== me) return;
  myFx = new Map(list.map(({ sound_id, ...fx }) => [sound_id, fixFx(fx)]));
  $$('.fx-btn').forEach(b => b.setAttribute('aria-pressed', String(myFx.has(b.dataset.fx))));
}

// Change la durée sans changer la hauteur : on recolle de petits morceaux là où les ondes se ressemblent le plus.
function stretch(input, k, rate) {
  if (Math.abs(k - 1) < .001) return input;
  const H = Math.round(rate * .03), W = H * 2, S = Math.round(rate * .012), size = Math.max(1, Math.round(input.length * k));
  const x = new Float32Array(input.length + W * 2 + S * 2), out = new Float32Array(size + W);
  x.set(input);
  const win = Float32Array.from({ length: W }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / W));
  const alike = (p, t, step) => {
    let dot = 0, energy = 1e-9;
    for (let i = 0; i < H; i += step) { const a = x[p + i]; dot += a * x[t + i]; energy += a * a; }
    return dot / Math.sqrt(energy);
  };
  for (let o = 0, prev = 0; o < size; o += H) {
    let pos = 0;
    if (o) {
      const goal = Math.round(o / k), t = Math.min(prev + H, input.length + W), last = Math.min(goal + S, input.length + W);
      let best = -Infinity;
      pos = goal;
      for (let p = Math.max(0, goal - S); p <= last; p += 5) { const v = alike(p, t, 7); if (v > best) { best = v; pos = p; } }
      best = -Infinity;
      for (let p = Math.max(0, pos - 4), end = pos + 4, mid = p; p <= end; p++) { const v = alike(p, t, 3); if (v > best) { best = v; mid = p; } if (p === end) pos = mid; }
    }
    for (let i = 0; i < W; i++) out[o + i] += x[pos + i] * (o || i >= H ? win[i] : 1);
    prev = pos;
  }
  return out.subarray(0, size);
}
function resample(x, r) {
  if (Math.abs(r - 1) < .001) return x;
  const out = new Float32Array(Math.max(1, Math.round(x.length / r))), at = i => x[i] || 0;
  for (let i = 0; i < out.length; i++) {
    const p = i * r, n = Math.floor(p), t = p - n, a = at(n - 1), b = at(n), c = at(n + 1), d = at(n + 2);
    out[i] = b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  return out;
}
async function applyFx(buf, fx, from = 0, to = buf.duration) {
  const { speed, pitch, sat, vol } = fixFx(fx), rate = buf.sampleRate, r = 2 ** (pitch / 12), chans = [];
  for (let c = 0; c < buf.numberOfChannels; c++) {
    await new Promise(next => setTimeout(next)); // laisse la page respirer
    let x = buf.getChannelData(c).slice(Math.round(from * rate), Math.max(Math.round(from * rate) + 1, Math.round(to * rate)));
    x = resample(stretch(x, r / speed, rate), r);
    if (sat || vol !== 1) {
      const drive = 1 + sat * sat * 30, top = Math.tanh(drive), gain = vol * (1 - .35 * sat);
      x = x.map(sat ? v => Math.tanh(v * drive) / top * gain : v => v * gain);
      // Au-dessus de 100 %, les pointes sont arrondies au lieu d'être coupées net : plus fort, sans craquer.
      if (vol > 1) x = x.map(v => { const a = Math.abs(v); return a <= .7 ? v : Math.sign(v) * (.7 + .3 * Math.tanh((a - .7) / .3)); });
    }
    chans.push(x);
  }
  const done = new AudioBuffer({ length: chans[0].length, numberOfChannels: chans.length, sampleRate: rate });
  chans.forEach((x, c) => done.copyToChannel(x, c));
  return done;
}
// Les sons déjà transformés sont gardés, les plus anciens sortent en premier.
const cooked = new Map();
function cook(key, make) {
  let p = cooked.get(key);
  cooked.delete(key);
  if (!p) { p = make(); p.catch(() => cooked.delete(key)); }
  cooked.set(key, p);
  if (cooked.size > 40) cooked.delete(cooked.keys().next().value);
  return p;
}
const fxKey = f => Object.keys(PLAIN).map(k => f[k]).join();
async function readySound(s) {
  const buf = await load(s);
  return isPlain(s.fx) ? buf : cook(s.audio_path + '|' + fxKey(s.fx), () => applyFx(buf, s.fx));
}

const PRESETS = { Normal: {}, 'Écureuil': { speed: 1.25, pitch: 8 }, Monstre: { speed: .85, pitch: -8 }, Ralenti: { speed: .6 }, Turbo: { speed: 1.7 }, 'Grésillant': { sat: .85 } };
const num = (n, d = 2) => String(+n.toFixed(d)).replace('.', ',');
const FX_ROWS = [
  ['speed', 'Vitesse', -1, 1, .05, v => +(2 ** v).toFixed(2), f => Math.log2(f), f => f === 1 ? 'normale' : `× ${num(f)}`],
  ['pitch', 'Hauteur', -12, 12, 1, v => v, f => f, f => f ? `${f > 0 ? '+' : '−'}${Math.abs(f)}, plus ${f > 0 ? 'aigu' : 'grave'}` : 'normale'],
  ['sat', 'Saturation', 0, 100, 5, v => v / 100, f => f * 100, f => f ? num(f * 100, 0) + ' %' : 'aucune'],
  ['vol', 'Volume', 0, 300, 5, v => v / 100, f => f * 100, f => num(f * 100, 0) + ' %'],
];
// Les quatre curseurs, avec des réglages tout faits. fx est modifié sur place ; done() est appelé quand on relâche.
function fxControls(fx, moved, done) {
  const rows = FX_ROWS.map(([key, name, min, max, step, read, show, text]) => {
    const node = el('output', {}), input = el('input', { type: 'range', min, max, step, oninput: () => { fx[key] = read(+input.value); sync(); moved(); }, onchange: done });
    return { node: el('label', { class: 'fx-row' }, el('span', {}, name), input, node), paint: () => { input.value = show(fx[key]); node.textContent = text(fx[key]); input.setAttribute('aria-valuetext', node.textContent); } };
  });
  const chips = Object.entries(PRESETS).map(([name, p]) => { const want = { ...PLAIN, ...p }, b = el('button', { type: 'button', onclick: () => { Object.assign(fx, want); sync(); moved(); done(); } }, name); b.want = fxKey(want); return b; });
  const sync = () => { rows.forEach(r => r.paint()); chips.forEach(b => b.setAttribute('aria-pressed', String(b.want === fxKey(fx)))); };
  sync();
  return [el('div', { class: 'chips', role: 'group', 'aria-label': 'Réglages tout faits' }, ...chips), ...rows.map(r => r.node)];
}
const fxButton = s => {
  if (me?.plan !== 'extra') return '';
  const b = icon('fx', 'Effets : ' + s.title, () => openFx(s), myFx.has(s.id));
  b.className = 'fx-btn'; b.title = 'Effets'; b.dataset.fx = s.id;
  return b;
};
function openFx(s) {
  const fx = { ...PLAIN, ...myFx.get(s.id) }, dlg = $('#dlg-fx');
  let turn = 0;
  const hear = async () => {
    const t = ++turn;
    audio();
    try { const buf = await readySound({ ...s, fx: { ...fx } }); if (t !== turn || !dlg.open) return;
      // Comme un vrai lancement : le son sort sur les appareils cochés dans l'onglet Sortie. « ami- » le garde hors du micro.
      const { here, send } = targets();
      if (here) startBuffer('preview', buf, 0, false, buf.duration);
      send('play', { ...s, id: 'ami-' + s.id, fx: { ...fx }, duration_ms: Math.round(s.duration_ms / fx.speed) });
    } catch { toast("Ce son n'a pas pu être chargé."); }
  };
  const keep = async e => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const plain = isPlain(fx);
      check(await (plain ? db.from('tunes').delete().eq('user_id', me.id).eq('sound_id', s.id) : db.from('tunes').upsert({ sound_id: s.id, ...fx }, { onConflict: 'user_id,sound_id' })));
      plain ? myFx.delete(s.id) : myFx.set(s.id, { ...fx });
      $$(`.fx-btn[data-fx="${s.id}"]`).forEach(x => x.setAttribute('aria-pressed', String(!plain)));
      if (lineUp) line.send({ type: 'broadcast', event: 'effets', payload: {} });
      dlg.close(); toast(plain ? `« ${s.title} » joue normalement.` : `« ${s.title} » joue maintenant avec tes effets.`);
    } catch (x) { toast(explain(x)); b.disabled = false; }
  };
  const remake = async e => {
    const b = e.currentTarget; b.disabled = true;
    try { const buf = await readySound({ ...s, fx }); dlg.close(); toEditor(buf, s.title, s.color); } catch (x) { toast(explain(x)); }
    b.disabled = false;
  };
  $('#fx-title').textContent = s.title;
  $('#fx-body').replaceChildren(...fxControls(fx, () => {}, hear),
    el('button', { class: 'btn yellow wide', type: 'button', onclick: hear }, 'Écouter'),
    el('button', { class: 'btn red wide', type: 'button', onclick: keep }, 'Garder ces effets'),
    el('small', {}, 'Ce son jouera comme ça chaque fois que tu le lances, aussi chez tes amis. Pour les autres, il ne change pas.'),
    el('button', { class: 'btn ghost-dark wide', type: 'button', onclick: remake }, 'En faire un nouveau son'));
  dlg.showModal();
}
// Ouvre « Ajouter un son » avec un son déjà prêt.
function toEditor(buf, title, color) {
  openEditor(null);
  sf.audio.required = false; newAudio = true; setSource(buf);
  $('#audio-label').textContent = 'Remplacer le son (facultatif)';
  if (color) sf.color.value = color;
  sf.title.value = title.slice(0, 40);
  sf.title.dispatchEvent(new Event('input', { bubbles: true }));
}
const onlyFor = (plan, title, text) => empty(title, text, 'Voir les formules', () => { location.hash = '#/premium'; });

/* ---------- Montage (Extra) ----------
   En pause : aucune page n'y mène pour l'instant. Pour le remettre, rajouter la page « montage » dans render() et son bouton dans listTop() (app.js).
   Des morceaux de sons posés sur 5 pistes. at : début dans le montage ; from, to : partie gardée du son d'origine. En secondes. */
const LANES = 5, LANE_H = 64, TOP = 60;
const mt = { owner: null, id: null, name: '', clips: [], sel: null, head: 0, px: 0, past: [], nodes: [], playing: false, sounds: new Map() };
const clipLen = c => (c.to - c.from) / c.fx.speed, clipEnd = c => c.at + clipLen(c);
const mtLen = () => Math.max(0, ...mt.clips.map(clipEnd));
const mtSel = () => mt.clips.find(c => c.k === mt.sel);
const pack = () => mt.clips.map(c => ({ s: c.s, l: c.lane, a: +c.at.toFixed(3), f: +c.from.toFixed(3), t: +c.to.toFixed(3), x: c.fx }));
let clipKey = 0;
const unpack = list => list.filter(c => mt.sounds.has(c.s)).map(c => ({ k: ++clipKey, s: c.s, lane: Math.min(LANES - 1, Math.max(0, c.l | 0)), at: Math.max(0, +c.a || 0), from: Math.max(0, +c.f || 0), to: +c.t || 1, fx: fixFx(c.x) }));
async function openMontage(row) {
  mtStop();
  Object.assign(mt, { owner: me.id, id: row?.id || null, name: row?.name || 'Mon montage', clips: [], sel: null, head: 0, px: 0, past: [] });
  const ids = [...new Set((row?.clips || []).map(c => c.s))].filter(id => !mt.sounds.has(id));
  if (ids.length) check(await db.from('sounds').select(COLS).in('id', ids)).forEach(s => mt.sounds.set(s.id, s));
  mt.clips = unpack(row?.clips || []);
  if (row && mt.clips.length < row.clips.length) toast("Des sons de ce montage n'existent plus : leurs morceaux ont été retirés.");
}
async function montagePage(stale) {
  if (!me) return main.replaceChildren(empty('Fais ton montage', 'Crée un compte pour assembler plusieurs sons en un seul.', 'Créer un compte', () => openAuth('signup')));
  if (me.plan !== 'extra') return main.replaceChildren(onlyFor('extra', 'Montage', 'Avec la formule Extra, assemble plusieurs sons en un seul : coupe, déplace, accélère, et publie le résultat.'));
  if (mt.owner !== me.id) {
    const last = check(await db.from('montages').select('id,name,clips').order('updated_at', { ascending: false }).limit(1))[0];
    if (stale()) return;
    await openMontage(last);
    if (stale()) return;
  }
  const btn = (text, cls, onclick, more = {}) => el('button', { class: 'btn ' + cls, type: 'button', onclick, ...more }, text);
  main.replaceChildren(
    el('div', { class: 'bar' }, el('h1', {}, 'Montage'), el('div', { class: 'mt-name' }, el('input', { id: 'mt-name', maxlength: 40, 'aria-label': 'Nom du montage', value: mt.name, oninput: e => { mt.name = e.target.value.trim() || 'Mon montage'; saveSoon(); } }), el('small', { id: 'mt-saved', role: 'status' })), btn('Mes montages', 'ghost-dark', listMontages)),
    el('section', { class: 'panel', id: 'mt', onkeydown: e => { if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !writing(e.target)) { e.preventDefault(); e.stopPropagation(); mtUndo(); } } },
      el('div', { class: 'mt-tools' }, btn('Ajouter un son', 'red', addToMontage), btn('Écouter', 'yellow', () => mt.playing ? mtStop() : mtPlay(), { id: 'mt-play' }), el('b', { id: 'mt-time' }),
        el('span', { class: 'mt-right' }, btn('Annuler', 'ghost-dark', mtUndo, { id: 'mt-undo' }), btn('−', 'ghost-dark', () => mtZoom(1 / 1.5), { 'aria-label': 'Voir plus large', title: 'Voir plus large' }), btn('+', 'ghost-dark', () => mtZoom(1.5), { 'aria-label': 'Agrandir', title: 'Agrandir' }))),
      el('div', { class: 'mt-scroll', id: 'mt-scroll' }, el('div', { id: 'mt-line' }, el('div', { id: 'mt-rule' }), el('div', { id: 'mt-lanes', style: `height:${LANES * LANE_H}px` }), el('div', { id: 'mt-head' }))),
      el('div', { id: 'mt-side' }),
      btn('Publier ce montage', 'red wide', publishMontage, { id: 'mt-pub' })));
  // Un appui sur la règle ou dans le vide place le trait de lecture.
  const seek = e => { if (e.target.closest('.piece')) return; const box = $('#mt-line').getBoundingClientRect(); mt.sel = null; mtSeek((e.clientX - box.left) / mt.px); paintMt(); };
  $('#mt-rule').addEventListener('click', seek); $('#mt-lanes').addEventListener('click', seek);
  mt.px = 0; paintMt();
}
function mtSeek(t) {
  const on = mt.playing;
  mtStop(); mt.head = Math.min(TOP, Math.max(0, t));
  mtHead(); if (on) mtPlay();
}
function mtHead(t = mt.head) {
  if (!$('#mt-head')) return;
  $('#mt-head').style.transform = `translateX(${t * mt.px}px)`;
  $('#mt-time').textContent = `${fr(t)} / ${fr(mtLen())} s`;
}
function mtZoom(by) {
  const box = $('#mt-scroll'), w = box.clientWidth, mid = by ? mt.head * mt.px - box.scrollLeft : 0;
  mt.px = Math.min(300, Math.max((w - 4) / TOP, by ? mt.px * by : (w - 4) / Math.min(TOP, Math.max(12, mtLen() * 1.3))));
  paintMt(); if (by) box.scrollLeft = mt.head * mt.px - mid;
}
function paintMt() {
  if (!$('#mt')) return;
  if (!mt.px) return mtZoom();
  const step = [.5, 1, 2, 5, 10].find(s => s * mt.px >= 46) || 10;
  $('#mt-line').style.width = TOP * mt.px + 'px';
  $('#mt-lanes').style.setProperty('--step', step * mt.px + 'px');
  $('#mt-rule').replaceChildren(...Array.from({ length: Math.floor(TOP / step) }, (_, i) => el('span', { style: `left:${i * step * mt.px}px` }, num(i * step, 1) + ' s')));
  $('#mt-lanes').replaceChildren(...(mt.clips.length ? mt.clips.map(clipNode) : [el('p', { class: 'mt-empty' }, 'Ajoute un premier son pour commencer.')]));
  $('#mt-undo').disabled = !mt.past.length; $('#mt-pub').disabled = $('#mt-play').disabled = !mt.clips.length;
  mtHead(); mtSide();
}
function placeClip(node, c) {
  node.style.cssText = `left:${c.at * mt.px}px;width:${Math.max(10, clipLen(c) * mt.px)}px;top:${c.lane * LANE_H + 4}px`;
  node.classList.toggle('tiny', clipLen(c) * mt.px < 48);
}
function clipNode(c) {
  const s = mt.sounds.get(c.s), canvas = el('canvas', { 'aria-hidden': 'true' });
  const node = el('div', { class: 'piece c-' + s.color, role: 'button', tabindex: 0, 'data-k': c.k, 'aria-pressed': String(mt.sel === c.k), 'aria-label': `${s.title}, de ${fr(c.at)} à ${fr(clipEnd(c))} secondes` },
    canvas, el('b', {}, s.title), isPlain(c.fx) ? '' : el('i', {}, 'effets'), el('span', { class: 'grip a' }), el('span', { class: 'grip b' }));
  placeClip(node, c); clipWave(canvas, c);
  let from = null;
  node.addEventListener('pointerdown', e => {
    if (e.button) return;
    mtStop(); node.setPointerCapture(e.pointerId);
    from = { x: e.clientX, y: e.clientY, part: e.target.classList.contains('a') ? 'a' : e.target.classList.contains('b') ? 'b' : 'all', was: { ...c }, before: JSON.stringify(pack()), moved: false };
  });
  node.addEventListener('pointermove', e => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y, d = dx / mt.px, was = from.was, len = clipLen(was);
    if (!from.moved && Math.hypot(dx, dy) < 5) return;
    from.moved = true;
    if (from.part === 'all') {
      c.at = Math.min(TOP - len, Math.max(0, snapTo(c, was.at + d, len)));
      c.lane = Math.min(LANES - 1, Math.max(0, was.lane + Math.round(dy / LANE_H)));
    } else if (from.part === 'a') {
      const at = Math.max(0, was.at - was.from / c.fx.speed, Math.min(was.at + len - .05, snapTo(c, was.at + d, 0)));
      c.at = at; c.from = Math.max(0, was.from + (at - was.at) * c.fx.speed);
    } else {
      const end = Math.min(TOP, was.at + (soundSecs(s) - was.from) / c.fx.speed, Math.max(was.at + .05, snapTo(c, was.at + len + d, 0)));
      c.to = was.from + (end - was.at) * c.fx.speed;
    }
    placeClip(node, c); clipWave(canvas, c); mtHead();
  });
  const drop = e => {
    if (!from) return;
    const f = from; from = null; mt.sel = c.k;
    if (f.moved && e.type === 'pointerup') { mt.past.push(f.before); freeLane(c); saveSoon(); }
    else if (f.moved) Object.assign(c, f.was);
    else mt.head = Math.min(clipEnd(c), Math.max(c.at, (e.clientX - $('#mt-line').getBoundingClientRect().left) / mt.px));
    paintMt(); $(`.piece[data-k="${c.k}"]`)?.focus({ preventScroll: true });
  };
  node.addEventListener('pointerup', drop); node.addEventListener('pointercancel', drop);
  node.addEventListener('focus', () => { if (from || mt.sel === c.k) return; mt.sel = c.k; $$('.piece').forEach(n => n.setAttribute('aria-pressed', String(n === node))); mtSide(); });
  node.addEventListener('keydown', e => {
    const by = e.shiftKey ? 1 : .1, move = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!move && !['Delete', 'Backspace'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    if (!move) return mtDrop();
    mtEdit(() => { c.at = Math.min(TOP - clipLen(c), Math.max(0, c.at + move[0])); c.lane = Math.min(LANES - 1, Math.max(0, c.lane + move[1])); });
    $(`.piece[data-k="${c.k}"]`)?.focus({ preventScroll: true });
  });
  return node;
}
const soundSecs = s => s.duration_ms / 1000;
// Les bords s'aimantent aux autres morceaux, au début et au trait de lecture.
function snapTo(c, at, len) {
  const marks = [0, mt.head, ...mt.clips.filter(x => x !== c).flatMap(x => [x.at, clipEnd(x)])];
  let best = 8 / mt.px, to = at;
  for (const m of marks) for (const edge of len ? [0, len] : [0]) { const gap = Math.abs(at + edge - m); if (gap < best) { best = gap; to = m - edge; } }
  return to;
}
// Deux morceaux au même endroit : le dernier posé descend sur une piste libre.
function freeLane(c) {
  const busy = l => mt.clips.some(x => x !== c && x.lane === l && x.at < clipEnd(c) - .01 && clipEnd(x) > c.at + .01);
  if (!busy(c.lane)) return;
  const free = Array.from({ length: LANES }, (_, i) => i).filter(l => !busy(l)).sort((a, b) => Math.abs(a - c.lane) - Math.abs(b - c.lane));
  if (free.length) c.lane = free[0];
}
function clipWave(canvas, c) {
  load(mt.sounds.get(c.s)).then(buf => {
    const w = Math.min(3000, Math.max(10, Math.round(clipLen(c) * mt.px))), h = LANE_H - 12, g = canvas.getContext('2d'), data = buf.getChannelData(0), rate = buf.sampleRate;
    canvas.width = w; canvas.height = h; g.fillStyle = getComputedStyle(canvas).color;
    for (let x = 0; x < w; x += 3) {
      const a = Math.floor((c.from + x / w * (c.to - c.from)) * rate), b = Math.floor((c.from + (x + 3) / w * (c.to - c.from)) * rate);
      let peak = 0;
      for (let i = a, step = Math.max(1, (b - a) >> 6); i < b && i < data.length; i += step) peak = Math.max(peak, Math.abs(data[i]));
      const bar = Math.max(1, Math.min(1, peak * c.fx.vol) * (h - 6)); g.fillRect(x, (h - bar) / 2, 2, bar);
    }
  }).catch(() => {});
}
function mtEdit(change) {
  const before = JSON.stringify(pack());
  mtStop(); change();
  if (JSON.stringify(pack()) !== before) { mt.past.push(before); if (mt.past.length > 60) mt.past.shift(); saveSoon(); }
  paintMt();
}
function mtUndo() {
  if (!mt.past.length) return;
  mtStop(); mt.clips = unpack(JSON.parse(mt.past.pop())); mt.sel = null; saveSoon(); paintMt();
}
const mtDrop = () => mtEdit(() => { mt.clips = mt.clips.filter(c => c.k !== mt.sel); mt.sel = null; });
function mtSide() {
  const c = mtSel(), box = $('#mt-side');
  if (!c) { box.replaceChildren(mt.clips.length ? el('p', { class: 'hint' }, 'Glisse un morceau pour le déplacer, tire ses bords pour le raccourcir. Laisse un vide entre deux morceaux pour faire une pause. Clique dessus pour le couper ou changer ses effets.') : ''); return; }
  const before = JSON.stringify(pack()), fx = c.fx, btn = (text, cls, onclick) => el('button', { class: 'btn ' + cls, type: 'button', onclick }, text);
  const node = () => $(`.piece[data-k="${c.k}"]`);
  let saved = false;
  box.replaceChildren(el('h3', {}, mt.sounds.get(c.s).title),
    el('div', { class: 'mt-acts' }, btn('Couper au trait', 'yellow', () => {
      const cutAt = mt.head;
      if (cutAt < c.at + .05 || cutAt > clipEnd(c) - .05) { toast("Clique d'abord sur le morceau, à l'endroit où tu veux le couper."); return; }
      mtEdit(() => { const at = c.from + (cutAt - c.at) * fx.speed; mt.clips.push({ ...c, k: ++clipKey, at: cutAt, from: at, fx: { ...fx } }); c.to = at; });
    }), btn('Dupliquer', 'ghost-dark', () => mtEdit(() => {
      if (clipEnd(c) + clipLen(c) > TOP) { toast('Il ne reste pas assez de place : 60 secondes maximum.'); return; }
      const twin = { ...c, k: ++clipKey, at: clipEnd(c), fx: { ...fx } }; mt.clips.push(twin); freeLane(twin); mt.sel = twin.k;
    })), btn('Supprimer', 'ghost-dark', mtDrop),
    el('label', {}, 'Commence à (s)', el('input', { type: 'number', min: 0, max: TOP, step: .1, value: +c.at.toFixed(2), onchange: e => mtEdit(() => { c.at = Math.min(TOP - clipLen(c), Math.max(0, +e.target.value || 0)); freeLane(c); }) }))),
    el('div', { class: 'mt-fx' }, ...fxControls(fx, () => {
      mtStop();
      if (clipEnd(c) > TOP) c.to = c.from + (TOP - c.at) * fx.speed;
      placeClip(node(), c); mtHead();
    }, () => { if (!saved && JSON.stringify(pack()) !== before) { mt.past.push(before); saved = true; $('#mt-undo').disabled = false; } clipWave($('canvas', node()), c); saveSoon(); })));
}
function addToMontage() {
  $('#pick-title').textContent = 'Ajouter un son';
  $('#pick-body').replaceChildren(...browse(s => [el('button', { class: 'btn red wide', type: 'button', onclick: () => {
    const at = mtLen(), left = TOP - at;
    if (left < .1) { toast('Ton montage fait déjà 60 secondes, le maximum.'); return; }
    if (mt.clips.length >= 200) { toast('Un montage contient 200 morceaux maximum.'); return; }
    mt.sounds.set(s.id, s); mt.px = 0;
    mtEdit(() => { const c = { k: ++clipKey, s: s.id, lane: 0, at, from: 0, to: Math.min(soundSecs(s), left), fx: { ...PLAIN } }; mt.clips.push(c); mt.sel = c.k; mt.head = at; });
    toast(`« ${s.title} » ajouté à la suite.`);
  } }, 'Ajouter')], true));
  $('#dlg-pick').showModal();
}
// Prépare chaque morceau, avec des bords adoucis contre les « clacs ».
const clipBuffer = c => cook(['m', mt.sounds.get(c.s).audio_path, c.from.toFixed(3), c.to.toFixed(3), fxKey(c.fx)].join('|'), async () => {
  const buf = await applyFx(await load(mt.sounds.get(c.s)), c.fx, c.from, c.to), edge = Math.min(buf.length >> 1, Math.round(.004 * buf.sampleRate));
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < edge; i++) { d[i] *= i / edge; d[d.length - 1 - i] *= i / edge; } }
  return buf;
});
let mtTurn = 0;
function mtStop() {
  mtTurn++;
  mt.nodes.forEach(n => n.stop()); mt.nodes = []; mt.playing = false;
  if ($('#mt-play')) { $('#mt-play').textContent = 'Écouter'; mtHead(); }
}
async function mtPlay() {
  audio(); mtStop();
  const t = mtTurn, clips = [...mt.clips], total = mtLen();
  if (mt.head >= total - .02) mt.head = 0;
  mt.playing = true; $('#mt-play').textContent = 'Préparation…';
  let bufs;
  try { bufs = await Promise.all(clips.map(clipBuffer)); } catch { if (t === mtTurn) { mtStop(); toast("Un son n'a pas pu être chargé."); } return; }
  if (t !== mtTurn) return;
  $('#mt-play').textContent = 'Arrêter';
  const t0 = ctx.currentTime + .08 - mt.head;
  clips.forEach((c, i) => {
    const late = mt.head - c.at;
    if (late >= bufs[i].duration) return;
    const src = ctx.createBufferSource(); src.buffer = bufs[i]; src.connect(ctx.destination);
    src.start(t0 + Math.max(c.at, mt.head), Math.max(0, late)); mt.nodes.push(src);
  });
  const follow = () => {
    if (t !== mtTurn || !$('#mt')) return;
    const now = ctx.currentTime - t0, box = $('#mt-scroll'), x = now * mt.px;
    if (now >= total) { mtStop(); return; }
    mtHead(Math.max(mt.head, now));
    if (x > box.scrollLeft + box.clientWidth - 30 || x < box.scrollLeft) box.scrollLeft = x - 60;
    requestAnimationFrame(follow);
  };
  follow();
}
async function mixMontage() {
  const bufs = await Promise.all(mt.clips.map(clipBuffer)), off = new OfflineAudioContext(1, Math.max(1, Math.ceil(Math.min(TOP, mtLen()) * 44100)), 44100);
  mt.clips.forEach((c, i) => { const src = off.createBufferSource(); src.buffer = bufs[i]; src.connect(off.destination); src.start(c.at); });
  const mix = await off.startRendering(), d = mix.getChannelData(0);
  const peak = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (peak > 1) for (let i = 0; i < d.length; i++) d[i] /= peak; // plusieurs sons ensemble : on évite que ça sature
  return mix;
}
async function publishMontage(e) {
  const b = e.currentTarget; b.disabled = true; b.textContent = 'Préparation…'; mtStop();
  try { toEditor(await mixMontage(), mt.name); } catch (x) { console.error(x); toast(explain(x)); }
  b.disabled = false; b.textContent = 'Publier ce montage';
}
let mtTimer, mtJob = Promise.resolve();
function saveSoon() {
  clearTimeout(mtTimer);
  if (!mt.id && !mt.clips.length) return;
  const note = $('#mt-saved'); if (note) note.textContent = 'Enregistrement…';
  const fresh = !mt.id, id = mt.id ||= crypto.randomUUID(), owner = me.id;
  if (fresh) mt.fresh = id;
  mtTimer = setTimeout(() => saveNow(id, owner), 700);
}
function saveNow(id, owner) {
  clearTimeout(mtTimer); mtTimer = 0;
  if (mt.id !== id || me?.id !== owner) return mtJob;
  const row = { name: mt.name, clips: pack() };
  return mtJob = mtJob.then(async () => {
    try {
      check(await (mt.fresh === id ? db.from('montages').insert({ id, ...row }) : db.from('montages').update(row).eq('id', id)));
      if (mt.fresh === id) mt.fresh = null;
      if ($('#mt-saved') && !mtTimer) $('#mt-saved').textContent = 'Enregistré';
    } catch (x) { if ($('#mt-saved')) $('#mt-saved').textContent = 'Pas enregistré'; toast(explain(x)); }
  });
}
const flushMontage = () => mtTimer ? saveNow(mt.id, mt.owner) : mtJob;
async function listMontages() {
  await flushMontage();
  let list;
  try { list = check(await db.from('montages').select('id,name,clips').order('updated_at', { ascending: false })); } catch (e) { toast(explain(e)); return; }
  const dlg = $('#dlg-more'), open = async row => { dlg.close(); try { await openMontage(row); } catch (e) { toast(explain(e)); } render(); };
  $('#more-title').textContent = 'Mes montages';
  $('#more-body').replaceChildren(el('button', { class: 'btn red wide', type: 'button', onclick: () => open(null) }, 'Nouveau montage'), ...list.map(m => el('div', { class: 'dev' },
    el('button', { class: 'link mt-open', type: 'button', 'aria-current': m.id === mt.id ? 'true' : null, onclick: () => open(m) }, m.name), el('small', {}, `${m.clips.length} morceau${m.clips.length > 1 ? 'x' : ''}`),
    el('button', { class: 'link danger', type: 'button', onclick: async () => {
      dlg.close();
      if (!await confirmBox('Supprimer ce montage ?', `« ${m.name} » sera effacé. Les sons déjà publiés restent en ligne.`, 'Oui, supprimer')) return;
      try { check(await db.from('montages').delete().eq('id', m.id)); if (m.id === mt.id) { await openMontage(null); render(); } toast('Montage supprimé.'); } catch (e) { toast(explain(e)); }
    } }, 'Supprimer'))));
  dlg.showModal();
}

/* ---------- Mode hasard (Premium et Extra) ----------
   La base tire au sort l'heure, le son et la personne, et ne les dit à personne d'avance. */
let parties = [];
const hz = { owner: null, friends: new Set(), source: 'site', min: 300, max: 600, secs: false, fx: new Set() };
const HZ_FX = [['speed', 'Vitesse'], ['pitch', 'Hauteur'], ['sat', 'Saturation'], ['vol', 'Volume']];
const myParty = () => parties.find(p => p.host === me?.id);
// En secondes jusqu'à une minute, ou quand les minutes ne tombent pas juste.
const inSecs = (a, b) => b <= 60 || a % 30 > 0 || b % 30 > 0;
const between = ({ min_s: a, max_s: b }) => {
  const secs = inSecs(a, b), show = s => num(secs ? s : s / 60, 1), unit = secs ? 'secondes' : b < 120 ? 'minute' : 'minutes';
  return a === b ? `environ toutes les ${show(a)} ${unit}` : `toutes les ${show(a)} à ${show(b)} ${unit}`;
};
async function loadParties() {
  const who = me, list = who ? check(await db.rpc('my_parties')) : [];
  if (who !== me) return;
  parties = list; paintAims();
  if (location.hash === '#/hasard') paintParty();
}
async function partyTick() {
  if (!me || !player || calm() || !parties.some(p => p.active && p.joined)) return;
  audio();
  if (ctx.state === 'running') check(await db.rpc('party_tick'));
}
// L'horloge tourne à part : dans un onglet caché, les minuteries normales sont trop ralenties.
try { new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 5000)']))).onmessage = () => partyTick().catch(console.error); }
catch { setInterval(() => partyTick().catch(console.error), 5000); }
setInterval(() => { if (me && location.hash === '#/hasard' && !document.hidden) loadParties().catch(console.error); }, 20000);
// Après un rechargement, le navigateur attend un geste avant de laisser jouer un son.
document.addEventListener('pointerdown', () => { if (me && parties.some(p => p.active && p.joined)) audio(); });
async function partyDo(run, done) {
  audio();
  try { check(await run()); await partyTick(); await loadParties(); if (done) toast(done); return true; } catch (e) { toast(explain(e)); loadParties().catch(console.error); return false; }
}
const stopParty = () => partyDo(() => db.rpc('party_stop'), 'Mode hasard arrêté.');
const joinParty = p => partyDo(() => db.rpc('party_join', { h: p.host, yes: true }), 'Tu joues. Garde le site ou l\'app ouvert.');
const leaveParty = p => partyDo(() => db.rpc('party_join', { h: p.host, yes: false }), p.joined ? 'Tu as quitté le mode hasard.' : 'Invitation refusée.');
function partyNotes() {
  const btn = (text, onclick) => el('button', { type: 'button', onclick }, text), see = () => el('a', { href: '#/hasard' }, 'Voir');
  return parties.filter(p => p.active).flatMap(p => p.host === me.id ? [el('span', {}, el('b', {}, 'Mode hasard'), ' activé.'), see(), btn('Arrêter', stopParty)]
    : p.joined ? [el('span', {}, el('b', {}, 'Mode hasard'), ` avec ${p.username}.`), btn('Quitter', () => leaveParty(p))]
      : [el('span', {}, el('b', {}, p.username), ` t'invite au mode hasard : un son peut jouer chez toi, ${between(p)}${p.fx.includes('vol') ? ", jusqu'à 3 fois plus fort" : ''}.`), btn('Rejoindre', () => joinParty(p)), btn('Refuser', () => leaveParty(p))]);
}
async function partyPage(stale) {
  if (!me) return main.replaceChildren(empty('Mode hasard', "Un son au hasard, à un moment au hasard, chez toi ou chez un ami. Crée un compte pour jouer.", 'Créer un compte', () => openAuth('signup')));
  await Promise.all([loadFriends(), loadParties()]);
  if (stale()) return;
  if (hz.owner !== me.id) {
    const p = myParty();
    Object.assign(hz, { owner: me.id, friends: new Set(p?.members.filter(m => m.id !== me.id).map(m => m.id)), source: p?.source || 'site', min: p?.min_s || 300, max: p?.max_s || 600, secs: !!p && inSecs(p.min_s, p.max_s), fx: new Set(p?.fx) });
  }
  main.replaceChildren(el('div', { class: 'bar' }, el('h1', {}, 'Mode hasard')), el('p', { class: 'hint' }, 'Un son au hasard, à un moment au hasard, chez toi ou chez un ami. Personne ne sait quand, quoi, ni sur qui.'), el('div', { class: 'outs', id: 'hz' }, el('section', { class: 'panel', id: 'hz-now' }), limits().chez ? partyForm() : ''));
  paintParty();
}
function paintParty() {
  const box = $('#hz-now');
  if (!box) return;
  const btn = (text, cls, onclick) => el('button', { class: 'btn wide ' + cls, type: 'button', onclick }, text), live = parties.filter(p => p.active);
  const who = p => p.members.map(m => el('div', { class: 'dev' }, nick(m), el('small', {}, m.here ? 'Prêt' : m.joined ? 'Pas connecté' : 'Invité')));
  box.replaceChildren(el('h2', {}, live.length ? 'En cours' : limits().chez ? 'Pas encore lancé' : 'Avec tes amis'),
    ...live.flatMap(p => [el('p', {}, p.host === me.id ? `Ta partie : un son ${between(p)}.` : `Partie de ${p.username} : un son ${between(p)}.`), ...who(p),
      ...(p.host === me.id ? [btn('Arrêter', 'ghost-dark', stopParty)] : p.joined ? [btn('Quitter', 'ghost-dark', () => leaveParty(p))] : [btn('Rejoindre', 'red', () => joinParty(p)), btn('Refuser', 'ghost-dark', () => leaveParty(p))])]),
    ...(live.length ? [el('small', {}, "Garde le site ou l'app ouvert : le son joue seulement chez les joueurs prêts, sur l'appareil coché dans l'onglet Sortie, sinon sur le plus utilisé.")]
      : limits().chez ? [el('p', {}, 'Règle la partie, puis lance-la. Tu peux jouer seul ou inviter des amis : chacun accepte avant de jouer.')]
        : [el('p', {}, 'Un ami en Premium ou Extra peut t\'inviter : tu joues gratuitement. Pour lancer tes propres parties, il te faut Premium.'), el('a', { class: 'btn red wide', href: '#/premium' }, 'Voir les formules')]));
  const go = $('#hz-go'); if (go) go.textContent = myParty()?.active ? 'Appliquer les changements' : 'Lancer le mode hasard';
}
function partyForm() {
  const form = el('form', { class: 'panel', id: 'hz-form' }), extra = me.plan === 'extra', list = realFriends();
  for (const id of [...hz.friends]) if (!list.some(f => f.id === id)) hz.friends.delete(id);
  if (!extra) hz.fx.clear();
  const check1 = (name, on, change, off) => el('label', { class: 'pill' }, el('input', { type: 'checkbox', checked: on ? '' : null, disabled: off ? '' : null, onchange: e => change(e.target.checked) }), name);
  const put = (set, k) => on => { on ? set.add(k) : set.delete(k); };
  // hz.min et hz.max sont en secondes ; l'affichage suit l'unité choisie.
  const box = key => el('input', { type: 'number', step: 'any', required: '', inputmode: 'decimal', oninput: e => { hz[key] = +e.target.value * (hz.secs ? 1 : 60); } });
  const low = box('min'), high = box('max'), unit = el('select', { 'aria-label': 'Unité', onchange: e => { hz.secs = e.target.value === 's'; showTime(); } }, el('option', { value: 's' }, 'secondes'), el('option', { value: 'm' }, 'minutes'));
  const showTime = () => {
    unit.value = hz.secs ? 's' : 'm';
    for (const [node, v] of [[low, hz.min], [high, hz.max]]) { node.min = hz.secs ? 30 : .5; node.max = hz.secs ? 10800 : 180; node.value = +(hz.secs ? v : v / 60).toFixed(2); }
  };
  const quick = [[30, 60, '30 s à 1 min'], [60, 180, '1 à 3 min'], [300, 600, '5 à 10 min'], [900, 1800, '15 à 30 min']], pick = el('select', { 'aria-label': 'Sons à utiliser', onchange: e => { hz.source = e.target.value; } },
    ...[['site', 'Tous les sons du site'], ['favoris', 'Mes favoris'], ['miens', 'Mes créations'], ...folders.map(f => ['dossier:' + f.id, 'Dossier : ' + f.name])].map(([v, t]) => el('option', { value: v, selected: hz.source === v ? '' : null }, t)));
  hz.source = pick.value;
  const range = el('div', { class: 'hz-time' }, el('label', {}, 'Entre', low), el('label', {}, 'et', high), el('label', {}, 'Unité', unit));
  showTime();
  form.append(el('h2', {}, 'Ta partie'),
    el('h3', {}, 'Qui joue ?'), el('div', { class: 'pills' }, check1('Toi', true, () => {}, true), ...list.map(f => check1(f.username, hz.friends.has(f.id), put(hz.friends, f.id)))),
    list.length ? '' : el('small', {}, "Tu peux jouer seul. Ajoute des amis pour les inviter."),
    el('h3', {}, 'Quels sons ?'), pick,
    el('h3', {}, 'Tous les combien ?'), el('div', { class: 'chips' }, ...quick.map(([a, b, name]) => el('button', { type: 'button', onclick: () => { Object.assign(hz, { min: a, max: b, secs: b <= 60 }); showTime(); } }, name))), range,
    el('h3', {}, 'Effets au hasard'), el('div', { class: 'pills' }, ...HZ_FX.map(([k, name]) => check1(name, hz.fx.has(k), put(hz.fx, k), !extra))),
    el('small', {}, extra ? 'Coche ce qui doit changer à chaque son. Le volume va de 80 à 300 %.' : 'Avec Extra, chaque son peut avoir une vitesse, une hauteur, une saturation et un volume au hasard.'),
    el('p', { class: 'error', role: 'alert' }), el('button', { class: 'btn red wide', id: 'hz-go' }));
  onSubmit(form, async () => {
    if (hz.max < hz.min) [hz.min, hz.max] = [hz.max, hz.min];
    const alone = !hz.friends.size, on = myParty()?.active;
    audio();
    check(await db.rpc('party_start', { src: hz.source, min_s: Math.round(hz.min), max_s: Math.round(hz.max), effects: [...hz.fx], friends: [...hz.friends] }));
    showTime();
    await loadParties(); await partyTick(); await loadParties();
    toast(on ? 'Partie mise à jour.' : alone ? "C'est parti. Garde le site ou l'app ouvert." : "C'est parti ! Tes amis ont reçu ton invitation.");
  });
  return form;
}
