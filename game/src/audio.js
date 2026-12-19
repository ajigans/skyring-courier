// Tiny WebAudio synth: engine hum tied to throttle, ring chime, thud.
// Created on the first user gesture; silent until then.
let ctx = null;
let engine = null;
let engineGain = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
  } catch { ctx = null; }
}

export function engineSound(throttle, speed) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(52 + throttle * 95 + speed * 0.25, t, 0.08);
  engineGain.gain.setTargetAtTime(throttle > 0.02 ? 0.028 + throttle * 0.05 : 0, t, 0.1);
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function ringChime(index) {
  const base = 660 * Math.pow(1.122, index);
  tone(base, 0.35, 'sine', 0.14);
  tone(base * 1.5, 0.45, 'sine', 0.1, 0.09);
}

export function fanfare() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, i * 0.14));
}

export function thud() {
  tone(70, 0.5, 'sine', 0.3);
  tone(48, 0.7, 'triangle', 0.24, 0.05);
}
