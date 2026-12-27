// Small made-up sounds for paper, magnets and metal. Nothing plays until you touch something.
let audio, soundOn = true, lastSound = 0;
try { soundOn = localStorage.getItem('trip-pile-sound') !== 'off'; } catch {}
function wakeAudio() { if (soundOn && !audio && window.AudioContext) audio = new AudioContext(); if (audio?.state === 'suspended') audio.resume(); }
function burst(time, freq, q, gain, len, type = 'bandpass') {
  const n = Math.ceil(audio.sampleRate * len), b = audio.createBuffer(1, n, audio.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3 * Math.min(1, i / 60);
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = b; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
  s.connect(f).connect(g).connect(audio.destination); s.start(time);
}
function ring(time, freq, gain, len) {
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = freq; g.gain.setValueAtTime(gain, time); g.gain.exponentialRampToValueAtTime(1e-4, time + len);
  o.connect(g).connect(audio.destination); o.start(time); o.stop(time + len);
}
// force: 0 to 1
function play(what, it, force = .5) {
  if (!soundOn || audio?.state !== 'running') return;
  const t = audio.currentTime, v = .8 + Math.random() * .4;
  if (t - lastSound < .025) return;
  lastSound = t;
  if (what === 'lift') return burst(t, 2600 * v, .6, .05, .13);
  if (it.metal) { for (const [m, a] of [[1, .03], [1.52, .02], [2.31, .014]]) ring(t, 2900 * v * m, a * force, .22); burst(t, 1800, 1, .12 * force, .03); }
  else if (it.thick) { burst(t, 850 * v, 2.5, .4 * force, .045); ring(t, 210 * v, .09 * force, .07); }
  else { burst(t, 1500 * v, .5, .13 * force, .1); burst(t, 260, .7, .16 * force, .06, 'lowpass'); }
}
