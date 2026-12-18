// Ember & Tide — synthesised sound. No audio files: every effect is a few
// oscillators shaped by an envelope, and a slow two-voice pad loops under
// the duel. The context only starts after the first user gesture, as
// browsers require; M toggles mute and the choice is remembered for the tab.

let ctx = null;
let master = null;
let padNodes = null;
export let muted = false;

function ensureContext() {
  if (ctx) return ctx;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  ctx = new AudioCtor();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone({ freq, end, type = 'sine', at = 0, dur = 0.18, gain = 0.22 }) {
  if (!ensureContext() || muted) return;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), start + dur);
  env.gain.setValueAtTime(0, start);
  env.gain.linearRampToValueAtTime(gain, start + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(env).connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

function noiseBurst({ at = 0, dur = 0.16, gain = 0.16, cutoff = 1400 }) {
  if (!ensureContext() || muted) return;
  const start = ctx.currentTime + at;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const env = ctx.createGain();
  env.gain.value = gain;
  source.connect(filter).connect(env).connect(master);
  source.start(start);
}

// A quiet lantern-lit pad: two detuned triangles a fifth apart, breathing
// through a slow filter sweep. Starts on the first click, stops never
// (mute silences it) — one less thing to manage mid-duel.
export function startPad() {
  if (!ensureContext() || padNodes) return;
  if (ctx.state === 'suspended') ctx.resume();
  const gain = ctx.createGain();
  gain.gain.value = 0.045;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 620;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 240;
  lfo.connect(lfoGain).connect(filter.frequency);
  const voices = [196, 294, 392].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i === 2 ? 'sine' : 'triangle';
    osc.frequency.value = freq;
    osc.detune.value = i * 4 - 4;
    osc.connect(filter);
    osc.start();
    return osc;
  });
  filter.connect(gain).connect(master);
  lfo.start();
  padNodes = { voices, lfo, gain };
}

export const sfx = {
  draw: () => tone({ freq: 660, end: 880, type: 'triangle', dur: 0.09, gain: 0.08 }),
  play: () => { tone({ freq: 330, end: 495, type: 'triangle', dur: 0.16, gain: 0.16 }); noiseBurst({ dur: 0.07, gain: 0.05, cutoff: 2600 }); },
  spell: () => { tone({ freq: 880, end: 1320, type: 'sine', dur: 0.28, gain: 0.14 }); tone({ freq: 1320, end: 1760, at: 0.07, dur: 0.24, gain: 0.08 }); },
  attack: () => { noiseBurst({ dur: 0.18, gain: 0.2, cutoff: 900 }); tone({ freq: 160, end: 70, type: 'square', dur: 0.16, gain: 0.1 }); },
  hurt: () => tone({ freq: 220, end: 110, type: 'sawtooth', dur: 0.2, gain: 0.1 }),
  heal: () => { tone({ freq: 523, type: 'sine', dur: 0.3, gain: 0.1 }); tone({ freq: 784, at: 0.1, dur: 0.34, gain: 0.1 }); },
  freeze: () => tone({ freq: 1560, end: 2090, type: 'sine', dur: 0.3, gain: 0.09 }),
  death: () => { tone({ freq: 392, end: 98, type: 'triangle', dur: 0.42, gain: 0.16 }); noiseBurst({ dur: 0.3, gain: 0.07, cutoff: 500 }); },
  turn: () => tone({ freq: 440, end: 554, type: 'triangle', dur: 0.14, gain: 0.1 }),
  select: () => tone({ freq: 740, type: 'sine', dur: 0.06, gain: 0.06 }),
  denied: () => tone({ freq: 185, end: 147, type: 'square', dur: 0.14, gain: 0.08 }),
  win: () => [523, 659, 784, 1046].forEach((freq, i) => tone({ freq, at: i * 0.14, type: 'triangle', dur: 0.5, gain: 0.16 })),
  lose: () => [392, 330, 262, 196].forEach((freq, i) => tone({ freq, at: i * 0.18, type: 'triangle', dur: 0.55, gain: 0.14 })),
};
