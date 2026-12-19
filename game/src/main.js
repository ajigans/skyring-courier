// Skyring Courier boot: input (keyboard + mouse), fixed-step loop,
// screens (title / fly / done / crashed) and staged screenshot scenes.
// ?shot=title|takeoff|ring|done renders one deterministic frame.
import { newFlight, stepFlight } from './flight.js';
import { draw, W, H } from './render.js';
import { RINGS } from './world.js';
import { initAudio, engineSound, ringChime, fanfare, thud } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search || window.location.hash.slice(1));
const shot = params.get('shot');

let flight = newFlight();
let lastRing = 0;
let lastScreen = flight.screen;

const input = {
  pitchUp: false, pitchDown: false, rollLeft: false, rollRight: false,
  throttleUp: false, throttleDown: false,
  mouseSteer: false, mouseX: 0, mouseY: 0, wheel: 0,
};

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function announce(text) { status.textContent = text; }

function start() {
  initAudio();
  const best = flight.best;
  flight = newFlight();
  flight.best = best;
  flight.screen = 'fly';
  lastRing = 0;
  lastScreen = 'fly';
  announce('Engine running on the runway. Hold Shift for throttle, then pull up with S.');
}

const KEYMAP = {
  KeyW: 'pitchDown', ArrowUp: 'pitchDown',
  KeyS: 'pitchUp', ArrowDown: 'pitchUp',
  KeyA: 'rollLeft', ArrowLeft: 'rollLeft',
  KeyD: 'rollRight', ArrowRight: 'rollRight',
  ShiftLeft: 'throttleUp', ShiftRight: 'throttleUp', KeyE: 'throttleUp',
  ControlLeft: 'throttleDown', ControlRight: 'throttleDown', KeyQ: 'throttleDown',
};

window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && flight.screen === 'title') { start(); return; }
  if ((e.code === 'KeyR' || e.code === 'Enter') && flight.screen !== 'fly') { start(); return; }
  if (e.code === 'KeyR' && flight.screen === 'fly') { start(); return; }
  const action = KEYMAP[e.code];
  if (action) { input[action] = true; e.preventDefault(); }
});
window.addEventListener('keyup', (e) => {
  const action = KEYMAP[e.code];
  if (action) { input[action] = false; e.preventDefault(); }
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  input.mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  input.mouseY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  input.mouseSteer = Math.hypot(input.mouseX, input.mouseY) > 0.14;
});
canvas.addEventListener('pointerleave', () => { input.mouseSteer = false; });
canvas.addEventListener('pointerdown', () => {
  initAudio();
  if (flight.screen !== 'fly') start();
});
canvas.addEventListener('wheel', (e) => {
  input.wheel += e.deltaY < 0 ? 0.08 : -0.08;
  e.preventDefault();
}, { passive: false });

// Staged scenes for the entry screenshots: real game state, real render,
// no simulation randomness. The flight is parked mid-scene and drawn once.
function stageShot(name) {
  flight = newFlight();
  flight.best = 0;
  if (name === 'title') {
    // Airborne on the climb-out, ring 1 ahead, title panel over it.
    Object.assign(flight, {
      screen: 'title', x: -60, y: 132, z: 520, heading: 0.06, pitch: 0.1, roll: -0.14,
      speed: 58, throttle: 0.82, airborne: true, ring: 0, score: 0, time: 0, vsi: 6,
    });
  } else if (name === 'takeoff') {
    Object.assign(flight, {
      screen: 'fly', x: 0, y: 15, z: 60, heading: 0, pitch: 0.02, roll: 0,
      speed: 31, throttle: 1, airborne: false, started: true, time: 6.4,
      message: 'Full throttle — pull up with S at 70 kt', messageT: 4,
    });
  } else if (name === 'ring') {
    // Banked toward ring 3 over Palm bay, two rings already banked.
    const ring = RINGS[2];
    Object.assign(flight, {
      screen: 'fly', x: ring.x - 250, y: ring.y - 18, z: ring.z - 330,
      heading: Math.atan2(250, 330),
      pitch: 0.05, roll: 0.42, speed: 66, throttle: 0.74, airborne: true,
      ring: 2, score: 1730, time: 41.8, started: true, vsi: 3.2,
      message: 'Ring 2 clear  +860   Next: Palm bay', messageT: 4,
    });
  } else if (name === 'done') {
    Object.assign(flight, {
      screen: 'done', x: -300, y: 210, z: 60, heading: 0.35, pitch: 0.04, roll: -0.2,
      speed: 54, throttle: 0.55, airborne: true, ring: RINGS.length,
      score: 8120, time: 96.4, timeBonus: 3886, started: true, vsi: 1.5,
    });
    flight.best = 8120;
  }
  draw(ctx, flight, 2.4);
}

if (shot) {
  stageShot(shot);
} else {
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 120;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      stepFlight(flight, input, STEP);
      if (flight.messageT > 0) flight.messageT -= STEP;
      if (flight.shake > 0) flight.shake = Math.max(0, flight.shake - STEP * 1.4);
      acc -= STEP;
    }
    if (flight.ring !== lastRing) {
      if (flight.ring > lastRing && flight.screen === 'fly') ringChime(flight.ring);
      lastRing = flight.ring;
      announce(`Ring ${flight.ring} of ${RINGS.length} cleared. Score ${flight.score}.`);
    }
    if (flight.screen !== lastScreen) {
      if (flight.screen === 'done') { fanfare(); announce(`Delivery complete. Final score ${flight.score}.`); }
      if (flight.screen === 'crashed') { thud(); announce(flight.crashWhy); }
      lastScreen = flight.screen;
    }
    engineSound(flight.screen === 'fly' ? flight.throttle : 0, flight.speed);
    draw(ctx, flight, now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
