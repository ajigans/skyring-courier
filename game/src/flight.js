// Flight model: forgiving arcade physics with real take-off, stall and landing.
// Heading 0 = north (+z), positive turns east. Pitch positive = nose up.
import { RINGS, RUNWAY, terrainHeight, onRunway } from './world.js';

export function newFlight() {
  return {
    screen: 'title',           // title | fly | done | crashed
    x: 0, y: RUNWAY.alt + 3, z: -330,
    heading: 0, pitch: 0, roll: 0,
    speed: 0,                  // m/s
    throttle: 0,               // 0..1
    airborne: false,
    ring: 0,                   // next ring index
    score: 0, time: 0, started: false,
    message: '', messageT: 0,
    splits: [], stall: false, vsi: 0,
    propAngle: 0, shake: 0, best: Number(localStorage.getItem('skyring-best') || 0),
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function stepFlight(f, input, dt) {
  if (f.screen !== 'fly') return;
  f.propAngle += dt * (6 + f.throttle * 90);

  // Throttle: Shift / E up, Control / Q down, mouse wheel nudges.
  if (input.throttleUp) f.throttle = clamp(f.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) f.throttle = clamp(f.throttle - dt * 0.7, 0, 1);
  if (input.wheel) { f.throttle = clamp(f.throttle + input.wheel, 0, 1); input.wheel = 0; }

  // Pitch and roll targets from keys or mouse offset from centre.
  let pitchIn = (input.pitchUp ? 1 : 0) - (input.pitchDown ? 1 : 0);
  let rollIn = (input.rollRight ? 1 : 0) - (input.rollLeft ? 1 : 0);
  if (input.mouseSteer) {
    pitchIn += clamp(-input.mouseY * 1.6, -1, 1);
    rollIn += clamp(input.mouseX * 1.8, -1, 1);
  }
  pitchIn = clamp(pitchIn, -1, 1);
  rollIn = clamp(rollIn, -1, 1);

  const authority = clamp(f.speed / 42, 0, 1);
  const targetPitch = pitchIn * 0.52 * authority;
  const targetRoll = rollIn * 0.95 * authority;
  f.pitch += (targetPitch - f.pitch) * Math.min(1, dt * 3.2);
  f.roll += (targetRoll - f.roll) * Math.min(1, dt * 4.2);
  if (f.airborne) f.heading += Math.sin(f.roll) * dt * (26 / Math.max(18, f.speed)) * 2.1;

  // Speed: engine thrust, drag, gravity along the flight path.
  const thrust = f.throttle * 30;
  const drag = 0.0038 * f.speed * f.speed + (f.airborne ? 0 : 1.6);
  const gravity = -Math.sin(f.pitch) * 21;
  f.speed = clamp(f.speed + (thrust - drag + gravity) * dt, 0, 118);

  if (!f.started && f.speed > 4) { f.started = true; }
  if (f.started) f.time += dt;

  const ground = terrainHeight(f.x, f.z);
  const floorY = (onRunway(f.x, f.z) ? RUNWAY.alt : ground) + 3;

  if (!f.airborne) {
    // Rolling: steer gently with roll keys, lift off with speed + nose up.
    f.heading += rollIn * dt * 0.25 * clamp(f.speed / 30, 0, 1);
    f.x += Math.sin(f.heading) * f.speed * dt;
    f.z += Math.cos(f.heading) * f.speed * dt;
    f.y = floorY;
    f.vsi = 0;
    if (f.speed > 34 && f.pitch > 0.06) {
      f.airborne = true;
      say(f, 'Airborne! Follow the glowing ring.');
    } else if (f.speed > 52 && !onRunway(f.x, f.z)) {
      f.airborne = true;
    }
    if (f.speed > 26 && !onRunway(f.x, f.z) && ground > RUNWAY.alt + 26) crash(f, 'You ran off the strip into the hills.');
    return;
  }

  // Airborne movement.
  const climb = Math.sin(f.pitch) * f.speed;
  const level = Math.cos(f.pitch) * f.speed;
  f.x += Math.sin(f.heading) * level * dt;
  f.z += Math.cos(f.heading) * level * dt;
  f.vsi = climb - (f.speed < 30 ? (30 - f.speed) * 0.55 : 0); // stall sink
  f.stall = f.speed < 30;
  f.y += f.vsi * dt;
  f.y = Math.min(f.y, 1250);

  // Rings, in order. Passing near the centre scores more.
  const ring = RINGS[f.ring];
  if (ring) {
    const d = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z);
    if (d < ring.r) {
      const centred = 1 - d / ring.r;
      const pts = 400 + Math.round(centred * 600);
      f.score += pts;
      f.splits.push(f.time);
      f.ring += 1;
      if (f.ring >= RINGS.length) {
        f.screen = 'done';
        const bonus = Math.max(0, Math.round(6000 - f.time * 22));
        f.score += bonus;
        f.timeBonus = bonus;
        if (!f.best || f.score > f.best) {
          f.best = f.score;
          try { localStorage.setItem('skyring-best', String(f.best)); } catch { /* private mode */ }
        }
      } else {
        say(f, `Ring ${f.ring} clear  +${pts}   Next: ${RINGS[f.ring].name}`);
      }
    }
  }

  // Ground contact: gentle + slow on the runway is a landing, anything else is not.
  if (f.y <= floorY) {
    if (onRunway(f.x, f.z) && f.vsi > -7 && f.speed < 62 && Math.abs(f.roll) < 0.5) {
      f.y = floorY;
      f.airborne = false;
      f.pitch = 0; f.roll = 0;
      say(f, f.ring >= RINGS.length ? 'Beautiful landing, courier.' : 'Touchdown. Throttle up to fly again.');
    } else if (ground < 2) {
      crash(f, 'You ditched in the lagoon. The mail is soggy.');
    } else {
      crash(f, 'You clipped the island. The mail is confetti now.');
    }
  }
  if (Math.hypot(f.x, f.z) > 6800) say(f, 'Turn back — the island is behind you.');
}

function say(f, text) { f.message = text; f.messageT = 4.2; }

function crash(f, why) {
  f.screen = 'crashed';
  f.crashWhy = why;
  f.shake = 1;
}

export { clamp };
