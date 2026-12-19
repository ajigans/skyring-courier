// Renderer: chase view over a projected island, lit instruments, HUD.
// Everything is drawn with canvas paths — no images, no fonts, no network.
import { RINGS, RUNWAY, PROPS, CLOUDS, terrainHeight, fmtTime, headingDeg, compass } from './world.js';

export const W = 1280, H = 720;
const FOCAL = 640;

function camera(f) {
  const back = 42, up = 15;
  return {
    x: f.x - Math.sin(f.heading) * back,
    y: f.y + up,
    z: f.z - Math.cos(f.heading) * back,
    heading: f.heading,
    pitch: f.pitch * 0.55 - 0.045,
  };
}

function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const fwd = dx * sinH + dz * cosH;
  if (fwd < 8) return null;
  const right = dx * cosH - dz * sinH;
  const sx = W / 2 + (right / fwd) * FOCAL;
  const sy = H * 0.46 - ((dy / fwd) - Math.tan(cam.pitch)) * FOCAL;
  return { x: sx, y: sy, d: fwd, s: FOCAL / fwd };
}

function sky(ctx, f, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b6cb8');
  g.addColorStop(0.42, '#7db9e8');
  g.addColorStop(0.62, '#cfe9f7');
  g.addColorStop(1, '#f7e3b8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Sun, fixed in the north-west sky.
  const cam = camera(f);
  const sun = project(cam, f.x - 5200, 3400, f.z + 6200);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 120);
    glow.addColorStop(0, 'rgba(255,246,200,0.95)');
    glow.addColorStop(0.25, 'rgba(255,230,160,0.35)');
    glow.addColorStop(1, 'rgba(255,230,160,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 130, sun.y - 130, 260, 260);
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, 7); ctx.fill();
  }
  void t;
}

function groundColor(h, x, z) {
  const checker = ((Math.floor(x / 160) + Math.floor(z / 160)) & 1) === 0;
  if (h < 1) return checker ? '#1d6fa8' : '#2278b4';          // sea
  if (h < 9) return checker ? '#2b8ab5' : '#3196c0';          // shallows
  if (h < 20) return checker ? '#ecd9a0' : '#e4cf92';         // sand
  if (h < 90) return checker ? '#69b45e' : '#5da653';         // meadow
  if (h < 190) return checker ? '#4c9450' : '#438a47';        // fields
  if (h < 300) return checker ? '#35714a' : '#2f6843';        // forest
  if (h < 430) return checker ? '#7d7a6d' : '#716e61';        // rock
  return checker ? '#eef2f2' : '#e2e9ea';                     // summit
}

function terrain(ctx, f) {
  const cam = camera(f);
  const STEP = 110, RANGE = 3600;
  const quads = [];
  const gx0 = Math.floor((f.x - RANGE) / STEP), gx1 = Math.ceil((f.x + RANGE) / STEP);
  const gz0 = Math.floor((f.z - RANGE) / STEP), gz1 = Math.ceil((f.z + RANGE) / STEP);
  for (let gz = gz0; gz < gz1; gz++) {
    for (let gx = gx0; gx < gx1; gx++) {
      const x = gx * STEP, z = gz * STEP;
      const cx = x + STEP / 2, cz = z + STEP / 2;
      const dx = cx - cam.x, dz = cz - cam.z;
      const fwd = dx * Math.sin(cam.heading) + dz * Math.cos(cam.heading);
      if (fwd < -STEP || fwd > RANGE) continue;
      if (Math.abs(dx * Math.cos(cam.heading) - dz * Math.sin(cam.heading)) > RANGE * 0.85) continue;
      quads.push({ x, z, d: fwd });
    }
  }
  quads.sort((a, b) => b.d - a.d);
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  for (const q of quads) {
    const corners = [
      [q.x, q.z], [q.x + STEP, q.z], [q.x + STEP, q.z + STEP], [q.x, q.z + STEP],
    ];
    // Camera-space polygon, clipped against the near plane so the ground
    // under and beside the plane fills the frame with no hole.
    let poly = [];
    let hSum = 0;
    for (const [x, z] of corners) {
      const h = Math.max(terrainHeight(x, z), 0);
      hSum += h;
      const dx = x - cam.x, dz = z - cam.z;
      poly.push({
        right: dx * cosH - dz * sinH,
        up: h - cam.y,
        fwd: dx * sinH + dz * cosH,
      });
    }
    const NEAR = 16;
    const clipped = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (a.fwd >= NEAR) clipped.push(a);
      if ((a.fwd >= NEAR) !== (b.fwd >= NEAR)) {
        const t = (NEAR - a.fwd) / (b.fwd - a.fwd);
        clipped.push({
          right: a.right + (b.right - a.right) * t,
          up: a.up + (b.up - a.up) * t,
          fwd: NEAR,
        });
      }
    }
    if (clipped.length < 3) continue;
    const pts = clipped.map((v) => ({
      x: W / 2 + (v.right / v.fwd) * FOCAL,
      y: H * 0.46 - ((v.up / v.fwd) - Math.tan(cam.pitch)) * FOCAL,
    }));
    if (pts.every((pt) => pt.x < -80) || pts.every((pt) => pt.x > W + 80)) continue;
    if (pts.every((pt) => pt.y > H + 40) || pts.every((pt) => pt.y < -120)) continue;
    const h = hSum / 4;
    ctx.fillStyle = groundColor(h, q.x, q.z);
    ctx.globalAlpha = q.d > 2600 ? 0.82 : 1;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function runway(ctx, f, t) {
  const cam = camera(f);
  // Drawn in segments so the part behind the camera never clips the strip ahead.
  for (let z = RUNWAY.z0; z < RUNWAY.z1; z += 60) {
    const seg = [
      [RUNWAY.x - RUNWAY.halfWidth, z], [RUNWAY.x + RUNWAY.halfWidth, z],
      [RUNWAY.x + RUNWAY.halfWidth, z + 60], [RUNWAY.x - RUNWAY.halfWidth, z + 60],
    ].map(([x, zz]) => project(cam, x, RUNWAY.alt + 0.4, zz));
    if (seg.some((p) => !p)) continue;
    ctx.fillStyle = '#3c4148';
    ctx.beginPath();
    ctx.moveTo(seg[0].x, seg[0].y);
    seg.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(244,246,248,0.85)';
    ctx.lineWidth = Math.max(1, 60 * seg[2].s * 0.04);
    ctx.beginPath(); ctx.moveTo(seg[0].x, seg[0].y); ctx.lineTo(seg[3].x, seg[3].y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(seg[1].x, seg[1].y); ctx.lineTo(seg[2].x, seg[2].y); ctx.stroke();
  }
  // Centreline dashes and threshold bars.
  ctx.fillStyle = '#f4f6f8';
  for (let z = RUNWAY.z0 + 40; z < RUNWAY.z1 - 20; z += 72) {
    const a = project(cam, -2.2, RUNWAY.alt + 0.7, z);
    const b = project(cam, 2.2, RUNWAY.alt + 0.7, z + 36);
    if (!a || !b) continue;
    ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y),
      Math.max(1.5, Math.abs(b.x - a.x)), Math.max(1.5, Math.abs(b.y - a.y)));
  }
  // Edge lights, lit amber.
  for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 84) {
    for (const sx of [-RUNWAY.halfWidth - 4, RUNWAY.halfWidth + 4]) {
      const p = project(cam, sx, RUNWAY.alt + 2, z);
      if (!p || p.d > 2400 || p.d < 55) continue;
      const r = Math.min(7, Math.max(1.4, 90 * p.s));
      ctx.fillStyle = (Math.floor(t * 2 + z / 84) % 2 === 0) ? '#ffd166' : '#ff9f43';
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    }
  }
  // Little terminal + windsock beside the strip.
  const term = project(cam, 95, RUNWAY.alt, -140);
  if (term && term.d < 2200) {
    const s = term.s;
    ctx.fillStyle = '#f2e8d5';
    ctx.fillRect(term.x - 70 * s, term.y - 34 * s, 140 * s, 34 * s);
    ctx.fillStyle = '#c4553b';
    ctx.beginPath();
    ctx.moveTo(term.x - 80 * s, term.y - 34 * s);
    ctx.lineTo(term.x, term.y - 58 * s);
    ctx.lineTo(term.x + 80 * s, term.y - 34 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#274b63';
    for (let i = -2; i <= 2; i++) ctx.fillRect(term.x + i * 26 * s - 7 * s, term.y - 24 * s, 14 * s, 16 * s);
  }
}

function props(ctx, f) {
  const cam = camera(f);
  const items = [];
  for (const p of PROPS) {
    const pr = project(cam, p.x, p.h, p.z);
    if (pr && pr.d < 2600 && pr.x > -60 && pr.x < W + 60) items.push({ p, pr });
  }
  items.sort((a, b) => b.pr.d - a.pr.d);
  for (const { p, pr } of items) {
    const s = Math.min(0.85, pr.s * p.s);
    if (p.kind === 'palm') {
      const topY = pr.y - 46 * s;
      ctx.strokeStyle = '#7a5a38';
      ctx.lineWidth = Math.max(1, 5 * s);
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y);
      ctx.quadraticCurveTo(pr.x + 8 * s, pr.y - 26 * s, pr.x + 14 * s, topY);
      ctx.stroke();
      ctx.strokeStyle = '#2e7d46';
      ctx.lineWidth = Math.max(1, 4 * s);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + p.hue * 3;
        ctx.beginPath();
        ctx.moveTo(pr.x + 14 * s, topY);
        ctx.quadraticCurveTo(
          pr.x + 14 * s + Math.cos(a) * 30 * s, topY - 14 * s,
          pr.x + 14 * s + Math.cos(a) * 44 * s, topY + 8 * s);
        ctx.stroke();
      }
    } else if (p.kind === 'house') {
      const wdt = 54 * s, hgt = 30 * s;
      ctx.fillStyle = p.hue < 0.5 ? '#f6ead2' : '#e8dcc8';
      ctx.fillRect(pr.x - wdt / 2, pr.y - hgt, wdt, hgt);
      ctx.fillStyle = p.hue < 0.5 ? '#b8502f' : '#8a5a3b';
      ctx.beginPath();
      ctx.moveTo(pr.x - wdt / 2 - 5 * s, pr.y - hgt);
      ctx.lineTo(pr.x, pr.y - hgt - 20 * s);
      ctx.lineTo(pr.x + wdt / 2 + 5 * s, pr.y - hgt);
      ctx.closePath(); ctx.fill();
    } else {
      const hgt = 120 * s;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? '#e8e4da' : '#c23b2e';
        const wdt = (30 - i * 3) * s;
        ctx.fillRect(pr.x - wdt / 2, pr.y - hgt * (i + 1) / 4, wdt, hgt / 4);
      }
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath(); ctx.arc(pr.x, pr.y - hgt - 8 * s, Math.max(2, 9 * s), 0, 7); ctx.fill();
    }
  }
}

function clouds(ctx, f) {
  const cam = camera(f);
  for (const c of CLOUDS) {
    const p = project(cam, c.x, c.y, c.z);
    if (!p || p.d > 5200 || p.d < 700) continue;
    const r = Math.min(190, c.s * p.s);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    for (const [ox, oy, rr] of [[0, 0, 1], [-0.8, 0.14, 0.72], [0.85, 0.12, 0.78], [0.2, -0.3, 0.66]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.5, r * rr, r * rr * 0.42, 0, 0, 7);
      ctx.fill();
    }
  }
}

function rings(ctx, f, t) {
  const cam = camera(f);
  RINGS.forEach((ring, i) => {
    if (i < f.ring) return;
    const active = i === f.ring;
    const p = project(cam, ring.x, ring.y, ring.z);
    if (!p) return;
    const r = Math.max(6, ring.r * p.s);
    if (p.x < -r * 2 || p.x > W + r * 2 || p.y < -r * 2 || p.y > H + r * 2) return;
    const pulse = active ? 1 + Math.sin(t * 4) * 0.045 : 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse);
    ctx.lineWidth = Math.max(3, r * 0.11);
    ctx.strokeStyle = active ? '#ffd166' : 'rgba(160,220,255,0.55)';
    ctx.shadowColor = active ? '#ffb703' : 'transparent';
    ctx.shadowBlur = active ? 26 : 0;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
    ctx.lineWidth = Math.max(1.5, r * 0.04);
    ctx.strokeStyle = active ? '#fff3d6' : 'rgba(220,240,255,0.5)';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, 7); ctx.stroke();
    // Chevron studs around the active ring.
    if (active) {
      ctx.fillStyle = '#ff8c42';
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + t * 0.7;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(2.5, r * 0.07), 0, 7);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff8e6';
      ctx.font = `700 ${Math.max(13, Math.min(26, r * 0.34))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), 0, -r - 12);
    }
    ctx.restore();
  });
}

function planeShadow(ctx, f) {
  const cam = camera(f);
  const g = Math.max(terrainHeight(f.x, f.z), 0);
  const p = project(cam, f.x, g + 1, f.z);
  if (!p || f.y - g > 420) return;
  const r = Math.max(6, 190 * p.s * (1 - (f.y - g) / 520));
  ctx.fillStyle = 'rgba(10,30,20,0.30)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r, r * 0.24, 0, 0, 7);
  ctx.fill();
}

// The courier plane, chase view: banking wings, lit canopy, spinning prop.
function plane(ctx, f) {
  const cx = W / 2;
  const cy = H * 0.60 + Math.sin(f.pitch) * -46;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-f.roll * 0.82);
  const u = 1; // unit scale; the plane is a fixed size in chase view
  // Tailplane + fin
  ctx.fillStyle = '#d64541';
  ctx.beginPath();
  ctx.moveTo(-58 * u, 34 * u); ctx.lineTo(58 * u, 34 * u);
  ctx.lineTo(44 * u, 48 * u); ctx.lineTo(-44 * u, 48 * u);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7 * u, 30 * u); ctx.lineTo(0, -34 * u); ctx.lineTo(9 * u, 30 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('S', 1, 8);
  // Main wing (behind fuselage top edge, tips with lights)
  const wingGrad = ctx.createLinearGradient(-215, 0, 215, 0);
  wingGrad.addColorStop(0, '#e8eef2'); wingGrad.addColorStop(0.5, '#fdfdfd'); wingGrad.addColorStop(1, '#e8eef2');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-218 * u, 6 * u);
  ctx.quadraticCurveTo(-120 * u, -16 * u, -34 * u, -12 * u);
  ctx.lineTo(34 * u, -12 * u);
  ctx.quadraticCurveTo(120 * u, -16 * u, 218 * u, 6 * u);
  ctx.lineTo(206 * u, 24 * u);
  ctx.quadraticCurveTo(110 * u, 12 * u, 34 * u, 14 * u);
  ctx.lineTo(-34 * u, 14 * u);
  ctx.quadraticCurveTo(-110 * u, 12 * u, -206 * u, 24 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // Wing stripes + nav lights
  ctx.fillStyle = '#d64541';
  ctx.fillRect(-196 * u, 2 * u, 26 * u, 15 * u);
  ctx.fillRect(170 * u, 2 * u, 26 * u, 15 * u);
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath(); ctx.arc(-216 * u, 12 * u, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#2ee66b';
  ctx.beginPath(); ctx.arc(216 * u, 12 * u, 6, 0, 7); ctx.fill();
  // Fuselage
  const body = ctx.createLinearGradient(0, -60, 0, 60);
  body.addColorStop(0, '#ffffff'); body.addColorStop(0.55, '#f2e9d8'); body.addColorStop(1, '#d9c9a8');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 4 * u, 37 * u, 58 * u, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.3)'; ctx.stroke();
  // Courier stripe + mail sack roundel
  ctx.fillStyle = '#1d7a8c';
  ctx.beginPath(); ctx.ellipse(0, 30 * u, 34 * u, 13 * u, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(0, 30 * u, 10 * u, 0, 7); ctx.fill();
  ctx.fillStyle = '#7a4a12';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('✉', 0, 34 * u);
  // Canopy, lit from inside
  const canopy = ctx.createLinearGradient(0, -56, 0, -6);
  canopy.addColorStop(0, '#bfe9ff'); canopy.addColorStop(0.6, '#5db6dd'); canopy.addColorStop(1, '#2b7fa8');
  ctx.fillStyle = canopy;
  ctx.beginPath(); ctx.ellipse(0, -30 * u, 24 * u, 30 * u, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#274b63'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-8 * u, -44 * u, 7 * u, 13 * u, -0.4, 0, 7); ctx.fill();
  // Pilot silhouette
  ctx.fillStyle = '#274b63';
  ctx.beginPath(); ctx.arc(0, -34 * u, 9 * u, 0, 7); ctx.fill();
  ctx.fillRect(-11 * u, -28 * u, 22 * u, 12 * u);
  // Prop blur ahead of the nose
  if (f.throttle > 0.02 || f.speed > 6) {
    ctx.fillStyle = 'rgba(230,240,248,0.28)';
    ctx.beginPath(); ctx.ellipse(0, -66 * u, 62 * u, 13 * u, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(60,70,80,0.55)'; ctx.lineWidth = 4;
    const a = f.propAngle;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -58 * u, -66 * u + Math.sin(a) * 8 * u);
    ctx.lineTo(Math.cos(a) * 58 * u, -66 * u - Math.sin(a) * 8 * u);
    ctx.stroke();
  }
  // Fixed gear
  if (!f.airborne || f.y < 130) {
    ctx.strokeStyle = '#3c4148'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-26 * u, 44 * u); ctx.lineTo(-38 * u, 72 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(26 * u, 44 * u); ctx.lineTo(38 * u, 72 * u); ctx.stroke();
    ctx.fillStyle = '#22262c';
    ctx.beginPath(); ctx.ellipse(-40 * u, 78 * u, 10 * u, 14 * u, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(40 * u, 78 * u, 10 * u, 14 * u, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#cfd8de';
    ctx.beginPath(); ctx.arc(-40 * u, 78 * u, 4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(40 * u, 78 * u, 4, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function gauge(ctx, x, y, r, label, value, frac, colour) {
  ctx.fillStyle = '#101c28';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3d5a73'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(160,210,240,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
    ctx.lineTo(x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * (r - 13), y + Math.sin(na) * (r - 13));
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#cfe9f7';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(value, x, y + r * 0.52);
  ctx.fillStyle = '#7fb3d5';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText(label, x, y + r * 0.52 + 14);
}

function instruments(ctx, f) {
  // Cockpit coaming along the bottom, gauges lit amber/teal.
  const top = H - 118;
  const g = ctx.createLinearGradient(0, top, 0, H);
  g.addColorStop(0, '#22384c'); g.addColorStop(1, '#0d1826');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, top + 26);
  ctx.quadraticCurveTo(W / 2, top - 34, W, top + 26);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3d5a73'; ctx.lineWidth = 2; ctx.stroke();

  const knots = Math.round(f.speed * 1.944);
  const feet = Math.max(0, Math.round((f.y - 12) * 3.281));
  const deg = headingDeg(f.heading);
  const cy = H - 58, r = 46;
  gauge(ctx, W / 2 - 330, cy, r, 'ALT FT', String(feet), feet / 4000, '#ffd166');
  gauge(ctx, W / 2 - 205, cy, r, 'SPD KT', String(knots), knots / 230, '#2ee6a8');
  // Attitude ball in the middle.
  const ax = W / 2 - 80;
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, cy, r, 0, 7); ctx.clip();
  ctx.translate(ax, cy); ctx.rotate(-f.roll);
  ctx.fillStyle = '#3d8fd1'; ctx.fillRect(-r, -r + f.pitch * 90, r * 2, r * 2);
  ctx.fillStyle = '#8a6b42'; ctx.fillRect(-r, f.pitch * 90, r * 2, r);
  ctx.fillStyle = '#fff'; ctx.fillRect(-r, f.pitch * 90 - 1.5, r * 2, 3);
  ctx.restore();
  ctx.strokeStyle = '#3d5a73'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(ax, cy, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax - 26, cy); ctx.lineTo(ax - 8, cy); ctx.lineTo(ax, cy + 7);
  ctx.lineTo(ax + 8, cy); ctx.lineTo(ax + 26, cy);
  ctx.stroke();
  ctx.fillStyle = '#7fb3d5'; ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', ax, cy + r * 0.52 + 14);
  gauge(ctx, W / 2 + 45, cy, r, 'HDG', `${String(deg).padStart(3, '0')}° ${compass(deg)}`, deg / 360, '#7dd3fc');
  gauge(ctx, W / 2 + 170, cy, r, 'VSI', `${f.vsi >= 0 ? '+' : ''}${Math.round(f.vsi * 197)}`, 0.5 + f.vsi / 60, '#f9a8d4');
  // Throttle quadrant.
  const tx = W / 2 + 262, ty = H - 104;
  ctx.fillStyle = '#101c28';
  ctx.beginPath(); ctx.roundRect(tx, ty, 34, 92, 8); ctx.fill();
  ctx.strokeStyle = '#3d5a73'; ctx.stroke();
  ctx.fillStyle = '#2ee6a8';
  const th = 84 * f.throttle;
  ctx.fillRect(tx + 5, ty + 88 - th, 24, th);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(tx - 4, ty + 84 - th, 42, 9);
  ctx.fillStyle = '#7fb3d5'; ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText('THR', tx + 17, ty - 6);
  ctx.fillStyle = '#cfe9f7'; ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`${Math.round(f.throttle * 100)}%`, tx + 17, H - 4);
  // Warning lamps.
  const lamps = [
    ['STALL', f.stall, '#ff3b30'],
    ['GEAR', !f.airborne || f.y < 130, '#2ee66b'],
    ['RING', f.ring < RINGS.length, '#ffd166'],
  ];
  lamps.forEach(([label, on, colour], i) => {
    const lx = W / 2 - 452, ly = H - 96 + i * 30;
    ctx.fillStyle = on ? colour : '#26384a';
    ctx.shadowColor = on ? colour : 'transparent';
    ctx.shadowBlur = on ? 12 : 0;
    ctx.beginPath(); ctx.arc(lx, ly, 8, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = on ? '#eaf6ff' : '#5b7a94';
    ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(label, lx + 15, ly + 4);
  });
}

function chip(ctx, x, y, text, align = 'left') {
  ctx.font = '700 19px system-ui, sans-serif';
  const wdt = ctx.measureText(text).width + 30;
  const left = align === 'right' ? x - wdt : align === 'center' ? x - wdt / 2 : x;
  ctx.fillStyle = 'rgba(10,26,40,0.72)';
  ctx.beginPath(); ctx.roundRect(left, y, wdt, 38, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,240,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#eaf6ff'; ctx.textAlign = 'center';
  ctx.fillText(text, left + wdt / 2, y + 26);
}

function hud(ctx, f, t) {
  const feet = Math.max(0, Math.round((f.y - 12) * 3.281));
  const knots = Math.round(f.speed * 1.944);
  const deg = headingDeg(f.heading);
  chip(ctx, 22, 20, `ALT ${feet} ft`);
  chip(ctx, 22, 68, `SPD ${knots} kt`);
  chip(ctx, W - 22, 20, `HDG ${String(deg).padStart(3, '0')}° ${compass(deg)}`, 'right');
  chip(ctx, W - 22, 68, `TIME ${fmtTime(f.time)}`, 'right');
  chip(ctx, W / 2, 20, `RING ${Math.min(f.ring + 1, RINGS.length)} / ${RINGS.length}   ·   SCORE ${f.score}`, 'center');

  // Next-ring marker with distance; arrow at the edge when off-screen.
  const ring = RINGS[f.ring];
  if (ring && f.screen === 'fly') {
    const cam = camera(f);
    const p = project(cam, ring.x, ring.y, ring.z);
    const dist = Math.round(Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z));
    if (p) {
      const mx = Math.max(70, Math.min(W - 70, p.x));
      const my = Math.max(130, Math.min(H - 190, p.y));
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.atan2(p.y - my, p.x - mx) + Math.PI / 2);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(0, 4); ctx.lineTo(-13, 12);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff3d6';
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6;
      ctx.fillText(`${ring.name} · ${dist} m`, mx, my + 38);
      ctx.shadowBlur = 0;
    } else {
      ctx.font = '700 18px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`⟲  ${ring.name} is behind you · ${dist} m`, W / 2, 128);
    }
  }
  if (f.messageT > 0 && f.message) {
    ctx.font = '700 24px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,26,40,0.72)';
    const wdt = ctx.measureText(f.message).width + 44;
    ctx.beginPath(); ctx.roundRect(W / 2 - wdt / 2, 122, wdt, 44, 12); ctx.fill();
    ctx.fillStyle = '#ffe9a3';
    ctx.fillText(f.message, W / 2, 152);
  }
  if (f.screen === 'fly' && !f.airborne && f.speed < 4) {
    ctx.font = '700 26px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 8;
    ctx.fillText('Hold SHIFT for throttle — roll down the runway, then pull up with S', W / 2, H - 168);
    ctx.shadowBlur = 0;
  }
  if (f.stall && f.airborne && Math.floor(t * 3) % 2 === 0) {
    ctx.font = '800 34px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5147';
    ctx.fillText('STALL — nose down, add throttle', W / 2, 212);
  }
}

function panel(ctx, title, lines, accent = '#ffd166') {
  const wdt = 760, hgt = 118 + lines.length * 34;
  const x = W / 2 - wdt / 2, y = H / 2 - hgt / 2 - 30;
  ctx.fillStyle = 'rgba(8,22,36,0.84)';
  ctx.beginPath(); ctx.roundRect(x, y, wdt, hgt, 22); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText(title, W / 2, y + 72);
  ctx.font = '500 22px system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillStyle = line.startsWith('▶') ? '#ffe9a3' : '#dceefb';
    if (line.startsWith('▶')) ctx.font = '700 24px system-ui, sans-serif';
    else ctx.font = '500 22px system-ui, sans-serif';
    ctx.fillText(line, W / 2, y + 122 + i * 34);
  });
}

export function draw(ctx, f, t) {
  ctx.save();
  if (f.shake > 0) {
    ctx.translate((Math.random() - 0.5) * 16 * f.shake, (Math.random() - 0.5) * 12 * f.shake);
  }
  sky(ctx, f, t);
  terrain(ctx, f);
  runway(ctx, f, t);
  props(ctx, f);
  rings(ctx, f, t);
  clouds(ctx, f);
  planeShadow(ctx, f);
  plane(ctx, f);
  ctx.restore();
  instruments(ctx, f);
  hud(ctx, f, t);

  if (f.screen === 'title') {
    panel(ctx, 'SKYRING COURIER', [
      'The island mail plane is fuelled and the rings are lit.',
      'Take off, thread all 8 golden rings in order, beat the clock.',
      'SHIFT / CTRL throttle · W/S pitch · A/D bank · mouse steers',
      'Centre of the ring scores most. Slow flight stalls. Land gently!',
      f.best ? `Best score so far: ${f.best}` : 'First delivery of the day — good luck, courier.',
      '▶  Press ENTER or click to start the engine',
    ]);
  } else if (f.screen === 'done') {
    panel(ctx, 'DELIVERY COMPLETE!', [
      `All 8 rings threaded in ${fmtTime(f.time)}.`,
      `Ring points ${f.score - (f.timeBonus || 0)}  +  time bonus ${f.timeBonus || 0}`,
      `FINAL SCORE  ${f.score}${f.best === f.score ? '   ★ new best!' : `   (best ${f.best})`}`,
      'The islanders get their letters before lunch.',
      '▶  Press R or click to fly the route again',
    ], '#2ee6a8');
  } else if (f.screen === 'crashed') {
    panel(ctx, 'DOWN IN ONE PIECE', [
      f.crashWhy || 'That landing was more of an arrival.',
      `Rings cleared: ${f.ring} / ${RINGS.length}   ·   Score ${f.score}   ·   Time ${fmtTime(f.time)}`,
      'The courier walks away. The plane needs a stern talking-to.',
      '▶  Press R or click to try again',
    ], '#ff8c66');
  }
}
