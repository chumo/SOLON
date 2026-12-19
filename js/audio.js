let ctx = null;
let master = null;
let enabled = true;

export function setEnabled(v) {
  enabled = v;
}

/** Debe llamarse desde un gesto del usuario (iOS no permite audio antes). */
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.6;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

const freq = (m) => 440 * 2 ** ((m - 69) / 12);

function tone(f, t0, dur, gain, type = 'triangle') {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function ready() {
  if (!enabled) return false;
  unlock();
  return !!ctx;
}

export function playMidi(list, dur = 1.1, delay = 0) {
  if (!ready()) return;
  const t = ctx.currentTime + 0.01 + delay;
  const g = 0.3 / Math.sqrt(list.length);
  for (const m of list) {
    tone(freq(m), t, dur, g, 'triangle');
    tone(freq(m) * 2, t, dur * 0.5, g * 0.2, 'sine');
  }
}

export function error() {
  if (!ready()) return;
  const t = ctx.currentTime + 0.01;
  tone(140, t, 0.22, 0.14, 'square');
  tone(104, t + 0.1, 0.3, 0.14, 'square');
}

export function fanfare(good = true) {
  if (!ready()) return;
  const t = ctx.currentTime + 0.05;
  const seq = good ? [72, 76, 79, 84] : [67, 63, 60];
  seq.forEach((m, i) => tone(freq(m), t + i * 0.12, 0.5, 0.18));
}
