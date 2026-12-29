// @ts-nocheck
// Abonnements Premium et Extra, payés avec Stripe.
// Cette fonction vérifie elle-même qui l'appelle : le site avec la connexion de l'utilisateur, Stripe avec sa signature.
// La formule n'est jamais décidée par le site : elle est toujours relue chez Stripe.
const SITE = 'https://edolorax.github.io/soundboard-en-ligne/';
const ORIGINS = ['https://edolorax.github.io', 'http://localhost:8123'];
const PRICES = { premium: ['Premium', 299], extra: ['Extra', 999] };
const RANK = { gratuit: 0, premium: 1, extra: 2 };
const EVENTS = ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'customer.subscription.paused', 'customer.subscription.resumed',
  'charge.dispute.created', 'charge.refunded', 'radar.early_fraud_warning.created'];
const env = name => Deno.env.get(name) || '';
const KEY = () => env('STRIPE_SECRET_KEY').trim();
const isLive = () => /^(sk|rk)_live_/.test(KEY());
const DB_KEY = () => env('SUPABASE_SERVICE_ROLE_KEY') || Object.values(JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'))[0];
const HOOK = () => env('SUPABASE_URL') + '/functions/v1/abonnement';
class Refus extends Error {}

/* ---------- Base ---------- */
async function rpc(name, args) {
  const r = await fetch(env('SUPABASE_URL') + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: DB_KEY(), Authorization: 'Bearer ' + DB_KEY(), 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const text = await r.text();
  if (!r.ok) throw new Error('base ' + name + ' ' + r.status + ' ' + text.slice(0, 200));
  return text ? JSON.parse(text) : null;
}
async function whoIs(req) {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer ey/.test(auth)) return null;
  const r = await fetch(env('SUPABASE_URL') + '/auth/v1/user', { headers: { apikey: DB_KEY(), Authorization: auth } });
  return r.ok ? r.json() : null;
}

/* ---------- Stripe ---------- */
const flat = (o, prefix = '', out = []) => {
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    const name = prefix ? `${prefix}[${k}]` : k;
    typeof v === 'object' ? flat(v, name, out) : out.push([name, String(v)]);
  }
  return out;
};
async function stripe(method, path, body, once) {
  const data = body ? new URLSearchParams(flat(body)).toString() : '';
  const r = await fetch('https://api.stripe.com/v1/' + path + (method === 'GET' && data ? '?' + data : ''), {
    method, body: method === 'GET' ? undefined : data,
    headers: { Authorization: 'Bearer ' + KEY(), 'Stripe-Version': '2026-09-30.endive', 'Content-Type': 'application/x-www-form-urlencoded', ...(once ? { 'Idempotency-Key': once } : {}) },
  });
  const json = await r.json();
  if (!r.ok) throw Object.assign(new Error('stripe ' + path + ' ' + r.status + ' ' + (json.error?.message || '')), { code: json.error?.code });
  return json;
}
// Au premier appel, crée chez Stripe les produits, les prix, l'espace client et l'adresse de retour.
async function setup() {
  const saved = await rpc('billing_config', { is_live: isLive() });
  if (saved?.ready) return saved;
  const c = { ready: true, prices: {}, products: {} };
  const found = (await stripe('GET', 'prices', { lookup_keys: ['sb_premium_mois', 'sb_extra_mois'], active: true })).data;
  for (const [plan, [name, amount]] of Object.entries(PRICES)) {
    let p = found.find(x => x.lookup_key === `sb_${plan}_mois` && x.unit_amount === amount && x.currency === 'eur');
    p ||= await stripe('POST', 'prices', { currency: 'eur', unit_amount: amount, recurring: { interval: 'month' }, lookup_key: `sb_${plan}_mois`, transfer_lookup_key: true, tax_behavior: 'inclusive',
      metadata: { plan }, product_data: { name: 'Soundboard En Ligne ' + name, tax_code: 'txcd_10103000' } });
    c.prices[plan] = p.id; c.products[plan] = typeof p.product === 'string' ? p.product : p.product.id;
  }
  const portals = (await stripe('GET', 'billing_portal/configurations', { active: true, limit: 100 })).data;
  c.portal = (portals.find(p => p.metadata?.app === 'soundboard') || await stripe('POST', 'billing_portal/configurations', { metadata: { app: 'soundboard' }, business_profile: { headline: 'Ton abonnement Soundboard En Ligne' }, default_return_url: SITE + '#/premium', features: {
    invoice_history: { enabled: true }, payment_method_update: { enabled: true }, subscription_cancel: { enabled: true, mode: 'at_period_end' },
    // Monter de formule : tout de suite, au prorata. Descendre : à la fin du mois déjà payé.
    subscription_update: { enabled: true, default_allowed_updates: ['price'], proration_behavior: 'always_invoice', schedule_at_period_end: { conditions: [{ type: 'decreasing_item_amount' }] },
      products: Object.keys(PRICES).map(plan => ({ product: c.products[plan], prices: [c.prices[plan]] })) },
  } })).id;
  // L'adresse qui reçoit les nouvelles de Stripe. Sa signature n'est donnée qu'à la création : on repart de zéro si besoin.
  for (const old of (await stripe('GET', 'webhook_endpoints', { limit: 100 })).data) if (old.url === HOOK()) await stripe('DELETE', 'webhook_endpoints/' + old.id);
  c.hook = (await stripe('POST', 'webhook_endpoints', { url: HOOK(), enabled_events: EVENTS, description: 'Soundboard En Ligne : formules' })).secret;
  return rpc('billing_config', { is_live: isLive(), new_data: c });
}
// Relit les abonnements d'un client chez Stripe et range la formule payée.
async function sync(customer) {
  const all = (await stripe('GET', 'subscriptions', { customer, status: 'all', limit: 20 })).data;
  const planOf = s => { const p = s.items.data[0]?.price; return p?.metadata?.plan || p?.lookup_key?.split('_')[1] || 'gratuit'; };
  // En cas d'échec de paiement, Stripe réessaie quelques jours : la formule reste active pendant ce temps.
  const good = all.filter(s => ['active', 'trialing', 'past_due'].includes(s.status)).sort((a, b) => RANK[planOf(b)] - RANK[planOf(a)]);
  const s = good[0], ends = s && (s.items.data[0].current_period_end || s.current_period_end), last = all[0];
  const args = { cus: customer, sub: (s || last)?.id || null, new_plan: s ? planOf(s) : 'gratuit', new_status: (s || last)?.status || null,
    ends: ends ? new Date((s.cancel_at || ends) * 1000).toISOString() : null, stops: !!s && (s.cancel_at_period_end || !!s.cancel_at) };
  // Un abonnement jamais payé ne compte pas.
  if (!s && all.every(x => x.status.startsWith('incomplete'))) args.sub = null;
  await rpc('billing_save', args);
  return s;
}
async function signed(text, header, secret) {
  const parts = header.split(',').map(x => x.split('=')), t = parts.find(([k]) => k === 't')?.[1];
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  for (const [k, v] of parts) {
    if (k !== 'v1' || !/^[0-9a-f]{64}$/.test(v)) continue;
    if (await crypto.subtle.verify('HMAC', key, Uint8Array.from(v.match(/../g), h => parseInt(h, 16)), new TextEncoder().encode(t + '.' + text))) return true;
  }
  return false;
}
// Paiement contesté, signalé comme frauduleux ou remboursé en entier : l'abonnement s'arrête tout de suite, plus rien n'est prélevé.
async function fraud(type, o) {
  const refund = type === 'charge.refunded';
  if (refund && !o.refunded) return; // remboursement partiel : rien ne change
  const intent = o.payment_intent || (o.charge && (await stripe('GET', 'charges/' + o.charge)).payment_intent);
  if (!intent) return;
  const paid = (await stripe('GET', 'invoice_payments', { payment: { type: 'payment_intent', payment_intent: intent }, status: 'paid', expand: ['data.invoice'], limit: 100 })).data;
  for (const { invoice } of paid) {
    const id = invoice.parent?.subscription_details?.subscription;
    if (!id) continue;
    const s = await stripe('GET', 'subscriptions/' + id);
    // Rembourser un ancien mois ne coupe pas l'abonnement en cours.
    if (!['canceled', 'incomplete_expired'].includes(s.status) && !(refund && s.latest_invoice !== invoice.id)) await stripe('DELETE', 'subscriptions/' + id);
    await sync(invoice.customer);
  }
}
async function webhook(req) {
  const text = await req.text(), config = await rpc('billing_config', { is_live: isLive() });
  if (!config?.hook || !await signed(text, req.headers.get('stripe-signature'), config.hook)) return new Response('signature', { status: 400 });
  const event = JSON.parse(text), object = event.data?.object || {};
  if (/^(charge|radar)\./.test(event.type)) await fraud(event.type, object);
  else if (typeof object.customer === 'string') await sync(object.customer);
  return new Response('ok');
}

/* ---------- Demandes du site ---------- */
const view = b => b?.subscription && ['active', 'trialing', 'past_due'].includes(b.status) ? { plan: b.plan, status: b.status, until: b.period_end, cancels: b.cancels } : null;
async function act(req, { action, plan }) {
  if (!KEY()) return { mode: 'off', can: false };
  const live = isLive(), user = await whoIs(req), mode = live ? 'live' : 'test';
  const get = () => rpc('billing_get', { uid: user.id, is_live: live });
  let b = user && await get();
  const config = await rpc('billing_config', { is_live: live }), open = live && !!config?.open, can = open || !!b?.admin;
  if (action === 'etat') {
    if (!b) return { mode, can: open };
    return { mode, can, sub: view(b) };
  }
  if (!b) throw new Refus('connexion');
  const relire = async () => { if (b.customer) { const s = await sync(b.customer); b = await get(); return s; } };
  if (action === 'relire') { await relire(); return { mode, can, sub: view(b) }; }
  const sub = await relire();
  if (action === 'arreter') { // le compte va être supprimé
    if (b.customer) for (const s of (await stripe('GET', 'subscriptions', { customer: b.customer, limit: 20 })).data) await stripe('DELETE', 'subscriptions/' + s.id);
    await relire(); return { fini: true };
  }
  if (action === 'resilier' || action === 'reprendre') {
    if (!sub) throw new Refus('aucun');
    // Un passage à une formule moins chère était prévu : il est annulé d'abord.
    if (sub.schedule) await stripe('POST', `subscription_schedules/${sub.schedule}/release`);
    await stripe('POST', 'subscriptions/' + sub.id, action === 'resilier' ? { cancel_at_period_end: true } : sub.cancel_at_period_end ? { cancel_at_period_end: false } : { cancel_at: '' });
    await relire(); return { mode, can, sub: view(b) };
  }
  const c = await setup();
  const portal = more => stripe('POST', 'billing_portal/sessions', { customer: b.customer, configuration: c.portal, return_url: SITE + '?abonnement=retour#/premium', locale: 'fr', ...more });
  if (action === 'gerer') { if (!b.customer) throw new Refus('aucun'); return { url: (await portal()).url }; }
  if (action === 'payer') {
    if (!Object.hasOwn(PRICES, plan)) throw new Refus('formule');
    if (!can) throw new Refus('ferme');
    if (sub) {
      const item = sub.items.data[0];
      if (item.price.id === c.prices[plan]) throw new Refus('deja');
      if (sub.schedule || sub.cancel_at || sub.cancel_at_period_end) return { url: (await portal()).url };
      return { url: (await portal({ flow_data: { type: 'subscription_update_confirm', subscription_update_confirm: { subscription: sub.id, items: [{ id: item.id, price: c.prices[plan], quantity: 1 }] },
        after_completion: { type: 'redirect', redirect: { return_url: SITE + '?abonnement=ok#/premium' } } } })).url };
    }
    if (!b.customer) {
      const cus = await stripe('POST', 'customers', { email: user.email, name: b.username, preferred_locales: ['fr'], metadata: { user_id: user.id } }, 'client-' + user.id);
      b.customer = await rpc('billing_link', { uid: user.id, is_live: live, cus: cus.id });
    }
    // Une page de paiement laissée ouverte ne doit pas permettre de payer deux fois.
    for (const s of (await stripe('GET', 'checkout/sessions', { customer: b.customer, status: 'open' })).data) await stripe('POST', `checkout/sessions/${s.id}/expire`).catch(() => {});
    const s = await stripe('POST', 'checkout/sessions', { mode: 'subscription', ui_mode: 'hosted_page', origin_context: 'web', integration_identifier: 'hosted_web_0001', customer: b.customer, line_items: [{ price: c.prices[plan], quantity: 1 }], locale: 'fr',
      success_url: SITE + '?abonnement=ok#/premium', cancel_url: SITE + '#/premium',
      custom_text: { submit: { message: `En payant, tu acceptes les [conditions de vente](${SITE}#/cgv) et tu demandes à profiter de ta formule tout de suite. Renouvelé chaque mois, résiliable à tout moment depuis le site.` } } });
    return { url: s.url };
  }
  throw new Refus('action');
}

Deno.serve(async req => {
  if (req.headers.has('stripe-signature')) {
    try { return await webhook(req); } catch (e) { console.error(e.message); return new Response('erreur', { status: 500 }); } // Stripe réessaiera
  }
  const origin = req.headers.get('origin') || '';
  const headers = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin', 'Content-Type': 'application/json' };
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply({ error: 'methode' }, 405);
  try { return reply(await act(req, await req.json())); }
  catch (e) {
    if (e instanceof Refus) return reply({ error: e.message });
    console.error(e.message); return reply({ error: 'panne' }, 500);
  }
});
