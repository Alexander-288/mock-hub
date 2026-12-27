// Turns a drawing or picture into something 3D: a printed front and back, a relief map, and a mesh with real edges
const PAD = 2; // empty border around each shape, in table units
const PX = Math.min(4, 2 + devicePixelRatio); // print sharpness, pixels per unit

const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not open ' + src)); i.src = src; });
async function svgImage(w, h, k, inner) {
  const W = w + PAD * 2, H = h + PAD * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * k)}" height="${Math.round(H * k)}" viewBox="${-PAD} ${-PAD} ${W} ${H}" font-family="Bahnschrift, 'DIN Alternate', 'Avenir Next', sans-serif">${inner}</svg>`;
  return loadImage('data:image/svg+xml,' + encodeURIComponent(svg));
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

let grainTile;
function grain() {
  if (grainTile) return grainTile;
  grainTile = canvas(256, 256);
  const g = grainTile.getContext('2d'), d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + (Math.random() + Math.random() - 1) * 110; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  return grainTile;
}
// Makes a flat drawing feel like a print: light falloff and film grain
function develop(g, [x, y, w, h]) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.globalCompositeOperation = 'soft-light';
  let f = g.createLinearGradient(x, y, x + w * .7, y + h);
  f.addColorStop(0, 'rgba(255,236,200,.55)'); f.addColorStop(.5, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(20,20,70,.5)');
  g.fillStyle = f; g.fillRect(x, y, w, h);
  g.globalCompositeOperation = 'multiply';
  f = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * .35, x + w / 2, y + h / 2, Math.hypot(w, h) * .58);
  f.addColorStop(0, 'rgba(60,50,60,0)'); f.addColorStop(1, 'rgba(60,50,60,.4)');
  g.fillStyle = f; g.fillRect(x, y, w, h);
  g.globalCompositeOperation = 'overlay'; g.globalAlpha = .2; const film = g.createPattern(grain(), 'repeat'); film.setTransform(new DOMMatrix().scale(1.2 / PX)); g.fillStyle = film; g.fillRect(x, y, w, h);
  g.restore();
}

const escapeText = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
function noteSvg(it) {
  if (!it.note) return '';
  const size = Math.max(8, Math.min(17, it.w * .085)), most = Math.max(5, it.w * .72 / (size * .56)), max = Math.min(most, it.note.length / Math.ceil(it.note.length / most) + 3), lines = [''];
  for (const word of it.note.split(' ')) (lines.at(-1) + word).length > max ? lines.push(word) : lines[lines.length - 1] += (lines.at(-1) && ' ') + word;
  return `<g transform="rotate(-3 ${it.w / 2} ${it.h / 2})" text-anchor="middle" font-family="'Segoe Print', 'Bradley Hand', 'Chalkboard SE', cursive" font-size="${size}" fill="${it.dark ? '#f1ebdc' : '#2a4653'}">${lines.map((l, i) => `<text x="${it.w / 2}" y="${it.h / 2 + (i - (lines.length - 1) / 2) * size * 1.5 + size * .35}">${escapeText(l.trim())}</text>`).join('')}</g>`;
}

// Distance from every inside pixel to the nearest edge (Felzenszwalb and Huttenlocher)
function distances(inside, w, h) {
  const INF = 1e9, d = new Float32Array(w * h), n = Math.max(w, h), f = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  for (let i = 0; i < d.length; i++) d[i] = inside[i] > 127 ? INF : 0;
  const line = (start, step, len) => {
    for (let q = 0; q < len; q++) f[q] = d[start + q * step];
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1);
      v[++k] = q; z[k] = s; z[k + 1] = INF;
    }
    for (let q = 0, j = 0; q < len; q++) { while (z[j + 1] < q) j++; d[start + q * step] = (q - v[j]) ** 2 + f[v[j]]; }
  };
  for (let x = 0; x < w; x++) line(x, w, h);
  for (let y = 0; y < h; y++) line(y * w, 1, w);
  for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]);
  return d;
}
function soften(a, w, h, r) {
  if (r < 1) return a;
  const t = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]; if (x - r > 0) s -= a[y * w + x - r - 1]; if (x >= 0) t[y * w + x] = s / (2 * r + 1); } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += t[(y + r) * w + x]; if (y - r > 0) s -= t[(y - r - 1) * w + x]; if (y >= 0) a[y * w + x] = s / (2 * r + 1); } }
  }
  return a;
}

async function shape(it) {
  const pic = it.img && await loadImage(it.img);
  if (pic) {
    const k = it.size / Math.max(pic.naturalWidth, pic.naturalHeight), b = it.cut ? 0 : 18;
    it.w = Math.round(pic.naturalWidth * k) + b; it.h = Math.round(pic.naturalHeight * k) + b;
    if (!it.cut) { it.d = `M0 0H${it.w}V${it.h}H0Z`; it.print = [9, 9, it.w - 18, it.h - 18]; }
  }
  const { w, h } = it, FW = w + PAD * 2, FH = h + PAD * 2;

  // Prints
  const front = canvas(Math.round(FW * PX), Math.round(FH * PX)), g = front.getContext('2d');
  const back = canvas(front.width, front.height), gb = back.getContext('2d');
  g.scale(PX, PX); g.translate(PAD, PAD);
  if (it.cut) {
    const one = canvas(1, 1), o = one.getContext('2d', { willReadFrequently: true });
    o.drawImage(pic, 0, 0, 1, 1);
    const [r, gg, b] = o.getImageData(0, 0, 1, 1).data;
    it.fill = it.edge = `rgb(${r},${gg},${b})`;
    g.fillStyle = it.fill; g.fillRect(-PAD, -PAD, FW, FH); g.drawImage(pic, 0, 0, w, h);
  } else {
    g.fillStyle = it.fill; g.fillRect(-PAD, -PAD, FW, FH);
    if (pic) g.drawImage(pic, ...it.print);
    else g.drawImage(await svgImage(w, h, PX, it.art), -PAD, -PAD, FW, FH);
    if (it.print && !pic) develop(g, it.print);
  }
  gb.fillStyle = it.back; gb.fillRect(0, 0, back.width, back.height);
  if (it.note) gb.drawImage(await svgImage(w, h, PX, noteSvg(it)), 0, 0, back.width, back.height);

  // Outline and relief
  const q = Math.max(w, h) > 150 ? 2 : 3, mw = Math.round(FW * q), mh = Math.round(FH * q);
  const mc = canvas(mw, mh), m = mc.getContext('2d', { willReadFrequently: true });
  if (it.cut) m.drawImage(pic, PAD * q, PAD * q, w * q, h * q);
  else { m.setTransform(q, 0, 0, q, PAD * q, PAD * q); m.fill(new Path2D(it.d), 'evenodd'); m.setTransform(1, 0, 0, 1, 0, 0); }
  const md = m.getImageData(0, 0, mw, mh).data, mask = new Uint8Array(mw * mh);
  for (let i = 0; i < mask.length; i++) mask[i] = md[i * 4 + 3];
  const relief = new Float32Array(mask.length);
  if (it.dome) {
    const d = distances(mask, mw, mh), R = Math.min(it.dome[0] * q, d.reduce((a, b) => Math.max(a, b), 1));
    for (let i = 0; i < d.length; i++) { const t = 1 - Math.min(1, d[i] / R); relief[i] = it.dome[1] * Math.sqrt(1 - t * t); }
    soften(relief, mw, mh, Math.round(Math.min(R * .12, 3 * q)));
  }
  const bump = Float32Array.from(relief);
  if (it.emboss) {
    m.clearRect(0, 0, mw, mh); m.drawImage(front, 0, 0, mw, mh);
    const p = m.getImageData(0, 0, mw, mh).data, l = new Float32Array(mask.length);
    for (let i = 0; i < l.length; i++) l[i] = (p[i * 4] * .3 + p[i * 4 + 1] * .59 + p[i * 4 + 2] * .11) / 255;
    soften(l, mw, mh, 1);
    for (let i = 0; i < l.length; i++) bump[i] += l[i] * it.emboss;
  }
  if (it.fold) for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const e = Math.abs(x / mw - it.fold) * FW; if (e < 5) bump[y * mw + x] += (5 - e) * .16; }
  const map = new Uint8Array(mask.length * 4);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const i = y * mw + x, dx = (bump[y * mw + Math.min(mw - 1, x + 1)] - bump[y * mw + Math.max(0, x - 1)]) * q / 2;
    const dy = (bump[Math.min(mh - 1, y + 1) * mw + x] - bump[Math.max(0, y - 1) * mw + x]) * q / 2, n = 127 / Math.hypot(dx, dy, 1);
    map[i * 4] = 128 - dx * n; map[i * 4 + 1] = 128 + dy * n; map[i * 4 + 2] = 255; map[i * 4 + 3] = mask[i];
  }

  // Mesh. Each corner is x, y, z, u, v, normal x, normal y, part (0 front, 1 back, 2 edge)
  const T = it.thick || 1.2, out = [], X = u => u * FW - FW / 2, Y = v => FH / 2 - v * FH;
  const lift = (u, v) => relief[Math.min(mh - 1, Math.floor(v * mh)) * mw + Math.min(mw - 1, Math.floor(u * mw))];
  const nx = Math.ceil(FW / (it.dome ? 4 : 9)), ny = Math.ceil(FH / (it.dome ? 4 : 9));
  for (const part of [0, 1]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) { const u = (i + a) / nx, v = (j + b) / ny; out.push(X(u), Y(v), part ? 0 : T + lift(u, v), u, v, 0, 0, part); }
  // Height of the front mesh at a point, so the edge meets it exactly
  const rim = (u, v) => {
    const x = Math.min(nx - 1, Math.floor(u * nx)), y = Math.min(ny - 1, Math.floor(v * ny)), a = u * nx - x, b = v * ny - y, l = (i, j) => lift((x + i) / nx, (y + j) / ny);
    return T + (a + b < 1 ? l(0, 0) + a * (l(1, 0) - l(0, 0)) + b * (l(0, 1) - l(0, 0)) : l(1, 1) + (1 - a) * (l(0, 1) - l(1, 1)) + (1 - b) * (l(1, 0) - l(1, 1)));
  };
  // Walk the outline cell by cell and stand a small wall on every piece of it
  const at = (x, y) => mask[y * mw + x];
  for (let y = 0; y < mh - 1; y++) for (let x = 0; x < mw - 1; x++) {
    const c = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)], cut = [];
    for (let e = 0; e < 4; e++) {
      const p = c[e], n = c[(e + 1) % 4];
      if ((p > 127) === (n > 127)) continue;
      const t = (127.5 - p) / (n - p);
      cut.push([[x + t, y], [x + 1, y + t], [x + 1 - t, y + 1], [x, y + 1 - t]][e]);
    }
    const gx = c[0] + c[3] - c[1] - c[2], gy = c[0] + c[1] - c[2] - c[3], gl = Math.hypot(gx, gy) || 1;
    for (let k = 0; k + 1 < cut.length; k += 2) {
      const [a, b] = [cut[k], cut[k + 1]].map(p => [(p[0] + .5) / mw, (p[1] + .5) / mh]);
      for (const [p, z] of [[a, 0], [b, 0], [a, rim(...a)], [a, rim(...a)], [b, 0], [b, rim(...b)]]) out.push(X(p[0]), Y(p[1]), z, p[0], p[1], gx / gl, -gy / gl, 2);
    }
  }

  // Points used to feel what is underneath
  const samples = [], sx = Math.max(4, Math.round(w / 15)), sy = Math.max(4, Math.round(h / 15));
  const inside = (lx, ly) => { const x = Math.floor((lx + FW / 2) * q), y = Math.floor((FH / 2 - ly) * q); return x >= 0 && y >= 0 && x < mw && y < mh && mask[y * mw + x] > 127; };
  const top = (lx, ly) => T + relief[Math.floor((FH / 2 - ly) * q) * mw + Math.floor((lx + FW / 2) * q)];
  for (let j = 0; j <= sy; j++) for (let i = 0; i <= sx; i++) { const lx = (i / sx - .5) * (w - 2), ly = (j / sy - .5) * (h - 2); if (inside(lx, ly)) samples.push([lx, ly]); }
  return { w, h, T, front, back, map, mw, mh, mesh: new Float32Array(out), samples, inside, top };
}
