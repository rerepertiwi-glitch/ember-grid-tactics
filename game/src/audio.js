// audio.js — every sound is synthesized with WebAudio: no files, no network.
// A ferry bell for turns, a wet thunk for harpoons, a soft whoomph for oil fire.
let ctx = null;
let muted = false;

export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, lowpass = 800, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf;
  const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = lowpass;
  const g = ac.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { noise(0.12, 0.04, 500); },
  shoot() { tone(900, 0.16, 'sawtooth', 0.05, 240); },
  hit() { noise(0.14, 0.16, 900); tone(140, 0.14, 'square', 0.08, 70); },
  miss() { noise(0.2, 0.05, 2400); },
  mark() { tone(1180, 0.22, 'sine', 0.09); tone(1770, 0.3, 'sine', 0.05, null, 0.05); },
  oil() { noise(0.28, 0.1, 600); tone(220, 0.2, 'sine', 0.05, 110); },
  fire() { noise(0.55, 0.16, 1400); tone(90, 0.5, 'sawtooth', 0.06, 45); },
  pull() { tone(320, 0.18, 'square', 0.07, 90); noise(0.16, 0.08, 700, 0.1); },
  heal() { tone(523, 0.2, 'sine', 0.07); tone(784, 0.28, 'sine', 0.07, null, 0.1); },
  death() { tone(220, 0.5, 'triangle', 0.1, 55); },
  bell() { tone(880, 0.9, 'sine', 0.1); tone(1318, 0.7, 'sine', 0.04); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.13)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.09, null, i * 0.16)); },
};
