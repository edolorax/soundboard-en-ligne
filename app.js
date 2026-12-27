'use strict';
// Clé publique : elle est faite pour être visible. La sécurité est dans les règles de la base.
const db = supabase.createClient('https://pxjilinacxctuqxprtzv.supabase.co', 'sb_publishable_GlyebdDIpL6--F4wZXYrAg_3_82eARV');
const MAX = 5, RATE = 44100, PAGE = 48;
const COLORS = ['rouge', 'orange', 'jaune', 'brique', 'corail', 'creme'];
const COLS = 'id,user_id,title,color,audio_path,image_path,duration_ms,is_public,score,created_at,author:profiles!sounds_user_id_fkey(username)';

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
  more: 'M5 12h.01M12 12h.01M19 12h.01',
};
function icon(name, label, onclick, pressed) {
  const b = el('button', { class: 'ico', type: 'button', 'aria-label': label, title: label, onclick, 'aria-pressed': pressed === undefined ? null : String(pressed) });
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
  return b;
}
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 4000);
}
const check = r => { if (r.error) throw r.error; return r.data; };
function explain(e) {
  const m = String(e?.message || e);
  if (/invalid login/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/not confirmed/i.test(m)) return "Confirme d'abord ton adresse avec le lien reçu par e-mail.";
  if (/already registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail.';
  if (/saving new user/i.test(m)) return 'Ce pseudo est déjà pris.';
  if (/rate limit|security purposes/i.test(m)) return "Trop d'e-mails demandés. Réessaie un peu plus tard.";
  if (/password/i.test(m)) return 'Mot de passe refusé : choisis-en un autre, de 8 caractères minimum.';
  if (/fetch|network/i.test(m)) return 'Connexion impossible. Vérifie ton réseau et réessaie.';
  return e?.friendly ? m : "Ça n'a pas marché. Réessaie dans un instant.";
}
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
function load(s) {
  if (!buffers.has(s.id)) {
    const p = (async () => {
      let data;
      if (s.is_public) {
        const r = await fetch(db.storage.from('sounds-public').getPublicUrl(s.audio_path).data.publicUrl);
        if (!r.ok) throw new Error('fetch');
        data = await r.arrayBuffer();
      } else data = await check(await db.storage.from('sounds-private').download(s.audio_path)).arrayBuffer();
      return audio().decodeAudioData(data);
    })();
    p.catch(() => buffers.delete(s.id));
    buffers.set(s.id, p);
  }
  return buffers.get(s.id);
}
const padsOf = id => $$(`.pad[data-id="${id}"]`);
function stop(id) {
  const src = playing.get(id);
  if (src) { src.onended = null; src.stop(); playing.delete(id); }
  padsOf(id).forEach(p => p.classList.remove('playing'));
}
// Un clic = une lecture. Le même son se coupe et repart, les autres continuent.
async function play(s) {
  audio();
  stop(s.id);
  const turn = (asked.get(s.id) || 0) + 1;
  asked.set(s.id, turn);
  padsOf(s.id).forEach(p => p.classList.add('loading'));
  try {
    const buf = await load(s);
    if (asked.get(s.id) !== turn) return;
    startBuffer(s.id, buf, 0);
  } catch { toast("Ce son n'a pas pu être chargé."); }
  finally { padsOf(s.id).forEach(p => p.classList.remove('loading')); }
}
function startBuffer(id, buf, from) {
  stop(id);
  const src = audio().createBufferSource();
  src.buffer = buf; src.connect(ctx.destination);
  src.onended = () => stop(id);
  src.start(0, from, MAX);
  playing.set(id, src);
  padsOf(id).forEach(p => {
    void p.offsetWidth; // relance l'animation depuis le début
    p.style.setProperty('--dur', Math.min(MAX, buf.duration - from) + 's');
    p.classList.add('playing');
  });
}

/* ---------- Compte ---------- */
let me = null, votes = new Map(), favs = new Set(), folders = [], inFolder = new Set(), admin = false;
const fkey = (f, s) => f + '/' + s;
async function loadMe(user) {
  me = null; votes = new Map(); favs = new Set(); folders = []; inFolder = new Set(); admin = false;
  if (user) {
    const [p, v, f, d, c, ad] = (await Promise.all([
      db.from('profiles').select('username').eq('id', user.id).maybeSingle(),
      db.from('votes').select('sound_id,value'),
      db.from('favorites').select('sound_id'),
      db.from('folders').select('id,name,color,image_path').order('created_at'),
      db.from('folder_sounds').select('folder_id,sound_id'),
      db.from('admins').select('user_id'),
    ])).map(check);
    if (!p) { await db.auth.signOut(); return; }
    me = { id: user.id, username: p.username };
    votes = new Map(v.map(x => [x.sound_id, x.value]));
    favs = new Set(f.map(x => x.sound_id));
    folders = d; admin = ad.length > 0;
    inFolder = new Set(c.map(x => fkey(x.folder_id, x.sound_id)));
  }
  $('#account').textContent = me ? me.username : 'Connexion';
  $('[data-nav=signalements]').hidden = !admin;
}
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

function fillPad(pad, { color, text, img }) {
  COLORS.forEach(c => pad.classList.toggle('c-' + c, c === color));
  pad.classList.toggle('has-img', !!img);
  pad.replaceChildren(...[
    img && el('img', { src: img, alt: '', loading: 'lazy', draggable: 'false' }),
    el('b', { class: text.length > 14 || text.split(/\s/).some(w => w.length > 9) ? 'long' : '' }, text), el('i'),
  ].filter(Boolean));
  return pad;
}
function soundCard(s) {
  const pad = fillPad(el('button', { class: 'pad', type: 'button', 'data-id': s.id, onclick: () => play(s), onpointerenter: () => ctx && load(s).catch(() => {}) }), { color: s.color, text: s.title, img: imageOf(s) });
  if (playing.has(s.id)) pad.classList.add('playing');
  const up = icon('up', 'Pour', () => vote(1), votes.get(s.id) === 1);
  const down = icon('down', 'Contre', () => vote(-1), votes.get(s.id) === -1);
  const score = el('output', { 'aria-label': 'Score' }, String(s.score));
  const star = icon('star', 'Favori', fav, favs.has(s.id));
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
    } catch (e) { show(old); score.textContent = s.score; toast(explain(e)); }
    busy = false;
  }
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
  return el('article', { class: 'card' }, pad,
    el('p', { class: 'who' }, s.is_public ? 'par ' + (s.author?.username || '?') : 'Privé'),
    el('div', { class: 'acts' },
      el('div', { class: 'votes' }, ...(s.is_public ? [up, score, down] : [])),
      el('div', { class: 'votes' }, star, icon('more', "Plus d'options", () => openMore(s)))));
}
const empty = (title, text, label, onclick) => el('div', { class: 'empty' }, el('h2', {}, title), el('p', {}, text), label && el('button', { class: 'btn red', type: 'button', onclick }, label));
const tabs = (items, cur, pick) => el('div', { class: 'tabs' }, ...items.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: () => pick(k) }, t)));

let sort = 'top', query = '', tab = 'tout', run = 0;
async function render() {
  const mine = ++run, [, page, id] = location.hash.split('/');
  const text = page && $('#page-' + CSS.escape(page));
  const cur = page === 'liste' || page === 'dossier' ? 'liste' : page === 'signalements' && admin ? page : text ? 'texte' : 'accueil';
  $$('[data-nav]').forEach(a => a.dataset.nav === cur ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const stale = () => mine !== run;
  try {
    if (text) { main.replaceChildren(text.content.cloneNode(true)); scrollTo(0, 0); }
    else if (cur === 'signalements') await reportsPage(stale);
    else if (cur === 'accueil') await home(stale);
    else if (!me) main.replaceChildren(empty('Ta liste à toi', 'Crée un compte pour garder tes sons préférés, ajouter les tiens et les ranger dans des dossiers.', 'Créer un compte', () => openAuth('signup')));
    else if (page === 'dossier') await folderPage(id, stale);
    else await listPage(stale);
  } catch (e) {
    console.error(e);
    if (!stale()) main.replaceChildren(empty('Impossible de charger les sons', explain(e), 'Réessayer', render));
  }
}
let searchTimer;
async function home(stale) {
  let grid = $('#home-grid');
  if (!grid) {
    grid = el('div', { class: 'grid', id: 'home-grid' });
    main.replaceChildren(el('div', { class: 'bar' }, el('h1', {}, 'Tous les sons'), el('span', { id: 'sort' }),
      el('input', { class: 'search', type: 'search', placeholder: 'Chercher un son', 'aria-label': 'Chercher un son', value: query,
        oninput: e => { query = e.target.value.trim(); clearTimeout(searchTimer); searchTimer = setTimeout(render, 250); } })), grid);
  }
  $('#sort').replaceChildren(tabs([['top', 'Les mieux votés'], ['new', 'Nouveaux']], sort, k => { sort = k; render(); }));
  const fetchPage = async from => {
    let q = db.from('sounds').select(COLS).eq('is_public', true);
    if (query) q = q.ilike('title', '%' + query.replace(/[\\%_]/g, '\\$&') + '%');
    if (sort === 'top') q = q.order('score', { ascending: false });
    return check(await q.order('created_at', { ascending: false }).order('id').range(from, from + PAGE - 1));
  };
  const seen = new Set();
  const cards = list => list.filter(s => !seen.has(s.id) && seen.add(s.id)).map(soundCard);
  const first = await fetchPage(0);
  if (stale()) return;
  $$('.more, .empty', main).forEach(n => n.remove());
  grid.replaceChildren(...cards(first));
  if (!first.length) main.append(query ? empty('Aucun son trouvé', 'Essaie un autre mot.') : empty('Aucun son pour le moment', 'Publie le premier : 5 secondes maximum.', 'Ajouter un son', openSound));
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
async function listPage(stale) {
  const [own, fav] = (await Promise.all([
    db.from('sounds').select(COLS).eq('user_id', me.id).order('created_at', { ascending: false }),
    db.from('favorites').select(`created_at,sounds(${COLS})`).order('created_at', { ascending: false }),
  ])).map(check);
  const favSounds = fav.map(f => f.sounds).filter(Boolean);
  const all = [...new Map([...own, ...favSounds].map(s => [s.id, s])).values()];
  await Promise.all([signImages(all), signImages(folders)]);
  if (stale()) return;
  const shown = { tout: all, favoris: favSounds, miens: own }[tab];
  main.replaceChildren(
    el('div', { class: 'bar' }, el('h1', {}, 'Ma liste'),
      tabs([['tout', 'Tout'], ['favoris', 'Favoris'], ['miens', 'Mes sons']], tab, k => { tab = k; render(); }),
      el('button', { class: 'btn red', type: 'button', onclick: () => openFolder() }, 'Nouveau dossier')),
    tab === 'tout' && folders.length ? el('div', { class: 'grid' }, ...folders.map(f =>
      fillPad(el('button', { class: 'pad folder', type: 'button', onclick: () => { location.hash = '#/dossier/' + f.id; } }), { color: f.color, text: f.name, img: imageOf(f) }))) : '',
    shown.length ? el('div', { class: 'grid' }, ...shown.map(soundCard))
      : tab === 'favoris' ? empty('Pas encore de favori', "Clique sur l'étoile d'un son pour le retrouver ici.", 'Voir les sons', () => { location.hash = '#/'; })
      : empty('Rien ici pour le moment', "Ajoute un son à toi, ou mets en favori ceux de l'accueil.", 'Ajouter un son', openSound));
}
async function folderPage(id, stale) {
  const f = folders.find(x => x.id === id);
  if (!f) { location.hash = '#/liste'; return; }
  const list = check(await db.from('folder_sounds').select(`created_at,sounds(${COLS})`).eq('folder_id', id).order('created_at')).map(x => x.sounds).filter(Boolean);
  await signImages(list);
  if (stale()) return;
  main.replaceChildren(
    el('div', { class: 'bar' }, el('h1', {}, f.name),
      el('button', { class: 'btn ghost-dark', type: 'button', onclick: () => { location.hash = '#/liste'; } }, 'Retour à ma liste'),
      el('button', { class: 'btn ghost-dark', type: 'button', onclick: async () => {
        if (!confirm(`Supprimer le dossier « ${f.name} » ? Les sons qu'il contient ne seront pas supprimés.`)) return;
        try {
          check(await db.from('folders').delete().eq('id', id));
          if (f.image_path) await db.storage.from('images-private').remove([f.image_path]);
          folders = folders.filter(x => x.id !== id); location.hash = '#/liste'; toast('Dossier supprimé.');
        } catch (e) { toast(explain(e)); }
      } }, 'Supprimer le dossier')),
    list.length ? el('div', { class: 'grid' }, ...list.map(soundCard))
      : empty('Ce dossier est vide', "Sous chaque son, clique sur les trois points pour le ranger ici.", 'Voir ma liste', () => { location.hash = '#/liste'; }));
}

/* ---------- Ranger / supprimer ---------- */
function openMore(s) {
  if (needAccount()) return;
  $('#more-title').textContent = s.title;
  const body = $('#more-body');
  body.replaceChildren(
    me.id === s.user_id ? el('button', { class: 'btn yellow wide edit', type: 'button', onclick: () => { $('#dlg-more').close(); editSound(s); } }, 'Modifier ce son') : '',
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
    folders.length ? '' : el('p', {}, "Tu n'as pas encore de dossier."),
    el('button', { class: 'btn red wide', type: 'button', onclick: () => { $('#dlg-more').close(); openFolder(s); } }, 'Nouveau dossier'),
    me.id !== s.user_id && s.is_public ? el('button', { class: 'link', type: 'button', onclick: () => { $('#dlg-more').close(); openReport(s); } }, 'Signaler ce son') : '',
    me.id === s.user_id || (admin && s.is_public) ? el('button', { class: 'link danger', type: 'button', onclick: async () => {
      if (await removeSound(s)) { $('#dlg-more').close(); render(); }
    } }, 'Supprimer ce son') : '');
  $('#dlg-more').showModal();
}

async function removeSound(s) {
  if (!confirm(`Supprimer « ${s.title} » définitivement ?`)) return false;
  try {
    const kind = s.is_public ? 'public' : 'private';
    check(await db.storage.from('sounds-' + kind).remove([s.audio_path]));
    if (s.image_path) check(await db.storage.from('images-' + kind).remove([s.image_path]));
    check(await db.from('sounds').delete().eq('id', s.id));
    stop(s.id); toast('Son supprimé.'); return true;
  } catch (e) { toast(explain(e)); return false; }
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
async function reportsPage(stale) {
  const rows = check(await db.from('reports').select(`reason,sounds(${COLS})`).order('created_at', { ascending: false }));
  if (stale()) return;
  const groups = new Map();
  for (const r of rows) if (r.sounds) {
    const g = groups.get(r.sounds.id) || groups.set(r.sounds.id, { s: r.sounds, n: 0, why: new Map() }).get(r.sounds.id);
    g.n++; g.why.set(r.reason, (g.why.get(r.reason) || 0) + 1);
  }
  const list = [...groups.values()].sort((x, y) => y.n - x.n);
  main.replaceChildren(el('div', { class: 'bar' }, el('h1', {}, 'Signalements')),
    list.length ? el('div', { class: 'grid' }, ...list.map(({ s, why }) => {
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
async function squareImage(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw oops("Cette image n'est pas lisible. Essaie en JPG ou PNG."); }
  const n = Math.min(bmp.width, bmp.height), c = el('canvas', { width: 480, height: 480 }), g = c.getContext('2d');
  g.fillStyle = '#fff4d9'; g.fillRect(0, 0, 480, 480);
  g.drawImage(bmp, (bmp.width - n) / 2, (bmp.height - n) / 2, n, n, 0, 0, 480, 480);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', .82));
}
async function cutWav(buf, start) {
  const frames = Math.max(1, Math.floor(Math.min(MAX, buf.duration - start) * RATE));
  const off = new OfflineAudioContext(1, frames, RATE), src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start(0, start);
  const pcm = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + frames * 2));
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + frames * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, frames * 2, true);
  for (let i = 0; i < frames; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return { blob: new Blob([v.buffer], { type: 'audio/wav' }), ms: Math.max(1, Math.round(frames / RATE * 1000)) };
}
function setupEditor(form, cls, fallback) {
  $('.colors', form).append(el('div', {}, ...COLORS.map((c, i) => el('label', {},
    el('input', { type: 'radio', name: 'color', value: c, checked: i ? null : '', 'aria-label': c }), el('span', { class: 'c-' + c })))));
  const pad = $('.preview', form).appendChild(el('div', { class: 'pad ' + cls }));
  const drop = $('.drop-img', form);
  let img = null, blob = null, turn = 0, changed = false;
  const paint = () => { drop.hidden = !img; fillPad(pad, { color: form.color.value, text: form.title.value.trim() || fallback, img }); };
  form.addEventListener('input', paint);
  drop.addEventListener('click', () => { turn++; form.image.value = ''; img = blob = null; changed = true; paint(); });
  form.image.addEventListener('change', async () => {
    const t = ++turn, file = form.image.files[0];
    $('.error', form).textContent = '';
    if (!file) return;
    try {
      const b = await squareImage(file);
      if (t !== turn) return;
      blob = b; img = URL.createObjectURL(b); changed = true;
    } catch (e) { form.image.value = ''; $('.error', form).textContent = explain(e); }
    paint();
  });
  return {
    reset(item) {
      form.reset(); turn++; blob = null; changed = false; img = item ? imageOf(item) : null;
      if (item) { form.title.value = item.title; form.color.value = item.color; }
      $('.error', form).textContent = ''; paint();
    },
    image: () => blob, changed: () => changed,
  };
}
const soundEd = setupEditor($('#sound-form'), '', 'Ton texte');
const folderEd = setupEditor($('#folder-form'), 'folder', 'Mon dossier');

/* Extrait : la barre avance vite, l'onde et les boutons règlent au centième. */
let source = null, newAudio = false, audioTurn = 0, editing = null, playedAt = 0;
const sf = $('#sound-form'), wave = $('#wave'), VIEW = 7, LEAD = 1;
const fr = n => n.toFixed(2).replace('.', ',');
const startAt = () => +sf.start.value;
function setSource(buf) {
  source = buf;
  $('#trim').hidden = !buf;
  if (!buf) return;
  sf.start.max = sf.exact.max = Math.max(0, Math.floor((buf.duration - .1) * 100) / 100);
  setStart(0);
}
function setStart(v) {
  sf.start.value = Math.min(+sf.start.max, Math.max(0, v || 0));
  sf.exact.value = startAt().toFixed(2);
  showStart();
}
function showStart() {
  const end = Math.min(source.duration, startAt() + MAX);
  $('#trim-out').textContent = `Extrait : de ${fr(startAt())} s à ${fr(end)} s (${fr(end - startAt())} s)`;
  drawWave();
}
let frame = 0;
function drawWave() { frame ||= requestAnimationFrame(() => { frame = 0; paintWave(); }); }
function paintWave() {
  const w = wave.clientWidth, h = 88, dpr = devicePixelRatio || 1;
  if (!source || !w) return;
  wave.width = w * dpr; wave.height = h * dpr;
  const g = wave.getContext('2d'), data = source.getChannelData(0), rate = source.sampleRate;
  const from = startAt() - LEAD, x = t => (t - from) / VIEW * w, end = Math.min(source.duration, startAt() + MAX);
  g.scale(dpr, dpr);
  g.fillStyle = '#fff'; g.fillRect(x(startAt()), 0, x(end) - x(startAt()), h);
  for (let px = 0; px < w; px += 3) {
    const t = from + px / w * VIEW, a = Math.floor(t * rate), b = Math.floor((t + 3 / w * VIEW) * rate);
    if (a < 0 || a >= data.length) continue;
    let peak = 0;
    for (let i = a, step = Math.max(1, (b - a) >> 7); i < b && i < data.length; i += step) peak = Math.max(peak, Math.abs(data[i]));
    const bar = Math.max(2, Math.min(1, peak) * (h - 12));
    g.fillStyle = t >= startAt() - .001 && t < end ? '#d92316' : '#cf9a45';
    g.fillRect(px, (h - bar) / 2, 2, bar);
  }
  g.fillStyle = '#3a0b06'; g.fillRect(x(startAt()) - 1, 0, 2, h);
  if (playing.has('preview')) {
    const t = playedAt + ctx.currentTime;
    if (t < end) g.fillRect(x(t), 0, 2, h);
    drawWave();
  }
}
function preview() {
  if (!source) return;
  startBuffer('preview', source, startAt());
  playedAt = startAt() - ctx.currentTime;
  drawWave();
}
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
sf.start.addEventListener('input', () => { stop('preview'); setStart(startAt()); });
sf.start.addEventListener('change', preview);
sf.exact.addEventListener('input', () => { stop('preview'); sf.start.value = Math.min(+sf.start.max, Math.max(0, +sf.exact.value || 0)); showStart(); });
sf.exact.addEventListener('change', () => { setStart(startAt()); preview(); });
sf.exact.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); setStart(startAt()); preview(); } });
$$('[data-step]').forEach(b => b.addEventListener('click', () => { setStart(Math.round((startAt() + +b.dataset.step) * 100) / 100); preview(); }));
$('#listen').addEventListener('click', preview);
let drag = null;
wave.addEventListener('pointerdown', e => { if (source) { wave.setPointerCapture(e.pointerId); stop('preview'); drag = { x: e.clientX, at: startAt() }; } });
wave.addEventListener('pointermove', e => { if (drag) setStart(drag.at - (e.clientX - drag.x) / wave.clientWidth * VIEW); });
wave.addEventListener('pointerup', () => { if (drag) { drag = null; preview(); } });
wave.addEventListener('pointercancel', () => { drag = null; });
addEventListener('resize', () => source && drawWave());
$('#dlg-sound').addEventListener('close', () => { audioTurn++; stop('preview'); });

async function upload(bucket, ext, blob) {
  const path = `${me.id}/${crypto.randomUUID()}.${ext}`;
  check(await db.storage.from(bucket).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' }));
  return path;
}
const removeFiles = (bucket, paths) => paths.length ? db.storage.from(bucket).remove(paths) : null;
async function copyFile(from, to, path, ext, type) {
  const old = check(await db.storage.from(from).download(path));
  return upload(to, ext, new Blob([old], { type }));
}
onSubmit(sf, async f => {
  const old = editing, title = f.title.value.trim();
  if (!source && (!old || newAudio)) throw oops('Attends que le fichier audio soit chargé.');
  if (!title) throw oops('Écris un texte pour le bouton.');
  const is_public = f.vis.value === 'public', kind = is_public ? 'public' : 'private';
  const oldKind = old && (old.is_public ? 'public' : 'private'), moved = old && old.is_public !== is_public;
  const row = { title, color: f.color.value, is_public }, added = { sounds: [], images: [] };
  try {
    if (!old || newAudio || (source && startAt() > 0)) {
      const { blob, ms } = await cutWav(source, startAt());
      added.sounds.push(row.audio_path = await upload('sounds-' + kind, 'wav', blob));
      row.duration_ms = ms;
    } else if (moved) added.sounds.push(row.audio_path = await copyFile('sounds-' + oldKind, 'sounds-' + kind, old.audio_path, 'wav', 'audio/wav'));
    if (soundEd.image()) added.images.push(row.image_path = await upload('images-' + kind, 'jpg', soundEd.image()));
    else if (soundEd.changed()) row.image_path = null;
    else if (moved && old.image_path) added.images.push(row.image_path = await copyFile('images-' + oldKind, 'images-' + kind, old.image_path, 'jpg', 'image/jpeg'));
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
  if (is_public) sort = 'new'; else tab = 'tout';
  const to = is_public ? '#/' : '#/liste';
  if (location.hash === to) render(); else location.hash = to;
});

let folderFor = null;
function openFolder(s = null) { if (needAccount()) return; folderFor = s; folderEd.reset(); $('#dlg-folder').showModal(); }
onSubmit($('#folder-form'), async f => {
  if (!f.title.value.trim()) throw oops('Donne un nom au dossier.');
  const image_path = folderEd.image() ? await upload('images-private', 'jpg', folderEd.image()) : null;
  let row;
  try { row = check(await db.from('folders').insert({ name: f.title.value.trim(), color: f.color.value, image_path }).select('id,name,color,image_path').single()); }
  catch (e) { if (image_path) await db.storage.from('images-private').remove([image_path]); throw e; }
  folders.push(row); $('#dlg-folder').close();
  if (folderFor) {
    check(await db.from('folder_sounds').insert({ folder_id: row.id, sound_id: folderFor.id }));
    inFolder.add(fkey(row.id, folderFor.id)); toast('Son rangé dans « ' + row.name + ' ».');
  } else toast('Dossier créé.');
  render();
});

/* ---------- Démarrage ---------- */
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
  $('#more-body').replaceChildren(el('button', { class: 'btn red wide', type: 'button', onclick: async () => { $('#dlg-more').close(); await db.auth.signOut({ scope: 'local' }); location.hash = '#/'; toast('Tu es déconnecté.'); } }, 'Me déconnecter'),
    el('button', { class: 'link danger', type: 'button', onclick: () => { $('#dlg-more').close(); $('#delete-form').reset(); $('#delete-form .error').textContent = ''; $('#dlg-delete').showModal(); } }, 'Supprimer mon compte'));
  $('#dlg-more').showModal();
});
if (/error_description=/.test(location.hash)) { toast('Ce lien a expiré ou a déjà servi. Demandes-en un nouveau.'); history.replaceState(null, '', location.pathname); }
addEventListener('hashchange', () => { $$('dialog[open]').forEach(d => (d.id === 'dlg-auth' && authMode === 'reset') || d.close()); render(); });
let known;
db.auth.onAuthStateChange((event, session) => setTimeout(async () => {
  if (event === 'PASSWORD_RECOVERY') openAuth('reset');
  const uid = session?.user.id || null;
  if (uid === known) return;
  known = uid;
  try { await loadMe(session?.user); } catch (e) { known = undefined; toast(explain(e)); }
  render();
}));
