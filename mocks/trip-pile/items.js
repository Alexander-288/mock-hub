// The things in the pile. To use your own, put the picture in assets/ and add one of these to ITEMS:
//   photo('assets/beach.jpg', 'Name', 'Trip', 'Note on the back')
//   cutout('assets/magnet.png', 'Name', 'Trip', 'Note on the back')   (PNG with a see-through background)
// The size comes from the picture. Pass a last number to change it (longest side, about 200 for a photo).

const rect = (w, h, r = 2) => `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;
const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
// Ticket with a bite out of the top and bottom at x
const stub = (w, h, x, n = 7) => `M0 0H${x - n}A${n} ${n} 0 0 0 ${x + n} 0H${w}V${h}H${x + n}A${n} ${n} 0 0 0 ${x - n} ${h}H0Z`;
const text = (x, y, size, str, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${str}</text>`;
const bars = (x, y, w, h) => { let s = '', i = 0; for (let p = 0; p < w; i++) { const b = [1, 2, 1, 3, 1, 1, 2][i % 7]; s += `<path d="M${x + p} ${y}h${b}v${h}h${-b}z"/>`; p += b + [1, 2, 1, 1, 2][i % 5]; } return s; };

const PHOTO = { kind: 'Photos', fill: '#f8f8f4', back: '#ecebe4', rough: .2, curl: 1 };
function photo(img, name, trip, note = '', size = 210) { return { ...PHOTO, img, name, trip, note, size }; }
function cutout(img, name, trip, note = '', size = 115, kind = 'Magnets') { return { img, cut: true, name, trip, kind, note, size, back: '#2b2d30', dark: 1, thick: 5, dome: [6, 2.5], rough: .25 }; }
// Drawn stand-in photo
function drawn(scene, name, trip, note, w = 210, h = 156, foot = 0) {
  return { ...PHOTO, name, trip, note, w, h, d: rect(w, h), print: [9, 9, w - 18, h - 18 - foot],
    art: `<svg x="9" y="9" width="${w - 18}" height="${h - 18 - foot}" viewBox="0 0 ${w - 18} ${h - 18 - foot}">${scene}</svg>` };
}

const tram = `<path fill="#cfe3ea" d="M0 0h192v138H0z"/>
<path fill="#e3a64a" d="M0 0l52 26v84L0 138z"/><path fill="#d98583" d="M52 26l20 12v62l-20 10z"/>
<path fill="#5d93b5" d="M192 0l-50 26v84l50 28z"/><path fill="#f0e3c8" d="M142 26l-22 12v62l22 10z"/>
<path fill="#8a8f92" d="M0 138l72-38h48l72 38z"/><path stroke="#5c6163" stroke-width="2" d="M76 138l14-38M118 138l-14-38"/>
<path fill="#7c4a22" d="M8 30l12 5v25l-12-3zM30 39l10 4v21l-10-2zM8 80l12 0v36l-12 7zM30 80h10v26l-10 5z"/>
<path fill="#e9f0f0" d="M184 30l-12 5v25l12-3zM162 39l-9 4v21l9-2zM184 80h-12v36l12 7zM162 80h-9v26l9 5z"/>
<path stroke="#444" d="M0 8l192 14M97 44V16"/>
<rect x="70" y="46" width="54" height="66" rx="6" fill="#f4bd1d"/><path fill="#fbf4df" d="M70 60h54v22H70z"/>
<path fill="#31454d" d="M74 62h13v18H74zM90 62h14v18H90zM107 62h13v18h-13z"/><rect x="85" y="48" width="24" height="8" rx="1" fill="#26343a"/>
<circle cx="97" cy="93" r="5" fill="#fffbe2"/><path fill="#5a3a1c" d="M72 104h50v8H72z"/>`;
const bay = `<path fill="#f3b58f" d="M0 0h192v138H0z"/><path fill="#ea9a8c" d="M0 0h192v28H0z"/><path fill="#f8cf9f" d="M0 54h192v26H0z"/>
<circle cx="146" cy="52" r="10" fill="#fff0c4"/><path fill="#6d6a8e" d="M0 80q36-4 56-32 8-9 15-1 8 7 14-4 8-10 16 2 26 32 91 35z"/>
<path fill="#4f7f96" d="M0 79h192v59H0z"/><path stroke="#f8d7a8" stroke-width="2" d="M132 86h30M138 93h20M128 101h34M140 110h14M136 119h20"/>
<path fill="#f7f2e6" d="M58 96l12-20v20zM72 96V80l8 16zM54 98h30l-5 6H60z"/>
<path fill="#263f36" d="M0 138v-20q20-8 44 20zM16 128l4-68h4l2 68z"/><path fill="#30523f" d="M-14 62q4-22 34-24 32 0 36 22-16 8-34 5-20 5-36-3z"/>`;
const torii = `<path fill="#31573f" d="M0 0h138v192H0z"/><path fill="#46734b" d="M0 0h30v130H0zM112 0h26v120h-26z"/><path fill="#6f9a56" d="M44 0h52v70H44z"/>
<path fill="#c9c0ae" d="M10 192l46-86h26l46 86z"/><path stroke="#a59b88" stroke-width="2" d="M24 168h90M36 146h66M44 130h50M51 117h36"/>
${[[.3, '#a93a22'], [.45, '#bd4326'], [.66, '#d14e2a'], [1, '#e55c30']].map(([s, c]) => `<g transform="translate(69 ${108 + 62 * (s - .3)}) scale(${s})" fill="${c}"><path d="M-52-108Q0-98 52-108l3 10Q0-88-55-98zM-46-82h92v7h-92z"/><path d="M-41-98h9V22h-10zM41-98h-9V22h10z"/><path fill="#1f2a26" d="M-43 12h12v12h-12zM43 12H31v12h12zM-54-111Q0-101 54-111v4Q0-97-54-107z"/></g>`).join('')}`;
const lake = `<path fill="#a9d0e4" d="M0 0h192v138H0z"/><path fill="#8c9fae" d="M0 84L34 34l18 22 34-46 30 40 20-22 56 56z"/>
<path fill="#fbfdfd" d="M34 34l-12 18 10-4 6 8 14 0zM86 10L66 37l12-5 8 10 9-9 13 7zM136 28l-14 15 13-3 8 8 9-4z"/>
<path fill="#5d7c72" d="M0 84q50-22 96-6 46-16 96 6v8H0z"/><path fill="#3a7e8c" d="M0 88h192v50H0z"/><path fill="#5b99a2" d="M52 88l34 40 34-40z"/>
<path stroke="#b9dde0" d="M20 104h34M110 112h40M60 124h30"/>
<path fill="#1e4438" d="M10 138l14-68 14 68zM-8 138L6 84l14 54zM160 138l13-76 14 76zM178 138l12-56 12 56zM32 138l9-40 9 40z"/>`;
const lantern = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><circle r="25" fill="#ff9d3f" opacity=".2"/><ellipse rx="11" ry="15" fill="#ffb14e"/><ellipse rx="5" ry="15" fill="#ffd489"/><path fill="#2b1b1d" d="M-6-17H6v4H-6zM-6 13H6v4H-6z"/></g>`;
const alley = `<path fill="#1c2347" d="M0 0h152v140H0z"/><path fill="#33234a" d="M0 0l58 40v66L0 140z"/><path fill="#2a1d3c" d="M152 0L96 40v66l56 34z"/>
<path fill="#4b3b58" d="M0 140l58-34h38l56 34z"/><path fill="#e8903f" opacity=".55" d="M66 140l8-34h8l6 34z"/>
<path fill="#f2ad55" d="M8 62l18 6v34l-18 8zM34 70l12 4v22l-12 5zM144 64l-16 6v32l16 8zM118 72l-11 4v20l11 5z"/><path stroke="#33234a" stroke-width="2" d="M17 60v50M40 70v28M136 62v46M112 72v26M8 86h40M106 86h40"/>
${lantern(30, 42, .9)}${lantern(122, 40, 1)}${lantern(56, 58, .5)}${lantern(98, 58, .5)}<path fill="#0e0f22" d="M72 120q0-18 5-20a4 4 0 1 1 4 0q6 2 6 20z"/><path fill="#c23b3b" d="M62 100q15-20 32 0z"/>`;

const SARDINE = 'M4 32Q30 4 78 8Q112 10 132 26L156 8Q152 32 158 54L132 40Q108 60 72 58Q28 58 4 32Z';
const LEMON = 'M10 66Q4 58 12 54Q20 22 56 20Q88 20 98 48Q108 52 104 62Q98 64 96 70Q84 98 52 96Q22 94 10 66ZM54 24Q58 2 90 2Q86 24 60 26Z';
const DARUMA = 'M50 2C82 2 98 30 96 58C95 88 78 104 50 104C22 104 5 88 4 58C2 30 18 2 50 2Z';
const SHEEP = 'M20 38Q14 26 27 23Q30 10 44 15Q54 4 66 13Q80 6 87 18Q100 18 99 31Q110 40 100 50Q102 62 89 64L88 88H78L77 68H45L44 88H34L33 64Q24 64 22 54Q4 60 2 46Q4 34 20 38Z';
const KEYTAG = 'M35 0Q48 0 52 12L68 46Q71 54 68 62L62 120Q61 128 52 128H18Q9 128 8 120L2 62Q-1 54 2 46L18 12Q22 0 35 0ZM35 10A6 6 0 1 1 34.9 10Z';
const SHELL = 'M44 78Q36 82 30 76L32 68Q4 52 2 34Q4 24 12 24Q14 12 24 13Q30 2 40 6Q48 0 56 7Q68 4 70 15Q80 16 80 27Q88 30 85 40Q80 56 56 68L58 76Q52 82 44 78Z';
const cap = () => { let d = ''; for (let i = 0; i < 84; i++) { const a = i / 84 * 2 * Math.PI, r = 27 + 2.2 * Math.cos(i / 84 * 21 * 2 * Math.PI); d += `${i ? 'L' : 'M'}${(30 + r * Math.cos(a)).toFixed(1)} ${(30 + r * Math.sin(a)).toFixed(1)}`; } return d + 'Z'; };

const tile = `<path fill="#f5f4ec" d="M4 4h82v82H4z"/><g fill="#22599a">${[0, 90, 180, 270].map(a => `<g transform="rotate(${a} 45 45)"><path d="M45 41Q34 28 45 12Q56 28 45 41z"/><path d="M4 4h22Q24 24 4 26z"/><path fill="none" stroke="#22599a" stroke-width="2.5" d="M28 8Q30 28 8 28"/><circle cx="61" cy="29" r="3.5"/></g>`).join('')}</g><circle cx="45" cy="45" r="5" fill="#e6a92e"/>`;

const ITEMS = [
  drawn(tram, 'The 28 going uphill', 'Lisbon', 'We walked. It was still faster.', 210, 156),
  drawn(bay, 'Last evening by the water', 'Naples', 'Ate a whole pizza on that wall.', 210, 156),
  drawn(torii, 'Gates before breakfast', 'Kyoto', 'Up at 5. Nobody there but cats.', 156, 210),
  drawn(lake, 'The lake at the top', 'Tatras', 'Four hours up. Cold feet, no regrets.', 210, 156),
  drawn(alley, 'Lost after dinner', 'Kyoto', 'Best wrong turn of the trip.', 170, 196, 38),
  { name: 'Boarding pass', trip: 'Lisbon', kind: 'Tickets', note: 'Window seat, slept through all of it.', w: 236, h: 98, d: stub(236, 98, 170), fill: '#f6f8f8', back: '#e5ebeb',
    art: `<path fill="#1d6a78" d="M0 0h163a7 7 0 0 0 7 7 7 7 0 0 0 7-7h59v20H0z"/><g fill="#fff">${text(12, 14, 10, 'Ostrich Air')}${text(184, 14, 9, 'Seat 14A')}</g><g fill="#12323a">${text(12, 54, 28, 'KRK', 'font-weight="700"')}${text(104, 54, 28, 'LIS', 'font-weight="700"')}<path d="M70 46l22-1-10-9h5l13 9q5 2 0 4l-13 7h-5l8-6-20 0z"/>${text(12, 72, 8, 'Gate 7')}${text(56, 72, 8, 'Boards 06:15')}${bars(12, 78, 144, 13)}${text(184, 44, 17, 'LIS', 'font-weight="700"')}${text(184, 58, 8, 'Gate 7')}${bars(184, 68, 42, 20)}</g><path stroke="#9db0b2" stroke-dasharray="3 3" d="M170 24v66"/>` },
  { name: 'Metro day ticket', trip: 'Lisbon', kind: 'Tickets', note: 'Used 9 times in one day.', w: 124, h: 74, d: rect(124, 74, 6), fill: '#2f9e6e', back: '#d9eadf',
    art: `<path fill="#fff" opacity=".92" d="M0 44h124v14H0z"/><path fill="none" stroke="#f4bd1d" stroke-width="5" d="M70 0v18q0 10 10 10h44"/><g fill="#fff">${text(9, 23, 17, 'Metro', 'font-weight="700"')}${text(9, 36, 9, '24 hours')}</g>${text(9, 54, 8, '1 zone, 1 person', 'fill="#1b5a40"')}` },
  { name: 'Ferry ticket', trip: 'Naples', kind: 'Tickets', note: 'Very wavy. Very worth it.', w: 178, h: 84, d: stub(178, 84, 44), fill: '#f2c9bd', back: '#f6ded6',
    art: `<g fill="#a5312f">${text(60, 28, 21, 'Traghetto', 'font-weight="700"')}${text(60, 42, 9, 'One way, on deck')}${text(60, 70, 13, 'No. 04417')}<path d="M112 58h50l-8 12h-34zM124 48h22v8h-22zM130 40h7v7h-7z"/><g transform="rotate(-90 26 42)">${text(-4, 46, 13, '14:30', 'font-weight="700"')}</g></g><path stroke="#a5312f" stroke-dasharray="2 3" d="M44 12v60"/>` },
  { name: 'Express train ticket', trip: 'Kyoto', kind: 'Tickets', note: 'Two minutes late and they said sorry.', w: 146, h: 92, d: rect(146, 92, 3), fill: '#d6e6dc', back: '#4a4038', dark: 1,
    art: `<path stroke="#a9cbb8" stroke-width="5" d="M0 20h146M0 40h146M0 60h146M0 80h146"/><g fill="#1f3830">${text(10, 19, 9, 'Express, car 6 seat 11E')}${text(10, 46, 18, 'Tokyo', 'font-weight="700"')}${text(84, 46, 18, 'Kyoto', 'font-weight="700"')}<path d="M64 38h9v-4l7 6-7 6v-4h-9z"/>${text(10, 64, 9, '09:03')}${text(84, 64, 9, '11:18')}</g><circle cx="124" cy="76" r="9" fill="none" stroke="#c4442c" stroke-width="1.5"/>${text(119, 79, 8, 'OK', 'fill="#c4442c"')}` },
  { name: 'Cable car ticket', trip: 'Tatras', kind: 'Tickets', note: 'Up only. Knees paid for the way down.', w: 92, h: 164, d: `M0 0H92V164H0ZM46 7A6 6 0 1 1 45.9 7Z`, fill: '#f3d64e', back: '#f5e7a0',
    art: `<path fill="#fff" d="M0 118l28-40 14 16 16-26 34 50z"/><path fill="#27515d" d="M0 118h92v46H0z"/><path stroke="#23383d" stroke-width="1.5" d="M0 70L92 36"/><path stroke="#23383d" stroke-width="2" d="M46 53v10"/><rect x="33" y="62" width="26" height="19" rx="4" fill="#cf3f32"/><path fill="#e6f1f1" d="M36 66h9v7h-9zM47 66h9v7h-9z"/><g fill="#23383d">${text(10, 36, 14, 'Cable car', 'font-weight="700"')}</g><g fill="#fff">${text(10, 136, 12, 'Up, 1 adult')}${text(10, 152, 9, 'Hold on to your hat')}</g>` },
  { name: 'Sardine magnet', trip: 'Lisbon', kind: 'Magnets', note: 'smells fine', w: 160, h: 66, d: SARDINE, fill: '#3f86a8', back: '#2b2d30', dark: 1, edge: '#235066',
    art: `<path fill="#d7e6e6" d="M5 33Q40 34 72 35T132 38Q108 58 72 56Q28 56 5 33z"/><path fill="none" stroke="#1e4f68" stroke-width="2.5" d="M38 14q10 18 0 38"/><g fill="none" stroke="#f4bd1d" stroke-width="3"><path d="M52 20q7 6 0 12M66 18q7 7 0 14M80 18q7 7 0 14M94 20q7 6 0 12M108 23q6 5 0 10"/></g><g fill="#d8543f"><circle cx="58" cy="44" r="3"/><circle cx="74" cy="46" r="3"/><circle cx="90" cy="45" r="3"/><circle cx="106" cy="42" r="3"/></g><circle cx="24" cy="27" r="5" fill="#fff"/><circle cx="24" cy="27" r="2.5" fill="#14262d"/><path stroke="#1e4f68" stroke-width="2" d="M138 28l13-10M138 36l14 9M138 32h14"/>` },
  { name: 'Tile magnet', trip: 'Lisbon', kind: 'Magnets', note: 'from the Sunday market', w: 90, h: 90, d: rect(90, 90, 4), fill: '#dfe0d6', back: '#b9654a', dark: 1, edge: '#b9a58c', art: tile },
  { name: 'Lemon magnet', trip: 'Naples', kind: 'Magnets', note: 'real ones were bigger', w: 108, h: 100, d: LEMON, fill: '#f5cb2e', back: '#2b2d30', dark: 1, edge: '#bd8f12',
    art: `<path fill="#3f8a4d" d="M54 24Q58 2 90 2Q86 24 60 26z"/><path fill="none" stroke="#2b6437" stroke-width="2" d="M58 23Q70 12 86 5"/><path fill="#dda61c" d="M16 72Q50 90 95 68Q84 98 52 96Q26 94 16 72z"/><path fill="none" stroke="#fff3b0" stroke-width="5" stroke-linecap="round" d="M24 48q7-15 22-18"/><g fill="#d8a41e"><circle cx="50" cy="48" r="1.5"/><circle cx="66" cy="42" r="1.5"/><circle cx="76" cy="56" r="1.5"/><circle cx="58" cy="64" r="1.5"/><circle cx="36" cy="62" r="1.5"/></g>` },
  { name: 'Daruma magnet', trip: 'Kyoto', kind: 'Magnets', note: 'one eye still to go', w: 100, h: 106, d: DARUMA, fill: '#d23b2f', back: '#2b2d30', dark: 1, edge: '#8b2119',
    art: `<path fill="#f8ead2" d="M50 20Q82 16 82 42Q82 66 50 66Q18 66 18 42Q18 16 50 20z"/><path fill="none" stroke="#1c1a1a" stroke-width="5" stroke-linecap="round" d="M24 32q8-9 20-2M76 32q-8-9-20-2"/><circle cx="36" cy="43" r="8" fill="#fff"/><circle cx="64" cy="43" r="8" fill="#fff"/><circle cx="36" cy="43" r="4" fill="#1c1a1a"/><path fill="none" stroke="#1c1a1a" stroke-width="2.5" stroke-linecap="round" d="M43 58q7 4 14 0"/><g fill="none" stroke="#f1bd3c" stroke-width="3.5" stroke-linecap="round"><path d="M34 76q16 8 32 0M38 86q12 6 24 0M15 66q2 14 12 24M85 66q-2 14-12 24"/></g><path fill="#fff" opacity=".35" d="M22 16q10-10 22-10-12 5-18 14z"/>` },
  { name: 'Sheep magnet', trip: 'Tatras', kind: 'Magnets', note: 'her name is Halina', w: 106, h: 90, d: SHEEP, fill: '#f5f1e6', back: '#2b2d30', dark: 1, edge: '#bab39f',
    art: `<path fill="#39332f" d="M20 37Q26 40 24 52Q18 58 6 55Q0 50 3 43Q8 35 20 37zM34 66h10v22H34zM78 66h10v22H78z"/><path fill="#39332f" d="M20 38q9-8 13 0-5 8-12 5z"/><circle cx="13" cy="44" r="2" fill="#fff"/><g fill="none" stroke="#cfc7b2" stroke-width="2.5" stroke-linecap="round"><path d="M44 28q7-7 12 0M62 26q7-7 12 0M78 38q7-7 12 0M52 44q7-7 12 0M70 54q7-7 12 0M38 56q7-7 12 0"/></g><path fill="#cf3f32" d="M22 53q6 2 10-14l5 2q-3 20-13 20z"/><circle cx="25" cy="62" r="4" fill="#f4bd1d"/>` },
  { name: 'Room 12 key', trip: 'Naples', kind: 'Bits', note: 'oops. post it back!', w: 70, h: 128, d: KEYTAG, fill: '#a63d3a', back: '#b34a45', dark: 1, edge: '#672320',
    art: `<path fill="none" stroke="#e9c2a4" stroke-width="1.5" d="M35 26l-24 25 6 68h36l6-68z"/><g fill="#fbe9d2" text-anchor="middle">${text(35, 78, 30, '12', 'font-weight="700"')}${text(35, 96, 8, 'Pensione')}${text(35, 106, 8, 'Limone')}</g>` },
  { name: 'Coin with a hole', trip: 'Kyoto', kind: 'Bits', note: '', w: 56, h: 56, d: circle(28, 28, 28) + 'M28 21A7 7 0 1 1 27.9 21Z', fill: '#d2a94c', back: '#c79c40', edge: '#8d6a22',
    art: `<g fill="none" stroke="#8f6c25"><circle cx="28" cy="28" r="25" stroke-width="1.5"/><circle cx="28" cy="28" r="10" stroke-width="2"/><path stroke-width="1.5" d="M9 34h9M9 38h11M38 38h9M37 34h10M12 42h32"/></g><path fill="#8f6c25" d="M27 17q-8-2-10-9 8 1 10 9zM29 17q8-2 10-9-8 1-10 9z"/><path fill="none" stroke="#f4dc9a" stroke-width="2" d="M6 20Q12 6 26 3"/>` },
  { name: 'Lemonade bottle cap', trip: 'Naples', kind: 'Bits', note: '', w: 60, h: 60, d: cap(), fill: '#c8d0d0', back: '#a4adad', edge: '#7c8686',
    art: `<circle cx="30" cy="30" r="24" fill="#2e8a61"/><circle cx="30" cy="30" r="20" fill="none" stroke="#fff" stroke-width="1.5"/><ellipse cx="30" cy="30" rx="13" ry="9" fill="#f5cb2e" transform="rotate(-25 30 30)"/><path fill="#fff" d="M37 19q8-5 9 2-5 4-9-2z"/>` },
  { name: 'Shell from the beach', trip: 'Lisbon', kind: 'Bits', note: '', w: 88, h: 82, d: SHELL, fill: '#efc3a8', back: '#f7e6da', edge: '#ad7760',
    art: `<g fill="none" stroke="#c98468" stroke-width="2.5" stroke-linecap="round"><path d="M42 68Q14 46 12 28M43 67Q26 34 25 17M44 67Q40 30 41 11M45 67Q56 34 57 12M46 67Q70 42 70 20M47 68Q80 48 80 32"/></g><g fill="none" stroke="#fbe7d8" stroke-width="3"><path d="M9 38Q42 10 81 40M22 54Q44 34 68 54"/></g>` },
  { name: 'Postage stamp', trip: 'Tatras', kind: 'Bits', note: 'never sent it', w: 66, h: 80, d: (() => { let d = 'M0 0'; for (let i = 0; i < 6; i++) d += 'h3a2.5 2.5 0 0 0 5 0h3'; for (let i = 0; i < 8; i++) d += 'v2.5a2.5 2.5 0 0 0 0 5v2.5'; for (let i = 0; i < 6; i++) d += 'h-3a2.5 2.5 0 0 0-5 0h-3'; for (let i = 0; i < 8; i++) d += 'v-2.5a2.5 2.5 0 0 0 0-5v-2.5'; return d + 'Z'; })(), fill: '#fbfaf3', back: '#eeeade',
    art: `<path fill="#7fb4c4" d="M7 7h52v66H7z"/><path fill="#35586b" d="M7 56l17-26 9 11 9-15 17 28v19H7z"/><path fill="#fff" d="M24 30l-6 9 6-2 5 2zM42 26l-6 10 6-3 6 4z"/><path fill="#1f3d3a" d="M7 62h52v11H7z"/>${text(11, 20, 12, '3.90', 'fill="#fff" font-weight="700"')}` },
];

// How each one is made. thick: edge height, dome: [rounding width, height], emboss: raised print,
// rough: 0 mirror to 1 matte, metal: 0 to 1, curl: how much paper bends, fold: crease position
const LOOK = {
  'Boarding pass': { rough: .55, curl: .8, fold: .5 },
  'Metro day ticket': { rough: .35, curl: .5 },
  'Ferry ticket': { rough: .8, curl: 1.5 },
  'Express train ticket': { rough: .6, curl: .6 },
  'Cable car ticket': { rough: .7, curl: 1.2 },
  'Sardine magnet': { thick: 4, dome: [26, 9], emboss: .8, rough: .2 },
  'Tile magnet': { thick: 7, dome: [4, 1.6], emboss: -.5, rough: .07 },
  'Lemon magnet': { thick: 4, dome: [44, 17], emboss: .6, rough: .3 },
  'Daruma magnet': { thick: 4, dome: [46, 18], emboss: .8, rough: .16 },
  'Sheep magnet': { thick: 5, dome: [24, 9], emboss: 1.6, rough: .6 },
  'Room 12 key': { thick: 4, dome: [3, 1.2], emboss: .8, rough: .3 },
  'Coin with a hole': { thick: 3, dome: [2.5, .9], emboss: -1.6, rough: .28, metal: 1 },
  'Lemonade bottle cap': { thick: 6, dome: [5, 3], emboss: .5, rough: .25, metal: .55 },
  'Shell from the beach': { thick: 3, dome: [36, 13], emboss: 1.8, rough: .4 },
  'Postage stamp': { rough: .7, curl: .9 },
};
for (const it of ITEMS) Object.assign(it, LOOK[it.name]);
