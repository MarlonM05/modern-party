const prefs = { sound: true, vibration: true };

let ctx = null;
let master = null;
let noiseBuffer = null;
let primed = false;

export function setAudioPrefs(next) {
  Object.assign(prefs, next);
}

function ensureContext() {
  if (ctx) return ctx;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  ctx = new AudioCtx();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  return ctx;
}

function unlock() {
  const audio = ensureContext();
  if (!audio) return;
  if (audio.state !== 'running') audio.resume().catch(() => {});
  if (primed) return;
  const silent = audio.createBufferSource();
  silent.buffer = audio.createBuffer(1, 1, 22050);
  silent.connect(audio.destination);
  silent.start(0);
  primed = true;
}

['pointerdown', 'touchend', 'click', 'keydown'].forEach((type) => {
  window.addEventListener(
    type,
    () => {
      if (!ctx || ctx.state !== 'running') unlock();
    },
    { capture: true, passive: true },
  );
});

function ready() {
  return prefs.sound && ctx && ctx.state === 'running';
}

function tone({ freq = 440, to = null, type = 'sine', dur = 0.12, vol = 0.2, delay = 0 }) {
  if (!ready()) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + dur);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.03);
}

function getNoise() {
  if (noiseBuffer) return noiseBuffer;
  const length = ctx.sampleRate * 1.6;
  noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

function noise({ dur = 1, vol = 0.8, from = 3000, to = 60 }) {
  if (!ready()) return;
  const start = ctx.currentTime;
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = getNoise();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + dur);
  gain.gain.setValueAtTime(vol, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(start);
  src.stop(start + dur + 0.05);
}

export const sfx = {
  click: () => tone({ freq: 640, type: 'triangle', dur: 0.05, vol: 0.12 }),
  pop: () => tone({ freq: 420, to: 820, dur: 0.09, vol: 0.18 }),
  tick: () => tone({ freq: 1500, type: 'square', dur: 0.03, vol: 0.07 }),
  tock: () => tone({ freq: 950, type: 'square', dur: 0.03, vol: 0.07 }),
  error: () => tone({ freq: 220, to: 150, type: 'sawtooth', dur: 0.2, vol: 0.1 }),
  reveal: () => [523, 659, 784].forEach((freq, i) => tone({ freq, dur: 0.16, vol: 0.16, delay: i * 0.07 })),
  win: () =>
    [523, 659, 784, 1047].forEach((freq, i) =>
      tone({ freq, type: 'triangle', dur: i === 3 ? 0.45 : 0.14, vol: 0.2, delay: i * 0.1 }),
    ),
  alarm: () =>
    [880, 660, 880, 660].forEach((freq, i) => tone({ freq, type: 'square', dur: 0.12, vol: 0.1, delay: i * 0.16 })),
  boom: () => {
    noise({ dur: 1.4, vol: 0.9, from: 2600, to: 50 });
    tone({ freq: 140, to: 32, dur: 0.9, vol: 0.7 });
  },
};

export function haptic(pattern = 12) {
  if (!prefs.vibration || navigator.userActivation?.hasBeenActive === false) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* Vibration nicht unterstützt */
  }
}
