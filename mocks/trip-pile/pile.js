const $ = s => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none)').matches;
const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2, HOVER = 105, CARRY = 95;
const labels = $('#labels'), title = $('#caption h1');

// Every thing has a place on the table (x, y, r, and the slope it rests at) and a live pose (v) that chases it
const things = [];
let W, H, S, VW, VH, quality = 1, rank = 1, hover = null, held = null, drag = null, sweep = null, groups = null, focus = 0, lifter = null;
let dirty = 0, running = false, last = 0, mouse = { x: 0, y: 0, in: false }, drift = [0, 0], slow = 0;

function size() {
  W = innerWidth; H = innerHeight;
  if (!W || !H) return;
  S = clamp(Math.min(W / 1000, H / 680), .62, 1.4); VW = W / S; VH = H / S;
  const d = Math.min(devicePixelRatio, 2) * quality;
  resizeGL(Math.round(W * d), Math.round(H * d)); aim(VH, W / H, 0, 0);
}

async function make(it) {
  const s = await shape(it);
  it.w = s.w; it.h = s.h;
  const c = (it.curl || 0) * rand(.6, 1.3), lean = rand(.15, .85);
  const t = { it, shape: s, x: 0, y: 0, r: 0, z: rank++, a: 0, b: 0, c: 0, vx: 0, vy: 0, vr: 0, load: 0, ox: 0, oy: 0, or: 0, X: 0, Y: 0, turn: 0, tip: 0,
    // Paper bends mostly one way
    curl: [c * 5 * lean / (s.w / 2) ** 2, c * 5 * (1 - lean) / (s.h / 2) ** 2], bend: [0, 0], R: Math.hypot(s.w, s.h) / 2,
    v: { x: 0, y: 0, z: 0, r: 0, rx: 0, ry: 0, s: 1 }, d: { x: 0, y: 0, z: 0, r: 0, rx: 0, ry: 0, s: 0 }, flex: 0, fly: null, m: null };
  upload(t);
  const li = document.createElement('li'), b = document.createElement('button');
  b.textContent = `${it.name}, ${it.trip}`; li.append(b); $('#keys').append(li); t.key = b;
  b.addEventListener('focus', () => { if (!held) setHover(t); });
  b.addEventListener('blur', () => { if (hover === t && !held && !mouse.in) setHover(null); });
  b.addEventListener('click', () => { held ? putBack() : pickUp(t); });
  b.addEventListener('keydown', e => {
    const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!m || held) return;
    e.preventDefault(); e.stopPropagation(); ungroup();
    if (e.shiftKey) t.r -= (m[0] + m[1]) * .15; else { t.x += m[0] * 22; t.y += m[1] * 22; }
    t.z = rank++; keepIn(t); disturb(); save();
  });
  return t;
}

/* Resting: every thing is a stiff plate dropped onto whatever lies under it */
const under = (o, wx, wy) => { // height of o's top at a table point, or 0
  const dx = wx - o.X, dy = wy - o.Y;
  if (dx * dx + dy * dy > o.R * o.R) return 0;
  const lx = dx * o.cos + dy * o.sin, ly = dy * o.cos - dx * o.sin;
  return o.shape.inside(lx, ly) ? o.a + o.b * dx + o.c * dy + o.shape.top(lx, ly) + curve(o, lx, ly) : 0;
};
const curve = (t, x, y) => { const k = t.load ? .25 : 1; return k * (t.curl[0] * x * x + t.curl[1] * y * y); };
function settle() {
  const order = things.filter(t => t !== held && t !== lifter && !(drag?.moved && drag.t === t)).sort((a, b) => a.z - b.z);
  for (const t of order) { t.X = t.x + t.ox; t.Y = t.y + t.oy; t.cos = Math.cos(t.r + t.or); t.sin = Math.sin(t.r + t.or); }
  const loads = new Map(order.map(t => [t, 0]));
  order.forEach((t, i) => {
    const near = order.slice(0, i).filter(o => Math.hypot(o.X - t.X, o.Y - t.Y) < o.R + t.R), pts = [];
    let a = 0;
    for (const [lx, ly] of t.shape.samples) {
      const dx = lx * t.cos - ly * t.sin, dy = lx * t.sin + ly * t.cos;
      let h = 0;
      for (const o of near) { const k = under(o, t.X + dx, t.Y + dy); if (k > 0) loads.set(o, loads.get(o) + 1); if (k > h) h = k; }
      h += .25 - curve(t, lx, ly); pts.push(dx, dy, h); if (h > a) a = h;
    }
    // Corners of lower things can poke up between those points, so feel from their side too
    for (const o of near) for (const [ox, oy] of o.shape.samples) {
      const dx = o.X + ox * o.cos - oy * o.sin - t.X, dy = o.Y + ox * o.sin + oy * o.cos - t.Y, lx = dx * t.cos + dy * t.sin, ly = dy * t.cos - dx * t.sin;
      if (!t.shape.inside(lx, ly)) continue;
      const h = under(o, t.X + dx, t.Y + dy) + .25 - curve(t, lx, ly); pts.push(dx, dy, h); if (h > a) a = h;
    }
    let b = 0, c = 0; const I = (t.it.w ** 2 + t.it.h ** 2) / 24;
    const push = () => { for (let k = 0; k < pts.length; k += 3) { const x = pts[k], y = pts[k + 1], p = pts[k + 2] - a - b * x - c * y; if (p > 0) { const q = p / (1 + (x * x + y * y) / I); a += q; b += q * x / I; c += q * y / I; } } };
    if (near.length) { for (let k = 0; k < 90; k++) { a -= .6; push(); } for (let k = 0; k < 6; k++) push(); } else a = .25;
    t.a = a; t.b = clamp(b, -.6, .6); t.c = clamp(c, -.6, .6);
  });
  for (const [t, n] of loads) { const l = n > 5 ? 1 : 0; if (l !== t.load) { t.load = l; dirty = Math.max(dirty, 2); } }
}

/* Coming up: a rising thing shoves aside whatever lies on it or against it */
function shove(t) {
  for (const o of things) if (o !== t) o.ox = o.oy = o.or = 0;
  if (!t || t.fly) return;
  const X = t.x + t.ox, Y = t.y + t.oy, c = Math.cos(t.r + t.or), s = Math.sin(t.r + t.or);
  for (const o of things) {
    const dx = o.x - X, dy = o.y - Y, far = Math.hypot(dx, dy);
    if (o === t || o === held || o.fly || far > o.R + t.R) continue;
    const oc = Math.cos(o.r), os = Math.sin(o.r), a = far > 6 ? Math.atan2(dy, dx) : o.z * 2.4, ux = Math.cos(a), uy = Math.sin(a);
    let hits = 0, hx = 0, hy = 0, reach = 0;
    for (const [lx, ly] of o.shape.samples) {
      const wx = lx * oc - ly * os, wy = lx * os + ly * oc, px = dx + wx, py = dy + wy;
      reach = Math.max(reach, -(wx * ux + wy * uy));
      if (t.shape.inside(px * c + py * s, py * c - px * s)) { hits++; hx += wx; hy += wy; }
    }
    if (!hits) continue;
    let mine = 0;
    for (const [lx, ly] of t.shape.samples) mine = Math.max(mine, (lx * c - ly * s) * ux + (lx * s + ly * c) * uy);
    // Things on top get thrown clear, things underneath only get nudged
    const top = o.z > t.z, push = clamp((mine + reach - far) * .55, 16, 95) * (top ? 1 : .3), x = VW / 2 - 40, y = VH / 2;
    o.ox = clamp(o.x + ux * push, -x, x) - o.x; o.oy = clamp(o.y + uy * push, -y + 100 / S, y - 50 / S) - o.y;
    o.or = clamp((hx * uy - hy * ux) / hits / o.R * push * .012, -.4, .4); // pushed off-centre, so it turns
    if (top && !calm) { o.d.z = Math.max(o.d.z, .75); o.d.rx += rand(-.012, .012); o.d.ry += rand(-.012, .012); }
  }
}
// Taking it out for good leaves the others where they were pushed
function pullOut(t) {
  shove(t); lifter = null;
  for (const o of things) { o.x += o.ox; o.y += o.oy; o.r += o.or; o.ox = o.oy = o.or = 0; }
}
function disturb() { dirty = 3; wake(); }

/* Arranging */
const edge = () => Math.min(VW, VH) * .5;
function send(t, i, spin = 0) { // toss through the air to its place
  if (calm) return;
  const far = Math.hypot(t.v.x - t.x, t.v.y - t.y);
  t.fly = { wait: i * 2.4, u: 0, time: 58 + far * .03 + rand(0, 12), from: { ...t.v }, hop: 90 + far * .16 + i * 6, spin, axis: Math.random() < .5 ? 'rx' : 'ry' };
}
function toss(first) {
  ungroup();
  const n = things.length, rx = Math.min(VW * .3, 370), ry = Math.min(VH * .25, 230), start = Math.random() * 7;
  // Big things land first so small ones stay visible on top
  const order = [...things].sort((a, b) => b.it.w * b.it.h * rand(.6, 1.4) - a.it.w * a.it.h * rand(.6, 1.4));
  order.forEach((t, i) => {
    const d = Math.sqrt((i * 7 % n + .5) / n), a = i * 2.4 + start;
    t.x = Math.cos(a) * d * rx + rand(-14, 14); t.y = Math.sin(a) * d * ry + rand(-14, 14) - 6;
    t.r = rand(-.66, .66); t.z = rank++; t.vx = t.vy = t.vr = 0; keepIn(t);
    if (first) Object.assign(t.v, { x: t.x * 1.5, y: t.y * 1.5, z: 900, r: t.r + rand(-2, 2), rx: rand(-1, 1), ry: rand(-1, 1) });
    send(t, first ? i * 1.6 : i, first ? 0 : Math.random() < .6 ? (Math.random() < .5 ? -1 : 1) : 0);
    if (first && t.fly) t.fly.hop = 0;
  });
  save(); disturb();
}
function sortBy(key, quiet) {
  groups = key; labels.innerHTML = '';
  const names = [...new Set(things.map(t => t.it[key]))], cols = VW > 900 ? names.length : 2, rows = Math.ceil(names.length / cols);
  const cw = Math.min((VW - 20) / cols, 330), topGap = 92 / S, low = 100 / S, rh = (VH - topGap - low) / rows;
  let i = 0;
  names.forEach((name, g) => {
    const row = Math.floor(g / cols), inRow = Math.min(cols, names.length - row * cols), cx = (g % cols - (inRow - 1) / 2) * cw;
    const set = things.filter(t => t.it[key] === name).sort((a, b) => b.it.w * b.it.h - a.it.w * a.it.h);
    const y0 = VH / 2 - topGap - row * rh, first = set[0].it.h / 2, end = set.at(-1).it.h / 2, room = Math.min(rh - 44 / S, 560) - first - end;
    let bottom = Infinity;
    set.forEach((t, k) => {
      const f = set.length > 1 ? k / (set.length - 1) : 0;
      t.x = cx + (k % 2 ? 1 : -1) * Math.max(0, Math.min(cw * .15, (cw - t.it.w) * .4)); t.y = y0 - first - f * Math.max(0, room);
      t.r = rand(-.13, .13); t.z = rank++; t.vx = t.vy = t.vr = 0; bottom = Math.min(bottom, t.y - t.it.h / 2);
      if (!quiet) send(t, i++);
    });
    const l = document.createElement('span'), p = toScreen(cx, bottom - 14 / S, 0);
    l.textContent = name; l.style.left = (p[0] + 1) * W / 2 + 'px'; l.style.top = Math.min(H - (W > 720 ? 96 : 134), (1 - p[1]) * H / 2) + 'px';
    labels.append(l);
  });
  save(); disturb();
}
function ungroup() { groups = null; labels.innerHTML = ''; }
function keepIn(t) {
  const x = VW / 2 - 55, y0 = -VH / 2 + 115 / S, y1 = VH / 2 - 50 / S;
  if (Math.abs(t.x) > x) { t.x = clamp(t.x, -x, x); t.vx *= -.4; }
  if (t.y < y0 || t.y > y1) { t.y = clamp(t.y, y0, y1); t.vy *= -.4; }
}
function save() {
  try { localStorage.setItem('trip-pile-2', JSON.stringify({ groups, at: things.map(t => [t.it.id || t.it.name, t.x / VW, t.y / VH, t.r, t.z]) })); } catch {}
}
function restore() {
  try {
    const old = JSON.parse(localStorage.getItem('trip-pile-2')), at = new Map(old.at.map(a => [a[0], a]));
    if (!things.every(t => at.has(t.it.id || t.it.name))) return false;
    for (const t of things) { const a = at.get(t.it.id || t.it.name); t.x = a[1] * VW; t.y = a[2] * VH; t.r = a[3]; t.z = a[4]; rank = Math.max(rank, t.z + 1); keepIn(t); }
    if (old.groups) sortBy(old.groups, true);
    [...things].sort((a, b) => a.z - b.z).forEach((t, i) => { Object.assign(t.v, { x: t.x * 1.4, y: t.y * 1.4, z: 900, r: t.r + rand(-1, 1), rx: rand(-.8, .8), ry: rand(-.8, .8) }); send(t, i * 1.4); if (t.fly) t.fly.hop = 0; });
    disturb(); return true;
  } catch { return false; }
}

/* Pointing */
const look = (x, y) => ray(x / W * 2 - 1, 1 - y / H * 2);
// Test against resting places, so a lifted thing never hides its neighbours
function pick(x, y) { return hit(x, y, 0) || hit(x, y, 1); }
function hit(x, y, shoved) {
  const d = look(x, y); let best = null;
  for (const t of things) {
    if (best && t.z < best.z) continue;
    const [px, py] = onPlane(d, t.a + t.shape.T), dx = px - t.x - t.ox * shoved, dy = py - t.y - t.oy * shoved, c = Math.cos(t.r + t.or * shoved), s = Math.sin(t.r + t.or * shoved), lx = dx * c + dy * s, ly = dy * c - dx * s;
    const g = touch ? 6 : 0; // fingers are less exact
    if (t.shape.inside(lx, ly) || (g && (t.shape.inside(lx + g, ly) || t.shape.inside(lx - g, ly) || t.shape.inside(lx, ly + g) || t.shape.inside(lx, ly - g)))) best = t;
  }
  return best;
}
function setHover(t) {
  if (t === hover) return;
  if (t && t.fly) return;
  hover = t; if (t) play('lift', t.it);
  glCanvas.classList.toggle('over', !!t); caption(); wake();
}
function pickUp(t) {
  if (held) release(held);
  pullOut(t);
  held = t; hover = null; t.fly = null; t.z = rank++; t.turn = calm ? 0 : TAU; t.tip = 0; t.spin = 0; play('lift', t.it);
  document.body.classList.add('holding'); $('#tools').inert = true; $('#held-tools').inert = false; $('[data-do=remove]').hidden = !t.it.id;
  caption(); disturb();
}
function release(t) { t.v.ry -= Math.round(t.v.ry / TAU) * TAU; t.v.rx -= Math.round(t.v.rx / TAU) * TAU; t.turn = t.tip = 0; }
function putBack() {
  if (!held) return;
  title.blur(); release(held); held = null;
  document.body.classList.remove('holding'); $('#tools').inert = false; $('#held-tools').inert = true;
  if (document.activeElement?.closest?.('#held-tools')) document.activeElement.blur();
  save(); caption(); disturb();
}
function step(n) { // look at the next or previous thing, trip by trip
  if (!held) return;
  const order = [...things].sort((a, b) => a.it.trip.localeCompare(b.it.trip)), i = order.indexOf(held);
  pickUp(order[(i + n + order.length) % order.length]);
}
function turnOver() { if (held) { held.turn = (Math.round(held.turn / Math.PI) + 1) * Math.PI; play('lift', held.it); wake(); } }
function caption() {
  const t = held || hover, trips = new Set(things.map(t => t.it.trip)).size;
  title.textContent = t ? t.it.name : `${things.length} things from ${trips} trips`;
  if (held?.it.id) title.setAttribute('contenteditable', 'plaintext-only'); else title.removeAttribute('contenteditable');
  $('#caption p').textContent = held ? `${t.it.trip}. ${held.it.id ? 'Click the name to change it.' : 'Drag to turn it around.'}` : t ? t.it.trip
    : touch ? 'Drag things around. Tap one to pick it up.' : 'Drag things around. Click one to pick it up.';
}

function setMouse(e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = e.pointerType !== 'touch'; }
glCanvas.addEventListener('pointerdown', e => {
  if (e.button || drag || sweep) return;
  wakeAudio(); setMouse(e); document.activeElement?.blur();
  glCanvas.setPointerCapture(e.pointerId);
  const t = held || pick(e.clientX, e.clientY);
  if (!t) { const [x, y] = onPlane(look(e.clientX, e.clientY), 0); sweep = { id: e.pointerId, x, y }; glCanvas.classList.add('dragging'); return; }
  if (t.fly) return;
  drag = { id: e.pointerId, t, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, time: e.timeStamp, vx: 0, vy: 0 };
  if (!held) {
    const [x, y] = onPlane(look(e.clientX, e.clientY), t.a), c = Math.cos(t.r), s = Math.sin(t.r), dx = x - t.x - t.ox, dy = y - t.y - t.oy;
    drag.gx = dx * c + dy * s; drag.gy = dy * c - dx * s; setHover(t);
  }
});
glCanvas.addEventListener('pointermove', e => {
  setMouse(e);
  if (sweep?.id === e.pointerId) return brush(e);
  if (!drag) { if (!held && mouse.in) setHover(pick(e.clientX, e.clientY)); wake(); return; }
  if (e.pointerId !== drag.id) return;
  const t = drag.t, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
    drag.moved = true; glCanvas.classList.add('dragging');
    if (!held) { pullOut(t); t.z = rank++; ungroup(); disturb(); }
  }
  const dt = Math.max(4, e.timeStamp - drag.time); drag.x = e.clientX; drag.y = e.clientY; drag.time = e.timeStamp;
  drag.vx = drag.vx * .5 + dx / S * 8.33 / dt * .5; drag.vy = drag.vy * .5 - dy / S * 8.33 / dt * .5;
  if (held) { t.turn += dx * .011; t.tip += dy * .011; wake(); return; }
  // Keep the same spot of it under the pointer, and let the rest swing behind
  const [x, y] = onPlane(look(e.clientX, e.clientY), 0), c = Math.cos(t.r), s = Math.sin(t.r), gx = drag.gx * c - drag.gy * s, gy = drag.gx * s + drag.gy * c;
  const mx = dx / S, my = -dy / S;
  t.r += clamp((gx * my - gy * mx) / (gx * gx + gy * gy + t.R * t.R * .8) * .45, -.2, .2);
  t.x = x - gx; t.y = y - gy; keepIn(t);
  wake();
});
// A drag from an empty spot is your hand sweeping across the table
function brush(e) {
  const [x, y] = onPlane(look(e.clientX, e.clientY), 0), mx = clamp(x - sweep.x, -60, 60), my = clamp(y - sweep.y, -60, 60);
  sweep.x = x; sweep.y = y; let hit = false;
  for (const t of things) {
    const dx = x - t.x, dy = y - t.y;
    if (t.fly || Math.hypot(dx, dy) > t.R + 40) continue;
    const c = Math.cos(t.r), s = Math.sin(t.r); let n = 0, ox = 0, oy = 0;
    for (const [a, b] of [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30]]) { const px = dx + a, py = dy + b; if (t.shape.inside(px * c + py * s, py * c - px * s)) { n++; ox += px; oy += py; } }
    if (!n) continue;
    hit = true; const k = n / 5 * .16;
    t.vx += mx * k; t.vy += my * k; t.vr += (ox / n * my - oy / n * mx) / (t.R * t.R) * k * 1.4;
  }
  if (hit) { if (groups) ungroup(); disturb(); }
}
function drop(e) {
  if (sweep?.id === e.pointerId) { sweep = null; glCanvas.classList.remove('dragging'); save(); return; }
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag, t = d.t; drag = null; glCanvas.classList.remove('dragging');
  const flick = e.timeStamp - d.time < 60;
  if (held) {
    if (d.moved) { t.turn = Math.round((t.turn + (flick ? d.vx * .16 : 0)) / Math.PI) * Math.PI; t.tip = 0; }
    else if (e.type === 'pointerup') putBack();
  } else if (!d.moved) { if (e.type === 'pointerup') pickUp(t); }
  else {
    if (flick) { t.vx = clamp(d.vx, -16, 16); t.vy = clamp(d.vy, -16, 16); t.vr = clamp(d.vx * .004, -.05, .05); }
    hover = null; caption(); disturb(); save();
  }
  wake();
}
for (const n of ['pointerup', 'pointercancel']) glCanvas.addEventListener(n, drop);
glCanvas.addEventListener('pointerleave', () => { mouse.in = false; if (!drag && !held) setHover(null); wake(); });
glCanvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (held) { held.turn += clamp(e.deltaY, -60, 60) * .006; clearTimeout(held.snap); const t = held; t.snap = setTimeout(() => { t.turn = Math.round(t.turn / Math.PI) * Math.PI; wake(); }, 260); }
  else if (hover) { hover.r -= clamp(e.deltaY, -60, 60) * .003; dirty = 3; clearTimeout(save.t); save.t = setTimeout(save, 300); }
  wake();
}, { passive: false });
addEventListener('keydown', e => {
  if (e.target === title) { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); title.blur(); } return; }
  if (!held) return;
  if (e.key === 'Escape') putBack();
  if (e.key === 'ArrowRight') step(1);
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); turnOver(); }
});

/* Your own photos, kept in this browser */
const store = (mode, f) => new Promise((ok, no) => {
  const o = indexedDB.open('trip-pile', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('photos', { keyPath: 'id' });
  o.onerror = () => no(o.error);
  o.onsuccess = () => { const tx = o.result.transaction('photos', mode), r = f(tx.objectStore('photos')); tx.oncomplete = () => { o.result.close(); ok(r.result); }; tx.onerror = () => no(tx.error); };
});
const own = p => Object.assign((p.cut ? cutout : photo)(URL.createObjectURL(p.blob), p.name, 'Your own', ''), { id: p.id, kind: p.cut ? 'Magnets' : 'Photos' });
async function addPhotos(files) {
  let bad = 0;
  for (const f of files) {
    try {
      const im = await loadImage(URL.createObjectURL(f)), k = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight)), c = canvas(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k)), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(im, 0, 0, c.width, c.height);
      // See-through corners mean it is a cut-out, so it becomes a magnet
      const cut = [[0, 0], [c.width - 1, 0], [0, c.height - 1], [c.width - 1, c.height - 1]].filter(p => g.getImageData(...p, 1, 1).data[3] < 20).length > 1;
      const p = { id: 'own-' + Date.now() + Math.random().toString(36).slice(2, 6), name: f.name.replace(/\.[^.]+$/, ''), cut, blob: await new Promise(r => c.toBlob(r, cut ? 'image/png' : 'image/jpeg', .9)) };
      const t = await make(own(p)); things.push(t);
      t.x = rand(-110, 110); t.y = rand(-70, 70); t.r = rand(-.35, .35); t.z = rank++;
      Object.assign(t.v, { x: t.x, y: t.y - 200, z: 800, r: t.r + 1, rx: .6 }); send(t, 0); if (t.fly) t.fly.hop = 0;
      await store('readwrite', s => s.put(p)).catch(() => {});
    } catch { bad++; }
  }
  if (groups) sortBy(groups); save(); caption(); disturb();
  if (bad) $('#caption p').textContent = `${bad === 1 ? 'One file' : bad + ' files'} could not be opened. Use JPG, PNG or WebP.`;
}
async function remove() {
  const t = held; if (!t?.it.id) return;
  putBack(); things.splice(things.indexOf(t), 1); t.key.parentElement.remove(); unload(t); if (lifter === t) lifter = null; if (hover === t) hover = null;
  await store('readwrite', s => s.delete(t.it.id)).catch(() => {});
  if (groups) sortBy(groups); save(); caption(); disturb();
}
title.addEventListener('blur', async () => {
  const t = held, name = title.textContent.trim();
  if (!t?.it.id || !name || name === t.it.name) return caption();
  t.it.name = name; t.key.textContent = `${name}, ${t.it.trip}`; caption();
  const p = await store('readonly', s => s.get(t.it.id)).catch(() => {});
  if (p) await store('readwrite', s => s.put({ ...p, name })).catch(() => {});
});
$('#files').addEventListener('change', e => { addPhotos([...e.target.files]); e.target.value = ''; });
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); addPhotos([...e.dataTransfer.files]); });
addEventListener('paste', e => { const f = [...e.clipboardData.files]; if (f.length) addPhotos(f); });

function showSound() { const b = $('#sound'); b.textContent = soundOn ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', soundOn); }
document.addEventListener('click', e => {
  const act = e.target.closest('[data-do]')?.dataset.do; if (!act) return;
  if (act === 'sound') { soundOn = !soundOn; try { localStorage.setItem('trip-pile-sound', soundOn ? 'on' : 'off'); } catch {} showSound(); }
  wakeAudio();
  ({ pile: () => toss(), trip: () => sortBy('trip'), kind: () => sortBy('kind'), add: () => $('#files').click(), turn: turnOver, back: putBack, next: () => step(1), prev: () => step(-1), remove })[act]?.();
});
addEventListener('resize', () => {
  const w = VW, h = VH; size(); if (!things.length || !W || !H) return;
  if (groups) sortBy(groups, true); else for (const t of things) { t.x *= VW / w; t.y *= VH / h; keepIn(t); }
  disturb();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { theme(); wake(); });

/* Motion, in fixed steps of 1/120 s */
const ease = u => u * u * (3 - 2 * u);
function spring(t, k, goal, stiff, damp) { t.d[k] = (t.d[k] + (goal - t.v[k]) * stiff) * damp; t.v[k] += t.d[k]; }
// A point z above the table that looks like it is right over (x, y)
function above(x, y, z) { const f = z / cam.pos[2]; return [x + (cam.pos[0] - x) * f, y + (cam.pos[1] - y) * f]; }
function land(t, speed) { if (speed > .5) play('land', t.it, clamp(speed / 7, .1, 1)); }
function move(t) {
  const v = t.v, d = t.d, rx = Math.atan(t.c), ry = -Math.atan(t.b), before = v.z;
  spring(t, 's', t === held || t.fly ? 1 : t === hover && !drag?.moved ? 1.2 : drag?.t === t ? 1.1 : 1, .03, .8);
  if (t === held) {
    const { w, h } = t.it, fit = Math.max(h / (.54 * 2 * FOV), w / (.8 * 2 * FOV * cam.aspect), 330), p = cam.pos.map((c, i) => c + cam.fwd[i] * fit - cam.up[i] * fit * FOV * .02);
    const mx = drag || !mouse.in ? 0 : (mouse.x / W - .5), my = drag || !mouse.in ? 0 : (mouse.y / H - .5);
    spring(t, 'x', p[0], .012, .84); spring(t, 'y', p[1], .012, .84); spring(t, 'z', p[2], .012, .84); spring(t, 'r', 0, .014, .84);
    spring(t, 'rx', TILT + my * .5 + t.tip, .016, .86); spring(t, 'ry', t.turn + mx * .7, .016, .86);
  } else if (drag?.t === t && drag.moved) {
    const [x, y] = above(t.x, t.y, CARRY);
    spring(t, 'x', x, .2, .55); spring(t, 'y', y, .2, .55); spring(t, 'z', CARRY, .03, .8); spring(t, 'r', t.r, .06, .8);
    spring(t, 'rx', TILT * .6 + clamp(-d.y * .05, -.5, .5), .03, .84); spring(t, 'ry', clamp(d.x * .05, -.5, .5), .03, .84);
  } else if (t.fly) {
    const f = t.fly;
    if (f.wait > 0) { f.wait--; return true; }
    f.u = Math.min(1, f.u + 1 / f.time); const u = f.u, e = ease(u), z = t.a + 1;
    v.x = f.from.x + (t.x - f.from.x) * e; v.y = f.from.y + (t.y - f.from.y) * e; v.r = f.from.r + (t.r - f.from.r) * e;
    v.z = f.from.z + (z - f.from.z) * (f.hop ? u : u * u) + f.hop * 4 * u * (1 - u);
    v.rx = f.from.rx + (rx - f.from.rx) * e; v.ry = f.from.ry + (ry - f.from.ry) * e; v[f.axis] += f.spin * TAU * e;
    if (u === 1) { v[f.axis] -= f.spin * TAU; for (const k in d) d[k] = 0; d.z = -1; d.rx = rand(-.02, .02); d.ry = rand(-.02, .02); t.fly = null; land(t, before - v.z + 1); }
    return true;
  } else if (t === hover) {
    // Rise out of the pile, straighten up and face the pointer
    const [x, y] = above((t.x + t.ox) * 1.04, (t.y + t.oy) * 1.04, HOVER), q = toScreen(t.x + t.ox, t.y + t.oy, 0), over = mouse.in;
    const mx = over ? clamp((mouse.x / W * 2 - 1 - q[0]) * W / S / t.it.w, -1, 1) : .35, my = over ? clamp((1 - mouse.y / H * 2 - q[1]) * H / S / t.it.h, -1, 1) : .3;
    spring(t, 'x', x, .02, .82); spring(t, 'y', y, .02, .82); spring(t, 'z', HOVER, .02, .82); spring(t, 'r', t.r * .3, .016, .84);
    spring(t, 'rx', TILT - my * .38, .022, .85); spring(t, 'ry', mx * .42, .022, .85);
  } else {
    spring(t, 'x', t.x + t.ox, .05, .78); spring(t, 'y', t.y + t.oy, .05, .78); spring(t, 'r', t.r + t.or, .05, .78);
    if (v.z > t.a + .05 || d.z > 0) { d.z -= .16; v.z += d.z; }
    if (v.z < t.a + .05 && d.z <= 0) { const hit = -d.z; if (hit > .8) land(t, hit); v.z += (t.a - v.z) * (hit > .5 ? 1 : .25); d.z = hit > 1.4 ? hit * .22 : 0; }
    spring(t, 'rx', rx, .05, .8); spring(t, 'ry', ry, .05, .8);
  }
  if (calm) for (const k in d) d[k] *= .5;
  return Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) > .012 || Math.abs(d.r) + Math.abs(d.rx) + Math.abs(d.ry) + Math.abs(d.s) > .00012 || (t !== hover && t !== held && !drag && Math.abs(v.z - t.a) > .1);
}
function frame(now) {
  const gap = now - last, steps = clamp(Math.round(gap / 8.33), 1, 5); last = now;
  let busy = false;
  for (const t of things) {
    if (!t.vx && !t.vy && !t.vr) continue;
    for (let i = 0; i < steps; i++) { t.x += t.vx; t.y += t.vy; t.r += t.vr; t.vx *= .93; t.vy *= .93; t.vr *= .92; keepIn(t); }
    if (Math.hypot(t.vx, t.vy) < .03) { t.vx = t.vy = t.vr = 0; save(); }
    dirty = Math.max(dirty, 2);
  }
  // Others stay aside until the lifted thing is back down, then slide over it again
  const up = hover && !hover.fly && !held && !drag?.moved ? hover : lifter && lifter !== held && lifter.v.z > lifter.a + 10 ? lifter : null;
  if (up !== lifter) { lifter = up; shove(up); dirty = 3; }
  if (dirty) { dirty--; settle(); busy = true; }
  for (let i = 0; i < steps; i++) {
    let any = false;
    for (const t of things) if (move(t)) any = true;
    const f = (held ? 1 : 0) - focus; focus += f * (calm ? 1 : .045); if (Math.abs(f) > .003) any = true; else focus = held ? 1 : 0;
    const gx = mouse.in && !calm ? (mouse.x / W - .5) * 70 : 0, gy = mouse.in && !calm ? (.5 - mouse.y / H) * 50 : 0;
    drift[0] += (gx - drift[0]) * .03; drift[1] += (gy - drift[1]) * .03; if (Math.hypot(gx - drift[0], gy - drift[1]) > .2) any = true;
    if (i === steps - 1 && any) busy = true;
  }
  aim(VH, W / H, ...drift);
  for (const t of things) {
    // Paper bends back against the air when it moves fast
    const free = t.v.z > t.a + 4, air = t.it.curl && !t.it.thick ? clamp(-t.d.z * .00004 - Math.hypot(t.d.x, t.d.y) * .000006, -.0006, .0006) : 0;
    t.flex += ((free ? air : 0) - t.flex) * .2;
    const k = t.load && !free ? .25 : 1; t.k = t.k === undefined ? k : t.k + (k - t.k) * .15; if (Math.abs(k - t.k) > .02) busy = true;
    t.bend = [t.curl[0] * t.k + t.flex, t.curl[1] * t.k + t.flex * .4];
    t.m = pose(t.v.x, t.v.y, t.v.z, t.v.rx, t.v.ry, t.v.r, t.v.s);
  }
  const lead = things.filter(t => t !== held && (t === hover || (drag?.moved && drag.t === t)));
  // A thing going back down stays in front until the blur has cleared
  render(things.filter(t => t !== held && !lead.includes(t)), lead, held, focus, Math.hypot(VW, VH) * .54);
  // Lower the sharpness if this machine struggles
  slow = busy && gap > 26 && gap < 200 ? slow + 1 : Math.max(0, slow - .5);
  if (slow > 40 && quality > .5) { quality *= .8; slow = 0; const w = drift; size(); aim(VH, W / H, ...w); busy = true; }
  running = busy || !!drag?.moved;
  if (running) requestAnimationFrame(frame);
}
function wake() { if (!running && things.length) { running = true; last = performance.now() - 8; requestAnimationFrame(frame); } }

(async () => {
  try { if (!gl) throw new Error('no WebGL'); setupGL(); } catch (e) {
    console.error(e); title.textContent = 'The pile needs WebGL'; $('#caption p').textContent = 'Turn on hardware acceleration in your browser settings, then reload.'; $('#tools').hidden = true; return;
  }
  size(); showSound();
  const mine = await store('readonly', s => s.getAll()).catch(() => []);
  const made = await Promise.allSettled([...ITEMS, ...mine.map(own)].map(make));
  for (const m of made) m.status === 'fulfilled' ? things.push(m.value) : console.error(m.reason);
  if (!restore()) toss(true);
  caption(); glCanvas.classList.add('ready');
})();
