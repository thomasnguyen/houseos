import { makeView } from './view3d.js';
const C = window.Core, $ = id => document.getElementById(id), KEYS = { mine: 'room-makeover-v2', sample: 'room-makeover-sample' };
// Which house this is: 'sample', the dressed showroom, or 'mine', the saved scan. Each is kept apart; ?house= says which, and the address goes on saying it.
let which = 'mine'; const own = () => which === 'mine' && S.own;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.round(n).toLocaleString('en-US'), wait = ms => new Promise(r => setTimeout(r, ms));
const WALLS = [['Chalk', '#efe7dd'], ['Clay pink', '#dfa793'], ['Plum', '#6d4257'], ['Butter', '#efd58f'], ['Dusk blue', '#8298b3'], ['Terracotta', '#c07a5b']], FLOORS = ['oak', 'walnut', 'ash', 'concrete', 'carpet', 'tile'];
const IDEAS = ['Movie nights with friends', 'A bright place to work from home', 'Room to host dinner', 'Calmer and less crowded'];
// S.house holds every floor and room. S.room is the one being edited; commit() writes it back.
let S = { house: null, scanned: null, room: null, original: null, opts: [], pick: -1, sel: null, tab: 'makeover', view: '3d', ft: true, ask: IDEAS[0], budget: '1500' };
let catalog = [], past = [], future = [], view = null, dragFrom = null, busy = false, photos = [], problems = [];

// ---------- units ----------
const len = m => { if (!S.ft) return m.toFixed(2) + ' m'; const t = Math.round(m / .0254); return `${Math.floor(t / 12)}′ ${t % 12}″`; };
const size = i => (S.ft ? [i.w, i.d, i.h].map(v => Math.round(v / .0254)).join(' × ') + ' in' : [i.w, i.d, i.h].map(v => Math.round(v * 100)).join(' × ') + ' cm');
function readLen(s) { s = s.replace(/[′’]/g, "'").replace(/[″”]/g, '"'); if (!S.ft) return parseFloat(s.replace(',', '.')); const m = s.match(/^\s*([\d.]+)\s*(?:'|ft|feet)?\s*(?:([\d.]+)\s*(?:"|in)?)?\s*$/i); return m ? (parseFloat(m[1]) * 12 + (parseFloat(m[2]) || 0)) * .0254 : NaN; }

// ---------- state ----------
const swapIn = (h, r) => h.floors.forEach(f => { const k = f.rooms.findIndex(x => x.id === r.id); if (k >= 0) f.rooms[k] = r; });
function commit() { swapIn(S.house, S.room); swapIn(S.scanned, S.original); }
function enter(id) { const a = C.findRoom(S.house, id), b = C.findRoom(S.scanned, id); if (!a || !b) return; S.room = a.room; S.original = b.room; S.opts = []; S.pick = -1; S.sel = null; past = []; future = []; $('prog').textContent = ''; show(true); }
function store() { commit(); try { localStorage.setItem(KEYS[which], JSON.stringify({ ...S, sel: null })); } catch {} }
function push() { past.push(JSON.stringify([S.room, S.pick])); if (past.length > 60) past.shift(); future = []; }
function change(fn) { push(); fn(); show(); }
function hop(from, to) { if (!from.length) return; to.push(JSON.stringify([S.room, S.pick])); [S.room, S.pick] = JSON.parse(from.pop()); if (!S.room.items.some(i => i.id === S.sel)) S.sel = null; show(); }
function open(house, tab = 'arrange') { S.house = house; S.scanned = C.clone(house); S.tab = tab; const all = C.roomsOf(house), first = all.find(r => r.items.some(i => i.type === 'sofa') && /living/i.test(r.name)) || all.find(C.furnishable) || all[0]; enter(first.id); }
function say(t, bad) { const s = document.createElement('span'); s.textContent = t; if (bad) s.className = 'bad'; $('status').replaceChildren(...(t ? [s] : [])); }
const sel = () => S.room.items.find(i => i.id === S.sel);
const comparing = () => S.view === '3d' && S.tab === 'makeover' && S.pick >= 0 && !busy;

function show(refit) {
  problems = C.check(S.room, { baseline: S.original }); commit(); $('room').innerHTML = [...S.house.floors].reverse().map(f => `<optgroup label="${esc(f.name)}">${f.rooms.map(k => `<option value="${esc(k.id)}" ${k.id === S.room.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</optgroup>`).join('');
  if (view) { view.set(S.room, catalog, refit); view.before(comparing() ? S.original : null, catalog); }
  chrome(); drawPlan(); panels(); store();
}
function chrome() {
  $('undo').disabled = !past.length; $('redo').disabled = !future.length; $('units').textContent = S.ft ? 'ft' : 'm'; $('home').textContent = '← ' + (own() ? C.houseTitle(S.house) : 'Sample house');
  $('gl').style.display = S.view === '3d' ? '' : 'none'; $('plan').toggleAttribute('hidden', S.view === '3d'); $('v3d').ariaPressed = S.view === '3d'; $('vplan').ariaPressed = S.view !== '3d';
  document.querySelectorAll('[role=tab]').forEach(b => { b.ariaSelected = b.dataset.t === S.tab; $('t-' + b.dataset.t).hidden = b.dataset.t !== S.tab; });
  const cmp = comparing(); $('ba').hidden = !cmp; $('baline').style.left = $('baslide').value + '%'; if (view) { view.slide(cmp ? $('baslide').value / 100 : null); view.select(cmp ? null : S.sel, S.room); }
  if (!busy) say(problems.length ? problems[0].text + (problems.length > 1 ? ` (+${problems.length - 1} more)` : '') : S.tab === 'arrange' && !S.sel ? 'Tap a piece, then drag it' : '', problems.length);
}

// ---------- floor plan ----------
function drawPlan() {
  const svg = $('plan'); if (svg.hasAttribute('hidden')) return; const r = S.room, xs = r.poly.map(p => p[0]), zs = r.poly.map(p => p[1]), es = C.edges(r.poly), P = p => p.map(v => v.toFixed(3)).join(' ');
  const X0 = Math.min(...xs), Z0 = Math.min(...zs), W = Math.max(...xs) - X0, H = Math.max(...zs) - Z0, top = 72 / (svg.clientHeight || 400) * (H + 1.6), fs = Math.max(.13, Math.min(.24, (W + 1.4) / (svg.clientWidth || 380) * 13));
  svg.setAttribute('viewBox', `${X0 - .7} ${Z0 - .6 - top} ${W + 1.4} ${H + 1.3 + top * 1.75}`); const out = [`<polygon points="${r.poly.map(P).join(',')}" fill="var(--bg)" stroke="var(--ink)" stroke-width=".1" stroke-linejoin="miter"/>`];
  r.openings.forEach(o => { const s = C.openingEnds(r, o), n = s.e.n, a = s.a, b = s.b; out.push(`<path d="M${P(a)}L${P(b)}" stroke="var(--bg)" stroke-width=".12"/>`);
    if (o.type === 'window') [-.035, .035].forEach(k => out.push(`<path d="M${P([a[0] + n[0] * k, a[1] + n[1] * k])}L${P([b[0] + n[0] * k, b[1] + n[1] * k])}" stroke="var(--ink)" stroke-width=".02"/>`));
    if (o.type === 'door') { const t = [a[0] + n[0] * o.width, a[1] + n[1] * o.width]; out.push(`<path d="M${P(a)}L${P(t)}A${o.width} ${o.width} 0 0 0 ${P(b)}" fill="none" stroke="var(--soft)" stroke-width=".025"/>`); } });
  const bad = new Set(problems.flatMap(p => [p.id, p.other]));
  [...r.items].sort((a, b) => (b.type === 'rug') - (a.type === 'rug') || (a.type === 'tv') - (b.type === 'tv')).forEach(i => {
    const on = i.id === S.sel, big = Math.min(i.w, i.d) > .32 && Math.max(i.w, i.d) > .55, col = bad.has(i.id) ? 'var(--bad)' : on ? 'var(--act)' : 'var(--ink)';
    out.push(`<g class="it" data-id="${esc(i.id)}"><g transform="translate(${i.x} ${i.z}) rotate(${-i.rot * 180 / Math.PI})"><rect x="${-i.w / 2}" y="${-i.d / 2}" width="${i.w}" height="${i.d}" rx=".04" fill="${i.color}" fill-opacity="${i.type === 'rug' ? .3 : .55}" stroke="${col}" stroke-width="${on || bad.has(i.id) ? .05 : .02}"/>${i.type === 'rug' ? '' : `<path d="M${-i.w * .3} ${i.d / 2 - .05}H${i.w * .3}" stroke="${col}" stroke-width=".025"/>`}</g>${big && i.type !== 'rug' ? `<text x="${i.x}" y="${i.z + fs * .35}" font-size="${fs}" font-weight="600">${esc(i.sku ? i.type[0].toUpperCase() + i.type.slice(1) : i.name)}</text>` : ''}</g>`);
  });
  es.forEach(e => { if (e.len < .3) return; const m = [(e.a[0] + e.b[0]) / 2 - e.n[0] * .3, (e.a[1] + e.b[1]) / 2 - e.n[1] * .3], v = Math.abs(e.u[1]) > .7; out.push(`<text class="wl" x="${m[0]}" y="${m[1] + fs * .35}" font-size="${fs}" ${v ? `transform="rotate(-90 ${m[0]} ${m[1]})"` : ''}>${len(e.len)}</text>`); });
  svg.innerHTML = out.join('');
}
const planPt = e => { const m = $('plan').getScreenCTM(); return m && new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); };
let pd = null;
$('plan').addEventListener('pointerdown', e => { const g = e.target.closest('.it'), p = planPt(e); $('plan').setPointerCapture(e.pointerId); if (!g) { if (S.sel) pickItem(null); return; } if (S.sel !== g.dataset.id) pickItem(g.dataset.id); const i = sel(); if (p && i) pd = [i.x - p.x, i.z - p.y]; });
$('plan').addEventListener('pointermove', e => { if (!pd || !S.sel) return; const p = planPt(e); if (p) drag(S.sel, p.x + pd[0], p.y + pd[1]); });
['pointerup', 'pointercancel'].forEach(t => $('plan').addEventListener(t, () => { if (pd) { pd = null; drop(); } }));

// ---------- moving pieces ----------
function pickItem(id) { S.sel = id; if (id && S.tab !== 'arrange') S.tab = 'arrange'; if (view && !comparing()) view.before(null); chrome(); drawPlan(); panels(); }
function drag(id, x, z) {
  const i = S.room.items.find(k => k.id === id); if (!i) return; if (i.locked) return say(i.type === 'fixture' ? `${i.name} is built in` : 'Unlock this piece to move it');
  if (!dragFrom) dragFrom = JSON.stringify([S.room, S.pick]); const others = S.room.items.filter(o => o.id !== id), was = C.itemIssues(S.room, i, others).length, ok = c => !C.itemIssues(S.room, c, others).length || was;
  // Slide along whatever is in the way.
  for (const c of [{ ...i, x, z }, { ...i, x }, { ...i, z }]) if (ok(c)) { i.x = c.x; i.z = c.z; break; }
  // Snap the back to a wall when close.
  for (const e of C.edges(S.room.poly)) { const gap = (i.x - e.a[0]) * e.n[0] + (i.z - e.a[1]) * e.n[1], half = Math.abs(Math.cos(i.rot - Math.atan2(e.n[0], e.n[1]))) > .97 ? i.d / 2 : Math.abs(Math.sin(i.rot - Math.atan2(e.n[0], e.n[1]))) > .97 ? i.w / 2 : 0, g = gap - half - .01; if (half && g > 0 && g < .1) { const c = { ...i, x: i.x - e.n[0] * g, z: i.z - e.n[1] * g }; if (ok(c)) { i.x = c.x; i.z = c.z; } } }
  if (view) view.move(S.room); drawPlan();
}
function drop() { if (!dragFrom) return; const now = JSON.stringify([S.room, S.pick]); if (now !== dragFrom) { past.push(dragFrom); future = []; } dragFrom = null; problems = C.check(S.room, { baseline: S.original }); if (view) view.move(S.room); chrome(); drawPlan(); store(); }
function turn(k) { const i = sel(), t = C.settle(S.room, { ...i, rot: i.rot + k * Math.PI / 2 }, .8); if (!t) return say('No room to turn it here', true); change(() => Object.assign(i, { x: t.x, z: t.z, rot: t.rot })); }
function fits(c, old) { const r = { ...S.room, items: old ? S.room.items.filter(i => i !== old) : S.room.items }, p = old ? { x: old.x, z: old.z, rot: old.rot } : middle(); return C.settle(r, C.asItem(c, p), old ? .6 : 3); }
const middle = () => { const x = S.room.poly.map(p => p[0]), z = S.room.poly.map(p => p[1]); return { x: (Math.min(...x) + Math.max(...x)) / 2, z: (Math.min(...z) + Math.max(...z)) / 2 }; };

// ---------- panels ----------
const line = (c, btn) => `<div class="li"><i style="background:${/^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#b9aea4'}"></i><div><b>${esc(c.name)}</b><small>${size(c)}${c.price ? ' · ' + money(c.price) : ''}</small></div>${btn || ''}</div>`;
function panels() {
  const r = S.room, i = sel(), names = { lidar: 'Measured by LiDAR.', estimate: 'Estimated from photos. Sizes are rough until you set one wall below.', file: 'Opened from a room file.' };
  $('srcline').textContent = `${S.house.name}: ${S.house.floors.length} floor${S.house.floors.length > 1 ? 's' : ''}, ${C.roomsOf(S.house).length} room${C.roomsOf(S.house).length > 1 ? 's' : ''}. ${r.name} is about ${S.ft ? Math.round(Math.abs(C.area(r.poly)) * 10.764) + ' sq ft' : Math.abs(C.area(r.poly)).toFixed(1) + ' m²'}. ${/^Sample (house|scan)$/.test(S.house.name) ? 'A made-up scan to try things out.' : names[r.source] || ''}`;
  $('fixscale').hidden = r.source !== 'estimate'; const w = $('wallpick').value; $('wallpick').innerHTML = C.edges(r.poly).map(e => `<option value="${e.i}">Wall ${e.i + 1}: ${len(e.len)}</option>`).join(''); if (w && r.poly[w]) $('wallpick').value = w; $('walllen').placeholder = S.ft ? "e.g. 12' 6" : 'e.g. 3.8';
  $('walls').innerHTML = WALLS.map(([n, c]) => `<button class="sw" data-wall="${c}" aria-label="${n}" title="${n}" aria-pressed="${r.wall === c}" style="background:${c}"></button>`).join('');
  $('floors').innerHTML = FLOORS.map(f => `<button data-floor="${f}" aria-pressed="${r.floor === f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('');
  if (S.tab === 'arrange') {
    if (!i) $('sel').innerHTML = `<h2>Move things around</h2><p class="s" style="margin:4px 0 12px">Tap a piece in the room to turn it, swap it or lock it in place.</p><div class="row"><select id="addtype" class="x" style="width:auto" aria-label="Add from the catalog"><option value="">Add from the catalog…</option>${[...new Set(catalog.map(c => c.type))].map(t => `<option>${esc(t)}</option>`).join('')}</select></div><div id="addlist"></div>`;
    else {
      const alts = i.type === 'fixture' ? [] : catalog.filter(c => c.type === i.type && c.sku !== i.sku), good = alts.filter(c => !i.locked && fits(c, i));
      $('sel').innerHTML = `<h2>${esc(i.name)}</h2><p class="s">${size(i)}${i.price ? ' · ' + money(i.price) : ' · already yours'}</p><div class="row" style="margin:12px 0">${i.type === 'fixture' ? '' : `<button data-a="l" ${i.locked ? 'disabled' : ''}>Turn left</button><button data-a="r" ${i.locked ? 'disabled' : ''}>Turn right</button><button data-a="lock" aria-pressed="${i.locked}">${i.locked ? 'Locked' : 'Lock'}</button><button data-a="del" ${i.locked ? 'disabled' : ''}>Remove</button>`}</div>${i.sku ? '' : `<label class="s" for="retype">Wrong label? Change it</label><select id="retype" style="margin:4px 0 12px">${C.TYPES.map(t => `<option ${t === i.type ? 'selected' : ''}>${t}</option>`).join('')}</select>`}${i.locked ? '' : `<h3>Swap for one that fits</h3>${good.map(c => line(c, `<button data-swap="${esc(c.sku)}">Swap</button>`)).join('') || '<p class="s" style="margin-top:4px">Nothing else in the catalog fits here.</p>'}${alts.length > good.length ? `<p class="s" style="margin-top:8px">${alts.length - good.length} more won't fit in this spot.</p>` : ''}`}`;
    }
  }
  const locked = r.items.filter(k => k.locked && k.type !== 'fixture'); $('lockline').textContent = locked.length ? `Staying put: ${locked.map(k => k.name).join(', ')}.` : 'Want to keep something? Lock it in Arrange first.';
  $('opts').innerHTML = S.opts.map((o, k) => `<div class="card ${S.pick === k ? 'on' : ''}"><h3>${esc(o.title)}</h3><p>${esc(o.summary)}</p><ul>${o.room.items.filter(x => o.why[x.id]).slice(0, 8).map(x => `<li><b>${esc(x.name)}</b>${x.sku ? ' (' + money(x.price) + ')' : ''}: ${esc(o.why[x.id])}</li>`).join('')}</ul><div class="row"><b class="x">${o.kept ? money(C.spend(o.room)) + ' already there' : money(C.spend(o.room)) + ' new'}</b><button data-opt="${k}" class="${S.pick === k ? '' : 'go'}">${S.pick === k ? 'Showing' : 'Show this one'}</button></div></div>`).join('') + (S.opts.length && S.pick >= 0 ? '<button data-opt="-1">Back to my original room</button>' : '');
  const every = C.roomsOf(S.house), all = every.flatMap(q => q.items), buy = all.filter(k => k.sku), have = new Set(all.map(k => k.id)), out = C.roomsOf(S.scanned).flatMap(q => q.items).filter(k => !have.has(k.id)), keep = r.items.filter(k => !k.sku && k.type !== 'fixture');
  $('shop').innerHTML = `<h2>Shopping list</h2>${buy.length ? every.filter(q => q.items.some(k => k.sku)).map(q => `<h3 style="margin-top:14px">${esc(q.name)}</h3>` + q.items.filter(k => k.sku).map(k => { const c = catalog.find(x => x.sku === k.sku), u = c && /^https:\/\//.test(c.url || '') ? c.url : ''; return line(k, u ? `<a href="${esc(u)}" target="_blank" rel="noopener">View</a>` : `<small>${esc(k.sku)}</small>`); }).join('')).join('') + `<div class="tot"><span>Total</span><span>${money(C.spend({ items: buy }))}</span></div><div class="row"><button class="go" id="copy">Copy list</button></div>` : '<p class="s" style="margin:6px 0">Nothing to buy yet. Run a makeover or swap a piece.</p>'}${keep.length ? `<h3 style="margin-top:18px">Staying in the ${esc(r.name.toLowerCase())}</h3><p>${keep.map(k => esc(k.name)).join(', ')}</p>` : ''}${out.length ? `<h3 style="margin-top:14px">Going</h3><p>${out.map(k => esc(k.name)).join(', ')}</p>` : ''}${window.sampleCatalog ? '<p class="s" style="margin-top:14px">Sample catalog with made-up products and prices.</p>' : ''}`;
}

// ---------- asking Claude ----------
const claudeReady = window.claude && window.claude.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null);
const serverReady = fetch('api/health').then(r => r.ok && r.json()).then(j => !!(j && j.claude)).catch(() => false);
async function asker() {
  const s = await Promise.race([claudeReady, wait(6000)]);
  if (s) return { photos: !!(await s.limits().catch(() => ({}))).images, ask: async (kind, body, imgs) => (await s(kind === 'estimate' ? C.estimatePrompt(imgs.length) : C.makeoverPrompt(body), imgs && imgs.length ? { images: imgs, cache: false } : { cache: false })).text };
  if (await serverReady) return { photos: true, ask: async (kind, body, imgs) => { const images = await Promise.all((imgs || []).map(b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = no; f.readAsDataURL(b); }))); const r = await fetch('api/' + kind, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, images }) }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'The server had a problem.'), { fatal: true }); return j.text; } };
  return null;
}
const why = e => ({ not_granted: "Claude isn't allowed on this page yet.", rate_limited: 'Claude is busy or your limit is reached. Try again shortly.' }[e && e.code] || (e && e.message) || 'Something went wrong.');
async function run() {
  if (busy) return; const request = $('ask').value.trim(), budget = Math.max(0, Math.round(+$('budget').value.replace(/[^\d.]/g, '')) || 0); if (!request) { $('ask').focus(); return; }
  busy = true; $('run').disabled = true; const t0 = Date.now(), note = t => { $('prog').textContent = t; say(t); }; let m = 'Reading your room…'; note(m); const tick = setInterval(() => note(`${m} ${Math.round((Date.now() - t0) / 1000)}s`), 1000);
  const base = C.clone(S.original), from = S.room; from.items.filter(i => i.locked).forEach(i => { const k = base.items.findIndex(b => b.id === i.id); if (k >= 0) base.items[k] = C.clone(i); else base.items.push(C.clone(i)); });
  let opts = null, msg = '';
  try { const a = await asker(); if (!a) msg = "The AI can't be reached here, so these come from the simple built-in planner."; else opts = await C.makeover({ room: base, request, budget, catalog, onTry: t => { m = t ? 'Fixing pieces that didn’t fit…' : 'The AI is designing…'; }, ask: p => a.ask('makeover', p, a.photos ? photos : []) }); }
  catch (e) { msg = `${why(e)} These come from the simple built-in planner instead.`; }
  if (!opts) { m = 'Planning…'; await wait(30); opts = [false, true].map(b => C.basicPlan(base, request, budget, catalog, b)).filter(o => !o.issues.length); if (opts.length && opts[0].kept) { opts = opts.slice(0, 1); msg = 'Nothing was added: the budget is already spent.'; } if (!opts.length) msg = "Couldn't find a layout that fits. Unlock something or raise the budget."; }
  clearInterval(tick); busy = false; $('run').disabled = false; $('prog').textContent = msg; $('prog').className = msg ? 's' : '';
  if (S.original !== null && opts.length) { push(); S.opts = opts; S.pick = 0; S.room = C.clone(opts[0].room); S.sel = null; S.tab = 'makeover'; S.view = '3d'; $('baslide').value = 50; }
  show(); if (opts.length) $('opts').firstElementChild.scrollIntoView({ block: 'nearest' });
}

// ---------- scans ----------
async function shrink(src, w, h) { const k = Math.min(1, 1100 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', .8)); }
async function frames(file, n) {
  if (file.type.startsWith('image/')) { const u = URL.createObjectURL(file), i = new Image(); i.src = u; await i.decode(); const b = await shrink(i, i.naturalWidth, i.naturalHeight); URL.revokeObjectURL(u); return [b]; }
  const v = document.createElement('video'), u = URL.createObjectURL(file); v.muted = v.playsInline = true; v.preload = 'auto'; v.src = u; const on = (e, ms = 8000) => new Promise((ok, no) => { v.addEventListener(e, ok, { once: true }); v.addEventListener('error', () => no(new Error("That video couldn't be read.")), { once: true }); setTimeout(() => no(new Error("That video couldn't be read.")), ms); });
  v.load(); if (v.readyState < 2) await on('loadeddata', 20000); let d = v.duration; if (!isFinite(d)) { const p = on('seeked'); v.currentTime = 1e7; await p; d = v.currentTime; }
  const out = []; for (let k = 0; k < n; k++) { const p = on('seeked'); v.currentTime = Math.min(d - .05, d * (k + .5) / n); await p; out.push(await shrink(v, v.videoWidth, v.videoHeight)); } URL.revokeObjectURL(u); return out;
}
const note = (t, bad) => { $('scannote').textContent = t; $('scannote').className = bad ? 'err' : 's'; };
async function estimate(get) {
  if (busy) return; busy = true; note('Getting pictures ready…');
  try { const a = await asker(); if (!a || !a.photos) throw new Error("Reading photos needs the AI, which can't be reached here. Open a LiDAR scan file instead."); const imgs = (await get()).slice(0, 12); if (!imgs.length) throw new Error('No pictures to read.'); note('The AI is working out the floor plan…'); say('Working out the floor plan…'); const room = C.fromEstimate(C.parseJson(await a.ask('estimate', {}, imgs))); photos = imgs.slice(0, 4); busy = false; S.view = 'plan'; mine(); open(C.load(room), 'scan'); note('Check the plan, then set one real wall length below.'); }
  catch (e) { busy = false; note(why(e), true); chrome(); }
}
function takeScan(data) { try { const d = typeof data === 'string' ? JSON.parse(data) : data, r = C.load(d); r.floors = r.floors.filter(f => f.rooms.length); if (!r.floors.length) throw new Error('This scan has no rooms yet.'); photos = []; (Array.isArray(d.photos) ? d.photos : []).slice(0, 4).forEach(p => { try { photos.push(new Blob([Uint8Array.from(atob(p), c => c.charCodeAt(0))], { type: 'image/jpeg' })); } catch {} }); S.view = 'plan'; mine(); open(r); note(`Scan loaded: ${C.roomsOf(S.house).length} rooms.` + (r.skipped ? ` ${r.skipped} had no usable walls and were left out.` : '')); return true; } catch (e) { note(e instanceof SyntaxError ? "That file isn't a room scan." : why(e), true); S.tab = 'scan'; chrome(); return false; } }
window.receiveScan = takeScan; // called by the iPhone app
window.scanFailed = t => note(String(t), true);
const native = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.roomScanner;
if (native) { $('lidar').hidden = false; $('lidar').onclick = () => native.postMessage('scan'); $('live').hidden = true; }

let stream = null, shots = [], shotTimer = 0;
const camOff = () => { clearInterval(shotTimer); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; $('cam').hidden = true; $('live').hidden = !!native; };
$('live').onclick = async () => { try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); $('vid').srcObject = stream; await $('vid').play(); $('cam').hidden = false; $('live').hidden = true; shots = []; note('Turn slowly so every wall and corner is seen.'); shotTimer = setInterval(async () => { if (shots.length < 24 && $('vid').videoWidth) shots.push(await shrink($('vid'), $('vid').videoWidth, $('vid').videoHeight)); }, 1200); } catch (e) { camOff(); $('live').hidden = true; note('The live camera isn\'t available here. Use "photos or a video" instead, which can open your camera.', true); } };
$('camstop').onclick = () => { camOff(); note('Filming cancelled.'); };
$('camdone').onclick = () => { const all = shots, n = Math.min(10, all.length); camOff(); estimate(async () => Array.from({ length: n }, (_, k) => all[Math.floor(k * all.length / n)])); };
$('media').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) estimate(async () => { const out = []; for (const x of f.slice(0, 12)) out.push(...await frames(x, x.type.startsWith('video/') ? 10 : 1)); return out; }); };
$('scanfile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) takeScan(await f.text()); };
$('catfile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { catalog = C.loadCatalog(JSON.parse(await f.text())); window.sampleCatalog = false; note(`Catalog loaded: ${catalog.length} items.`); show(); } catch (x) { note(x instanceof SyntaxError ? "That catalog file isn't valid JSON." : x.message, true); } };
$('wallset').onclick = () => { const e = C.edges(S.room.poly)[$('wallpick').value], m = readLen($('walllen').value); if (!e || !(m > .3 && m < 30)) return note('Enter a wall length, such as ' + (S.ft ? `12' 6".` : '3.8.'), true); const k = m / e.len; change(() => { S.room = C.scale(S.room, k); S.original = C.scale(S.original, k); S.opts = []; S.pick = -1; }); past = []; show(true); $('walllen').value = ''; note('Room resized.'); };
const sample = async () => C.load(await (await fetch('sample-scan.json')).json());
$('sample').onclick = async () => { const h = await sample(); h.name = 'Sample scan'; mine(); open(h); };
// A scan opened here is the house from now on, in the showroom too.
function mine() { which = 'mine'; S.own = true; address(); try { localStorage.setItem('house-in-view', 'mine'); } catch {} }
function address() { history.replaceState(null, '', location.pathname + '?house=' + which); }
$('save').onclick = async () => { const data = (commit(), JSON.stringify(S.house, null, 1)), name = 'house.json'; try { const d = window.claude && window.claude.use ? await Promise.race([window.claude.use('downloads'), wait(4000)]) : null; if (d) await d.save({ filename: name, data }); else if (window.claude) throw 0; else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; a.click(); } } catch { note("The file couldn't be saved from here.", true); } };

// ---------- events ----------
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, i = sel();
  if (d.t) { S.tab = d.t; if (d.t !== 'arrange') S.sel = null; if (view) view.before(comparing() ? S.original : null, catalog); chrome(); panels(); drawPlan(); store(); document.querySelector('main').scrollTop = 0; }
  else if (d.wall) change(() => { S.room.wall = d.wall; }); else if (d.floor) change(() => { S.room.floor = d.floor; });
  else if (d.a === 'l') turn(1); else if (d.a === 'r') turn(-1); else if (d.a === 'lock') change(() => { i.locked = !i.locked; }); else if (d.a === 'del') change(() => { S.room.items = S.room.items.filter(k => k !== i); S.sel = null; });
  else if (d.swap) { const c = catalog.find(k => k.sku === d.swap), p = c && fits(c, i); if (p) change(() => { p.replaces = i.replaces || (i.sku ? undefined : i.id); S.room.items[S.room.items.indexOf(i)] = p; S.sel = p.id; }); }
  else if (d.add) { const c = catalog.find(k => k.sku === d.add), p = c && fits(c); if (!p) return say('No free space for that', true); change(() => { S.room.items.push(p); S.sel = p.id; }); }
  else if (d.opt) { const k = +d.opt; change(() => { S.pick = k; S.room = C.clone(k < 0 ? S.original : S.opts[k].room); S.view = '3d'; }); }
  else if (d.idea) { $('ask').value = S.ask = d.idea; store(); }
  else if (b.id === 'copy') { const all = C.roomsOf(S.house).flatMap(q => q.items).filter(k => k.sku), t = all.map(k => `${k.name} (${k.sku}), ${money(k.price)}`).join('\n') + `\nTotal: ${money(C.spend({ items: all }))}`; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = "Couldn't copy"; }); }
});
document.addEventListener('change', e => { if (e.target.id === 'retype') change(() => { const i = sel(); i.type = e.target.value; i.locked = i.type === 'fixture'; if (/^[A-Z][a-z]+( table)?$/.test(i.name)) i.name = i.type[0].toUpperCase() + i.type.slice(1); }); if (e.target.id === 'addtype') $('addlist').innerHTML = catalog.filter(c => c.type === e.target.value).map(c => line(c, `<button data-add="${esc(c.sku)}">Add</button>`)).join(''); });
$('room').onchange = e => enter(e.target.value);
$('undo').onclick = () => hop(past, future); $('redo').onclick = () => hop(future, past); $('units').onclick = () => { S.ft = !S.ft; show(); };
$('v3d').onclick = () => { S.view = '3d'; if (view) view.before(comparing() ? S.original : null, catalog); chrome(); store(); }; $('vplan').onclick = () => { S.view = 'plan'; chrome(); drawPlan(); store(); };
$('baslide').oninput = () => { $('baline').style.left = $('baslide').value + '%'; if (view) view.slide($('baslide').value / 100); };
$('run').onclick = run; $('ask').oninput = () => { S.ask = $('ask').value; store(); }; $('budget').oninput = () => { S.budget = $('budget').value; store(); };
addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $(e.shiftKey ? 'redo' : 'undo').click(); return; } const i = sel(), v = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key]; if (!i) return; if (v) { e.preventDefault(); drag(i.id, i.x + v[0], i.z + v[1]); drop(); } else if (e.key === 'r' && !i.locked) turn(1); else if (e.key === 'Escape') pickItem(null); });
new ResizeObserver(() => drawPlan()).observe($('stage'));

// ---------- start ----------
const cat = await (await fetch('catalog.json')).json(); catalog = C.loadCatalog(cat); window.sampleCatalog = /^Sample/.test(cat.note || '');
$('ideas').innerHTML = IDEAS.map(t => `<button data-idea="${t}">${t}</button>`).join('');
const from = new URLSearchParams(location.search); if (from.get('house') === 'sample') which = 'sample';
try { const old = JSON.parse(localStorage.getItem(KEYS[which])); if (old && old.house && old.scanned) { S = { ...S, own: !/^sample house$/i.test(old.house.name), ...old, house: C.normaliseHouse(old.house), scanned: C.normaliseHouse(old.scanned) }; const id = old.room && old.room.id, a = C.findRoom(S.house, id) || { room: C.roomsOf(S.house)[0] }; S.room = a.room; S.original = C.findRoom(S.scanned, a.room.id).room; } } catch {}
if (!S.room) { let h = await sample(); if (which === 'sample') h = C.furnish(h, await (await fetch('showroom.json')).json(), catalog); open(h, 'makeover'); } // the sample house is the showroom's: two floors, dressed
// Opened from the showroom: ?tab, ?room and ?ask say where to land. A makeover is never started from the address.
let hello = null;
{ const q = from, tab = q.get('tab'), ask = q.get('ask'), id = q.get('room');
  if (tab || ask || id) {
    if (id && C.findRoom(S.house, id) && C.findRoom(S.scanned, id)) enter(id);
    if (['scan', 'arrange', 'makeover', 'shop'].includes(tab)) S.tab = tab; if (ask) { S.ask = ask.slice(0, 600); hello = 'run'; }
    if (from.has('house')) address(); else history.replaceState(null, '', location.pathname);
  } }
$('ask').value = S.ask; $('budget').value = S.budget; show(); if (hello) { $(hello).focus({ preventScroll: true }); document.querySelector('main').scrollTop = 0; } $('home').onclick = () => { $('home').href = '/#room=' + encodeURIComponent(S.room.id) + '&house=' + (own() ? 'mine' : 'sample'); };
try { view = await makeView($('gl'), { onPick: pickItem, onDrag: drag, onDrop: drop }); show(true); }
catch (e) { console.error(e); S.view = 'plan'; $('v3d').disabled = true; show(); say("3D isn't available on this device, so here's the plan", true); }
