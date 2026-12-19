// Skyring Courier world: a small island, one runway, eight rings.
// Coordinates are metres. x = east, z = north, y = altitude.
// The runway runs north from (0, -420) to (0, 420) at altitude 12.

export const RUNWAY = { x: 0, z0: -420, z1: 420, halfWidth: 26, alt: 12 };
export const WORLD_R = 5200;

function hash(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function smooth(t) { return t * t * (3 - 2 * t); }

function noise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = smooth(gx - ix), fz = smooth(gz - iz);
  const a = hash(ix, iz), b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

// Island height: a broad dome falling into the sea, hills on top,
// flattened around the runway strip so take-off is fair.
export function terrainHeight(x, z) {
  const d = Math.hypot(x, z - 300) / WORLD_R;
  const dome = Math.max(0, 1 - d * d);
  let h = -26 + dome * 210;
  h += (noise(x, z, 900) - 0.5) * 150 * dome;
  h += (noise(x + 4000, z - 2000, 320) - 0.5) * 55 * dome;
  // A ridge of real hills in the north-west, away from the course.
  const ridge = Math.exp(-(((x + 2100) / 900) ** 2 + ((z - 1900) / 1100) ** 2));
  h += ridge * 330;
  const ridge2 = Math.exp(-(((x - 2600) / 800) ** 2 + ((z - 900) / 900) ** 2));
  h += ridge2 * 260;
  // Flatten near the runway and its climb-out.
  const strip = Math.max(0, 1 - Math.abs(x) / 260) * Math.max(0, 1 - Math.abs(z) / 950);
  const flat = smooth(Math.min(1, strip * 1.6));
  return h * (1 - flat) + RUNWAY.alt * flat;
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && z >= RUNWAY.z0 - 30 && z <= RUNWAY.z1 + 30;
}

// The course: eight rings in a loop around the island, climbing then diving home.
export const RINGS = [
  { x: 0,     y: 150, z: 1150,  r: 62, name: 'Climb-out' },
  { x: 620,   y: 240, z: 1900,  r: 60, name: 'East turn' },
  { x: 1500,  y: 330, z: 2100,  r: 58, name: 'Palm bay' },
  { x: 2050,  y: 430, z: 1150,  r: 58, name: 'High shelf' },
  { x: 1650,  y: 520, z: 150,   r: 56, name: 'Summit gate' },
  { x: 760,   y: 430, z: -620,  r: 56, name: 'South dive' },
  { x: -260,  y: 300, z: -1250, r: 58, name: 'Lagoon loop' },
  { x: -420,  y: 185, z: -260,  r: 62, name: 'Home straight' },
];

// Palm trees and houses are placed once, deterministically, on dry land.
export const PROPS = (() => {
  const props = [];
  let seed = 1234567;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 900 && props.length < 340; i++) {
    const x = (rnd() - 0.5) * 7600;
    const z = (rnd() - 0.5) * 7600 + 300;
    if (Math.abs(x) < 190 && Math.abs(z) < 900) continue;
    const h = terrainHeight(x, z);
    if (h < 14 || h > 300) continue;
    const kind = rnd();
    props.push({ x, z, h, kind: kind < 0.72 ? 'palm' : kind < 0.9 ? 'house' : 'lighthouse', s: 0.8 + rnd() * 0.7, hue: rnd() });
  }
  // The harbour lighthouse, a landmark on the south shore.
  props.push({ x: 340, z: -1560, h: terrainHeight(340, -1560), kind: 'lighthouse', s: 1.6, hue: 0 });
  return props;
})();

export const CLOUDS = (() => {
  const clouds = [];
  let seed = 987654;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 9000, z: (rnd() - 0.5) * 9000 + 300,
      y: 620 + rnd() * 420, s: 130 + rnd() * 260,
    });
  }
  return clouds;
})();

export function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function headingDeg(heading) {
  let d = Math.round((heading * 180) / Math.PI) % 360;
  if (d < 0) d += 360;
  return d;
}

export function compass(deg) {
  const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return pts[Math.round(deg / 45) % 8];
}
