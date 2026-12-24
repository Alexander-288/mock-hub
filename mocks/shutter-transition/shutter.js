const scenes = [
  { name: 'Pear', file: 'pear' },
  { name: 'Moka pot', file: 'moka-pot' },
  { name: 'Table lamp', file: 'lamp' },
];

const $ = id => document.getElementById(id);
const view = $('view');
const lens = createLens(view);
const dark = matchMedia('(prefers-color-scheme: dark)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const light = () => (dark.matches ? 'evening' : 'day');
const REST = [1, 7.4, 0, 1];
let current = 0, busy = false, queued = false, shown;

// Keyframes: [time, value], smoothed between points
const track = (...keys) => t => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i], [t0, v0] = keys[i - 1];
    if (t <= t1) {
      const p = (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * p * p * (3 - 2 * p);
    }
  }
  return keys.at(-1)[1];
};

// The whole transition, in ms. Change these to change the feel.
const END = 1550;
const old = {
  zoom: track([0, 1], [420, 1.13], [980, 1.42]),
  focus: track([0, 7.4], [170, 5.5], [330, 8.0], [430, 7.4]), // hunts, then locks
  blur: track([0, 0], [170, .10], [430, .06], [980, .03]),
  light: track([430, 1], [980, .92]),
};
const fresh = {
  zoom: track([380, 1.24], [1450, 1]),
  focus: track([380, 4.6], [960, 6.0], [1210, 7.7], [1380, 7.4]),
  blur: track([380, .12], [1210, .07], [END, 0]),
  light: track([380, 1.12], [1100, 1]),
};
const iris = track([370, 1], [980, 0]);
const glass = track([370, 1], [760, .9], [1060, 0]);

const pick = (set, t) => [set.zoom(t), set.focus(t), set.blur(t), set.light(t)];

const cache = {};
const load = (i, mode) => cache[i + mode] ??=
  lens.load(`assets/${scenes[i].file}-${mode}.webp`, `assets/${scenes[i].file}-depth.webp`);

const still = () => shown && lens.draw({ a: shown, b: shown, lensA: REST, lensB: REST, iris: 1, glass: 0, fade: 0 });

function render(t, a, b) {
  lens.draw({ a, b, lensA: pick(old, t), lensB: pick(fresh, t), iris: iris(t), glass: glass(t), fade: 0 });
}

function label(i) {
  document.body.dataset.scene = i;
  $('name').textContent = scenes[i].name;
  view.setAttribute('aria-label', scenes[i].name);
}

function play(length, frame) {
  return new Promise(done => {
    let start;
    const tick = now => {
      start ??= now;
      const t = Math.min(now - start, length);
      frame(t);
      t < length ? requestAnimationFrame(tick) : done();
    };
    requestAnimationFrame(tick);
  });
}

const dissolve = (a, b, ms) => play(ms, t =>
  lens.draw({ a, b, lensA: REST, lensB: REST, iris: 1, glass: 0, fade: t / ms }));

async function shoot() {
  if (busy) { queued = true; return; }
  busy = true;
  const next = (current + 1) % scenes.length;
  const from = shown, to = await load(next, light());
  if (calm.matches) {
    label(next);
    await dissolve(from, to, 250);
  } else {
    const speed = $('slow').checked ? .2 : 1;
    let named = false;
    await play(END / speed, t => {
      if (!named && t * speed > 650) { named = true; label(next); }
      render(t * speed, from, to);
    });
  }
  current = next;
  shown = to;
  still();
  busy = false;
  if (queued) { queued = false; shoot(); }
}

// Day turns to evening when the theme changes
async function relight() {
  if (busy) return setTimeout(relight, 300);
  const to = await load(current, light());
  if (busy || to === shown) return;
  busy = true;
  await dissolve(shown, to, 600);
  shown = to;
  still();
  busy = false;
}

async function begin() {
  shown = await load(0, light());
  still();
  view.classList.add('ready');
  $('shutter').addEventListener('click', shoot);
  addEventListener('resize', () => busy || still());
  dark.addEventListener('change', relight);
  // Fetch the rest quietly so the next shots start at once
  for (const mode of [light(), dark.matches ? 'day' : 'evening'])
    for (const i of [1, 2, 0]) await load(i, mode);
}

if (lens) begin();
else $('name').textContent = 'This mock needs WebGL 2';
