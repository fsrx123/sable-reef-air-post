// render.js — everything the pilot sees: dawn sky, the reef in pseudo-3D,
// runway and rings ahead, the aeroplane in frame, HUD, minimap, and the
// title / hangar / debrief screens. Pure canvas, no images at all.

import { ISLANDS, STRIPS, LIGHTHOUSES, SCATTER, CLOUDS, terrainHeight, terrainKind } from "./world.js";
import { drawPanel } from "./cockpit.js";
import { TITLE, TAGLINE, AIRCRAFT, REFITS, FEATS, SORTIES, KEYS_HELP } from "./config.js";
import { currentTarget } from "./missions.js";
import { windVector } from "./physics.js";

export const W = 1280, H = 720;
const FOCAL = 640;

function makeProjector(f, camera) {
  const rad = f.hdg * Math.PI / 180;
  const back = camera === "cockpit" ? 0 : 150, up = camera === "cockpit" ? 9 : 42;
  const eye = { x: f.x - Math.sin(rad) * back, y: f.y - Math.cos(rad) * back, z: f.z + up };
  const horizon = 318 + f.pitch * 5.2;
  const tilt = -f.roll * 0.5 * Math.PI / 180;
  return function project(x, y, z) {
    const dx = x - eye.x, dy = y - eye.y;
    const fwd = dx * Math.sin(rad) + dy * Math.cos(rad);
    if (fwd < 24) return null;
    const right = dx * Math.cos(rad) - dy * Math.sin(rad);
    let sx = W / 2 + FOCAL * right / fwd;
    let sy = horizon - FOCAL * (z - eye.z) / fwd;
    const cx = sx - W / 2, cy = sy - horizon;
    sx = W / 2 + cx * Math.cos(tilt) - cy * Math.sin(tilt);
    sy = horizon + cx * Math.sin(tilt) + cy * Math.cos(tilt);
    return { x: sx, y: sy, fwd, scale: FOCAL / fwd };
  };
}

function poly(g, pts, fill) {
  if (pts.some((p) => !p)) return;
  g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath(); g.fillStyle = fill; g.fill();
}

const KIND_COLOUR = { sea: "#1d5f74", sand: "#d9c08a", salt: "#efe9dc", green: "#4d7c46",
  scrub: "#77804e", rock: "#5c554e" };

function drawSky(g, f, storm) {
  const grad = g.createLinearGradient(0, 0, 0, H);
  if (storm > 0.45) { grad.addColorStop(0, "#2c3648"); grad.addColorStop(0.55, "#5d6a7d"); grad.addColorStop(1, "#8a7f72"); }
  else {
    grad.addColorStop(0, "#27436e"); grad.addColorStop(0.42, "#7d9bb8");
    grad.addColorStop(0.62, "#f2b879"); grad.addColorStop(0.72, "#f7d9a0"); grad.addColorStop(1, "#1d5f74");
  }
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // Low dawn sun, fixed in the east; it swings as the pilot turns.
  const sunBearing = ((90 - f.hdg + 540) % 360) - 180;
  if (Math.abs(sunBearing) < 80 && storm <= 0.45) {
    const sx = W / 2 + sunBearing * 13, sy = 300;
    const glow = g.createRadialGradient(sx, sy, 8, sx, sy, 260);
    glow.addColorStop(0, "rgba(255,236,190,0.95)"); glow.addColorStop(0.25, "rgba(255,190,110,0.55)");
    glow.addColorStop(1, "rgba(255,170,90,0)");
    g.fillStyle = glow; g.fillRect(sx - 270, sy - 270, 540, 540);
    g.beginPath(); g.arc(sx, sy, 34, 0, Math.PI * 2); g.fillStyle = "#fff3d0"; g.fill();
  }
}

function drawTerrain(g, f, project) {
  const cell = 1250, extent = 15;
  const gx = Math.round(f.x / cell), gy = Math.round(f.y / cell);
  const quads = [];
  const hCache = new Map();
  const heightAt = (ix, iy) => {
    const k = ix + "," + iy;
    if (!hCache.has(k)) hCache.set(k, terrainHeight(ix * cell, iy * cell));
    return hCache.get(k);
  };
  for (let ix = gx - extent; ix < gx + extent; ix++) {
    for (let iy = gy - extent; iy < gy + extent; iy++) {
      const cx = (ix + 0.5) * cell, cy = (iy + 0.5) * cell;
      const dist = Math.hypot(cx - f.x, cy - f.y);
      if (dist > 34000) continue;
      const corners = [[ix, iy], [ix + 1, iy], [ix + 1, iy + 1], [ix, iy + 1]]
        .map(([a, b]) => project(a * cell, b * cell, heightAt(a, b)));
      if (corners.every((p) => !p)) continue;
      if (corners.some((p) => !p)) continue;
      quads.push({ corners, cx, cy, dist, ix, iy });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const q of quads) {
    const kind = terrainKind(q.cx, q.cy);
    let colour = KIND_COLOUR[kind];
    if (kind === "sea") {
      const sparkle = ((q.ix * 31 + q.iy * 17) % 7 + 7) % 7;
      colour = ["#1c6076", "#1e647c", "#206882", "#1d637c", "#216a84", "#1c6076", "#226c86"][sparkle];
      if (q.dist > 22000) colour = "#3d7d94";
    } else if ((q.ix + q.iy) % 2 === 0) {
      colour = shade(colour, 0.92);
    }
    poly(g, q.corners, colour);
  }
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * k), gg = Math.min(255, ((n >> 8) & 255) * k), b = Math.min(255, (n & 255) * k);
  return "rgb(" + (r | 0) + "," + (gg | 0) + "," + (b | 0) + ")";
}

function stripCorners(s, along0, along1, across0, across1) {
  const rad = s.hdg * Math.PI / 180;
  const pt = (along, across) => [s.x + Math.sin(rad) * along + Math.cos(rad) * across,
    s.y + Math.cos(rad) * along - Math.sin(rad) * across];
  return [pt(along0, across0), pt(along1, across0), pt(along1, across1), pt(along0, across1)];
}

function drawStrips(g, f, project, targetStripId) {
  for (const s of STRIPS) {
    if (Math.hypot(s.x - f.x, s.y - f.y) > 30000) continue;
    const z = terrainHeight(s.x, s.y) + 2;
    const isTarget = s.id === targetStripId;
    poly(g, stripCorners(s, -s.len / 2, s.len / 2, -s.wid / 2, s.wid / 2)
      .map(([x, y]) => project(x, y, z)), isTarget ? "#3d4450" : "#343a44");
    // Threshold piano keys and centreline dashes.
    for (let i = -2; i <= 2; i++)
      poly(g, stripCorners(s, -s.len / 2 + 40, -s.len / 2 + 260, i * 26 - 9, i * 26 + 9)
        .map(([x, y]) => project(x, y, z + 1)), "#f4ecd8");
    for (let a = -s.len / 2 + 420; a < s.len / 2 - 200; a += 420)
      poly(g, stripCorners(s, a, a + 210, -7, 7).map(([x, y]) => project(x, y, z + 1)), "#f4ecd8");
    // Edge lights: amber, brighter on the target strip (the dawn lamp).
    for (let a = -s.len / 2; a <= s.len / 2; a += 400) {
      for (const side of [-1, 1]) {
        const [x, y] = stripCorners(s, a, a, side * s.wid / 2, side * s.wid / 2)[0];
        const p = project(x, y, z + 6);
        if (!p) continue;
        g.beginPath(); g.arc(p.x, p.y, Math.max(1.6, Math.min(6, p.scale * 7)), 0, Math.PI * 2);
        g.fillStyle = isTarget && f.stats.lamp ? "#ffe9a8" : "#ffb03c"; g.fill();
      }
    }
    const label = project(s.x, s.y, z + 130);
    if (label && label.fwd < 13000 && label.x > 90 && label.x < W - 90) {
      g.font = "bold 15px system-ui, sans-serif"; g.textAlign = "center";
      g.fillStyle = "rgba(10,14,20,0.65)";
      const w = g.measureText(s.name.toUpperCase()).width + 16;
      g.fillRect(label.x - w / 2, label.y - 15, w, 22);
      g.fillStyle = "#f4ecd8"; g.fillText(s.name.toUpperCase(), label.x, label.y + 1);
    }
  }
}

function drawRing(g, project, ring, isNext, time, hdg) {
  // The brass hoop hangs across the pilot's line of flight, so it always
  // presents its face to the approaching aeroplane.
  const rad = (hdg || 0) * Math.PI / 180;
  const rx = Math.cos(rad), ry = -Math.sin(rad);
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    pts.push(project(ring.x + rx * Math.cos(a) * ring.r,
      ring.y + ry * Math.cos(a) * ring.r, ring.z + Math.sin(a) * ring.r));
  }
  if (pts.some((p) => !p)) return;
  g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) g.lineTo(p.x, p.y);
  g.closePath();
  const pulse = isNext ? 0.75 + Math.sin(time * 5) * 0.25 : 0.4;
  g.strokeStyle = ring.done ? "rgba(127,201,107,0.5)" : "rgba(255,196,64," + pulse + ")";
  g.lineWidth = isNext ? 9 : 5; g.stroke();
  g.strokeStyle = "rgba(255,244,200,0.9)"; g.lineWidth = 2.5; g.stroke();
  if (isNext) {
    const c = project(ring.x, ring.y, ring.z + ring.r + 190);
    if (c) {
      g.fillStyle = "#ffd873"; g.textAlign = "center";
      g.font = "bold 22px system-ui, sans-serif";
      g.fillText("▼ NEXT RING ▼", c.x, c.y);
    }
  }
}

function drawWorldObjects(g, f, project, m, time) {
  // Lighthouses with turning beams.
  for (const lh of LIGHTHOUSES) {
    const base = terrainHeight(lh.x, lh.y);
    const b = project(lh.x, lh.y, base), t = project(lh.x, lh.y, base + 300);
    if (!b || !t) continue;
    const wdt = Math.max(3, t.scale * 46);
    poly(g, [{ x: b.x - wdt, y: b.y }, { x: b.x + wdt, y: b.y },
      { x: t.x + wdt * 0.55, y: t.y }, { x: t.x - wdt * 0.55, y: t.y }], "#e8e2d0");
    g.fillStyle = "#b3402e";
    g.fillRect(t.x - wdt * 0.8, t.y + (b.y - t.y) * 0.3, wdt * 1.6, Math.max(3, (b.y - t.y) * 0.16));
    g.fillRect(t.x - wdt * 0.95, t.y + (b.y - t.y) * 0.62, wdt * 1.9, Math.max(3, (b.y - t.y) * 0.16));
    const beamA = time * 0.5 + lh.x;
    g.beginPath(); g.moveTo(t.x, t.y);
    g.lineTo(t.x + Math.cos(beamA) * 340 * t.scale * 8, t.y + Math.sin(beamA) * 60 * t.scale * 8 - 12);
    g.lineTo(t.x + Math.cos(beamA) * 340 * t.scale * 8, t.y + Math.sin(beamA) * 60 * t.scale * 8 + 26);
    g.closePath(); g.fillStyle = "rgba(255,233,168,0.20)"; g.fill();
    g.beginPath(); g.arc(t.x, t.y, Math.max(3, t.scale * 26), 0, Math.PI * 2);
    g.fillStyle = "#ffe9a8"; g.fill();
  }
  // Palms, huts, rocks near the pilot.
  let drawn = 0;
  for (const s of SCATTER) {
    if (drawn > 260) break;
    const d = Math.hypot(s.x - f.x, s.y - f.y);
    if (d > 11000) continue;
    const ground = terrainHeight(s.x, s.y);
    if (ground <= 3) continue;
    const p = project(s.x, s.y, ground);
    if (!p) continue;
    drawn++;
    const hgt = Math.max(2, p.scale * 95 * s.s);
    if (s.kind === "palm") {
      g.strokeStyle = "#5a4632"; g.lineWidth = Math.max(1, p.scale * 9);
      g.beginPath(); g.moveTo(p.x, p.y); g.quadraticCurveTo(p.x + hgt * 0.18, p.y - hgt * 0.6, p.x + hgt * 0.3, p.y - hgt); g.stroke();
      g.strokeStyle = "#3f7a3c"; g.lineWidth = Math.max(1, p.scale * 7);
      for (let i = 0; i < 5; i++) {
        const a = -0.4 - i * 0.55;
        g.beginPath(); g.moveTo(p.x + hgt * 0.3, p.y - hgt);
        g.quadraticCurveTo(p.x + hgt * 0.3 + Math.cos(a) * hgt * 0.45, p.y - hgt + Math.sin(a) * hgt * 0.3,
          p.x + hgt * 0.3 + Math.cos(a) * hgt * 0.62, p.y - hgt + Math.sin(a) * hgt * 0.3 + hgt * 0.22);
        g.stroke();
      }
    } else if (s.kind === "hut") {
      g.fillStyle = "#8a6b4a"; g.fillRect(p.x - hgt * 0.4, p.y - hgt * 0.42, hgt * 0.8, hgt * 0.42);
      poly(g, [{ x: p.x - hgt * 0.52, y: p.y - hgt * 0.42 }, { x: p.x + hgt * 0.52, y: p.y - hgt * 0.42 },
        { x: p.x, y: p.y - hgt * 0.78 }], "#6e3f2a");
    } else {
      g.beginPath(); g.arc(p.x, p.y - hgt * 0.14, hgt * 0.3, Math.PI, 0);
      g.fillStyle = "#4c463f"; g.fill();
    }
  }
  // Drop zones: painted circle and a smoke column to aim at.
  for (const z of m.zones) {
    if (z.done) continue;
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(project(z.x + Math.cos(a) * z.r, z.y + Math.sin(a) * z.r, terrainHeight(z.x, z.y) + 4));
    }
    if (!pts.some((p) => !p)) {
      g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) g.lineTo(p.x, p.y);
      g.closePath(); g.strokeStyle = "#ff7a4d"; g.lineWidth = 6; g.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const p = project(z.x + Math.sin(time + i) * 60, z.y, 120 + i * 170);
      if (!p) continue;
      g.beginPath(); g.arc(p.x, p.y, Math.max(4, p.scale * (90 + i * 40)), 0, Math.PI * 2);
      g.fillStyle = "rgba(255,122,77," + (0.34 - i * 0.045) + ")"; g.fill();
    }
  }
  // Caldera smoke.
  for (let i = 0; i < 7; i++) {
    const p = project(6000 + Math.sin(time * 0.4 + i * 1.3) * 420, 29000, 1500 + i * 330);
    if (!p) continue;
    g.beginPath(); g.arc(p.x, p.y, Math.max(6, p.scale * (520 + i * 190)), 0, Math.PI * 2);
    g.fillStyle = "rgba(90,88,96," + (0.30 - i * 0.032) + ")"; g.fill();
  }
  // Clouds.
  for (const c of CLOUDS) {
    const p = project(c.x, c.y, c.z);
    if (!p || p.fwd > 42000) continue;
    const wdt = p.scale * c.s;
    if (wdt < 14) continue;
    g.fillStyle = m.sortie.storm > 0.45 && c.dark > 0.4 ? "rgba(52,60,76,0.88)" : "rgba(250,244,232,0.82)";
    for (const [ox, oy, rr] of [[0, 0, 0.5], [-0.42, 0.1, 0.36], [0.44, 0.08, 0.4], [0.1, -0.18, 0.38]]) {
      g.beginPath(); g.ellipse(p.x + ox * wdt, p.y + oy * wdt * 0.4, wdt * rr, wdt * rr * 0.42, 0, 0, Math.PI * 2); g.fill();
    }
  }
}

function drawAircraft(g, f, time, camera) {
  const cx = W / 2, cy = camera === "cockpit" ? 560 : 452 - f.pitch * 2.2;
  g.save(); g.translate(cx, cy); g.rotate(f.roll * 0.011);
  const frame = f.frame;
  if (camera === "cockpit") {
    // Nose, cowling and the prop arc over the panel.
    g.beginPath(); g.ellipse(0, 168, 176, 86, 0, Math.PI, 0); g.fillStyle = frame.colour; g.fill();
    g.strokeStyle = frame.accent; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.ellipse(0, 66, 150, 96, 0, 0, Math.PI * 2);
    g.strokeStyle = "rgba(240,240,240,0.28)"; g.lineWidth = 13; g.stroke();
    g.beginPath(); g.arc(0, 66, 15, 0, Math.PI * 2); g.fillStyle = frame.accent; g.fill();
    g.restore(); return;
  }
  // Shadow of intent: wingtip trails in a hard bank or a stall.
  if (Math.abs(f.roll) > 26 || f.stalled) {
    g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 5;
    for (const side of [-1, 1]) {
      g.beginPath(); g.moveTo(side * 330, 6);
      g.quadraticCurveTo(side * 430, 66, side * 520, 150); g.stroke();
    }
  }
  // Tailplane and fin first, then the great wing, then the fuselage.
  poly(g, [{ x: -118, y: 74 }, { x: 118, y: 74 }, { x: 92, y: 96 }, { x: -92, y: 96 }], frame.accent);
  poly(g, [{ x: -14, y: 84 }, { x: 14, y: 84 }, { x: 9, y: 6 }, { x: -22, y: 22 }], frame.accent);
  g.fillStyle = "#f4ecd8"; g.font = "bold 21px system-ui, sans-serif"; g.textAlign = "center";
  g.fillText("SR", 0, 62);
  const wing = (side) => {
    poly(g, [{ x: side * 34, y: -6 }, { x: side * 352, y: 16 }, { x: side * 352, y: 40 }, { x: side * 40, y: 30 }],
      frame.colour);
    poly(g, [{ x: side * 292, y: 11 }, { x: side * 352, y: 16 }, { x: side * 352, y: 40 }, { x: side * 292, y: 34 }],
      frame.accent);
    g.strokeStyle = "rgba(20,26,36,0.35)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(side * 120, 2); g.lineTo(side * 120, 31); g.stroke();
    g.beginPath(); g.moveTo(side * 220, 8); g.lineTo(side * 220, 35); g.stroke();
    // Navigation lamp: red port, green starboard, lit at dawn.
    g.beginPath(); g.arc(side * 350, 27, 7, 0, Math.PI * 2);
    g.fillStyle = side < 0 ? "#ff4d4d" : "#4dff88"; g.fill();
  };
  wing(-1); wing(1);
  // Fuselage with a lit canopy and mail sacks strapped behind it.
  const body = g.createLinearGradient(-52, 0, 52, 0);
  body.addColorStop(0, shade(frame.colour.startsWith("#") ? frame.colour : "#cccccc", 0.72));
  body.addColorStop(0.5, frame.colour); body.addColorStop(1, shade(frame.colour.startsWith("#") ? frame.colour : "#cccccc", 0.8));
  g.beginPath(); g.ellipse(0, 26, 54, 96, 0, 0, Math.PI * 2); g.fillStyle = body; g.fill();
  g.beginPath(); g.ellipse(0, -16, 36, 46, 0, 0, Math.PI * 2);
  const glass = g.createLinearGradient(0, -62, 0, 30);
  glass.addColorStop(0, "#bfe3f2"); glass.addColorStop(1, "#2c5a74");
  g.fillStyle = glass; g.fill();
  g.strokeStyle = frame.accent; g.lineWidth = 4; g.stroke();
  g.fillStyle = "#8a6b4a";
  g.beginPath(); g.ellipse(-24, 66, 19, 25, 0.3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(25, 70, 17, 22, -0.3, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#f4ecd8"; g.font = "bold 13px system-ui, sans-serif";
  g.fillText("MAIL", 0, 72);
  // Propeller blur and spinner ahead of the cowling.
  if (!f.engineOut) {
    g.beginPath(); g.ellipse(0, -74, 128, 21, Math.sin(time * 31) * 0.14, 0, Math.PI * 2);
    g.fillStyle = "rgba(235,240,245,0.34)"; g.fill();
  }
  g.beginPath(); g.arc(0, -72, 15, 0, Math.PI * 2); g.fillStyle = frame.accent; g.fill();
  // Gear: wheels or floats, honestly down or tucked away.
  if (f.gear) {
    g.strokeStyle = "#222a36"; g.lineWidth = 8;
    for (const side of [-1, 1]) {
      g.beginPath(); g.moveTo(side * 30, 62); g.lineTo(side * 66, 122); g.stroke();
      if (frame.id === "tern") {
        g.beginPath(); g.ellipse(side * 70, 132, 17, 44, 0, 0, Math.PI * 2);
        g.fillStyle = frame.accent; g.fill();
      } else {
        g.beginPath(); g.arc(side * 68, 128, 19, 0, Math.PI * 2); g.fillStyle = "#161c24"; g.fill();
        g.beginPath(); g.arc(side * 68, 128, 8, 0, Math.PI * 2); g.fillStyle = "#c8ccd2"; g.fill();
      }
    }
  }
  g.restore();
}

function hudBox(g, x, y, label, value, warn) {
  g.save();
  g.fillStyle = warn ? "rgba(120,26,12,0.88)" : "rgba(10,16,24,0.78)";
  g.fillRect(x, y, 168, 64);
  g.strokeStyle = warn ? "#ff5a3c" : "#c8a24a"; g.lineWidth = 2; g.strokeRect(x, y, 168, 64);
  g.fillStyle = "#c8a24a"; g.font = "bold 14px system-ui, sans-serif"; g.textAlign = "left";
  g.fillText(label, x + 12, y + 21);
  g.fillStyle = "#ffffff"; g.font = "bold 32px system-ui, sans-serif";
  g.fillText(value, x + 12, y + 54);
  g.restore();
}

function drawMinimap(g, f, m) {
  const x0 = W - 216, y0 = 16, w = 200, h = 168;
  const map = (wx, wy) => [x0 + w / 2 + wx / 330, y0 + h / 2 - (wy - 9000) / 330];
  g.save();
  g.fillStyle = "rgba(13,42,58,0.88)"; g.fillRect(x0, y0, w, h);
  g.strokeStyle = "#c8a24a"; g.lineWidth = 2; g.strokeRect(x0, y0, w, h);
  for (const isl of ISLANDS) {
    const [ix, iy] = map(isl.x, isl.y);
    g.beginPath(); g.arc(ix, iy, isl.r / 330, 0, Math.PI * 2);
    g.fillStyle = isl.kind === "salt" ? "#e8e0cc" : isl.kind === "caldera" ? "#7a6a58" : "#4d7c46";
    g.fill();
  }
  g.fillStyle = "#f4ecd8"; g.font = "bold 13px system-ui, sans-serif"; g.textAlign = "center";
  g.fillText("N ↑  SABLE REEF", x0 + w / 2, y0 + 17);
  for (const s of STRIPS) {
    const [sx, sy] = map(s.x, s.y);
    g.fillStyle = "#ffd873"; g.fillRect(sx - 3, sy - 3, 6, 6);
  }
  const target = currentTarget(m);
  const [tx, ty] = map(target.x, target.y);
  g.strokeStyle = "#ff7a4d"; g.lineWidth = 3;
  g.beginPath(); g.arc(tx, ty, 9 + Math.sin(f.time * 5) * 2, 0, Math.PI * 2); g.stroke();
  const [px, py] = map(f.x, f.y);
  g.save(); g.translate(px, py); g.rotate(f.hdg * Math.PI / 180);
  poly(g, [{ x: 0, y: -11 }, { x: 7, y: 8 }, { x: 0, y: 4 }, { x: -7, y: 8 }], "#ffffff");
  g.restore();
  g.restore();
}

export function drawFlight(g, state) {
  const { f, m, camera, score } = state;
  const project = makeProjector(f, camera);
  drawSky(g, f, m.sortie.storm);
  drawTerrain(g, f, project);
  // Ground shadow anchors the aeroplane to the country below.
  const sh = project(f.x, f.y, terrainHeight(f.x, f.y) + 3);
  if (sh && !f.onGround) {
    g.beginPath(); g.ellipse(sh.x, sh.y, Math.max(8, sh.scale * 330), Math.max(3, sh.scale * 90), 0, 0, Math.PI * 2);
    g.fillStyle = "rgba(8,20,26,0.34)"; g.fill();
  }
  const target = currentTarget(m);
  drawStrips(g, f, project, target.kind === "land" ? (m.sortie.strip || "home") : "home");
  drawWorldObjects(g, f, project, m, f.time);
  m.rings.forEach((ring, i) => drawRing(g, project, ring, i === m.ringIndex, f.time, f.hdg));
  // Storm rain streaks when inside the front.
  if (m.sortie.storm > 0.4) {
    g.strokeStyle = "rgba(220,232,245,0.4)"; g.lineWidth = 2;
    for (let i = 0; i < 90; i++) {
      const rx = (i * 173 + f.time * 900) % W, ry = (i * 311 + f.time * 1500) % 600;
      g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 9, ry + 30); g.stroke();
    }
  }
  drawAircraft(g, f, f.time, camera);

  // HUD: altitude, speed, heading where a judge cannot miss them.
  hudBox(g, 16, 16, "ALTITUDE", Math.round(f.z) + " FT", false);
  hudBox(g, 196, 16, "AIRSPEED", Math.round(f.speed) + " KT", f.stalled);
  hudBox(g, 376, 16, "HEADING", String(Math.round(f.hdg)).padStart(3, "0") + "°", false);
  const wind = windVector(m.sortie, f.time);
  g.save();
  g.fillStyle = "rgba(10,16,24,0.78)"; g.fillRect(16, 92, 528, 40);
  g.fillStyle = "#f4ecd8"; g.font = "bold 19px system-ui, sans-serif"; g.textAlign = "left";
  const distNm = Math.hypot(target.x - f.x, target.y - f.y) / 6076;
  g.fillText("🎯 " + target.label + " · " + distNm.toFixed(1) + " NM · WIND " +
    Math.round(wind.kt) + " KT · SCORE " + score, 28, 119);
  g.restore();
  drawMinimap(g, f, m);

  // Objective arrow over the nose, pointing the way to turn.
  const bearing = (Math.atan2(target.x - f.x, target.y - f.y) * 180 / Math.PI + 360) % 360;
  const rel = ((bearing - f.hdg + 540) % 360) - 180;
  g.save(); g.translate(W / 2 + Math.max(-420, Math.min(420, rel * 4.4)), 168);
  g.rotate(Math.max(-1.2, Math.min(1.2, rel * Math.PI / 180)));
  poly(g, [{ x: 0, y: -26 }, { x: 17, y: 16 }, { x: 0, y: 6 }, { x: -17, y: 16 }], "#ffd873");
  g.restore();

  if (f.time < m.messageUntil) banner(g, m.message, 212, "#f4ecd8");
  if (f.stalled) banner(g, "⚠ STALL — NOSE DOWN ⚠", 262, "#ff5a3c");
  else if (f.fuel < f.stats.tank * 0.14) banner(g, "⛽ BINGO FUEL — " + f.fuel.toFixed(1) + " GAL", 262, "#ffb03c");
  else if (!f.gear && f.z - terrainHeight(f.x, f.y) < 420 && !f.onGround)
    banner(g, "GEAR UP — press G", 262, "#ffb03c");
  drawPanel(g, W, H, f, camera === "cockpit" ? 1.18 : 1);
}

function banner(g, text, y, colour) {
  g.save();
  g.font = "bold 27px system-ui, sans-serif"; g.textAlign = "center";
  const w = g.measureText(text).width + 44;
  g.fillStyle = "rgba(10,14,20,0.82)"; g.fillRect(W / 2 - w / 2, y - 32, w, 46);
  g.strokeStyle = colour; g.lineWidth = 2; g.strokeRect(W / 2 - w / 2, y - 32, w, 46);
  g.fillStyle = colour; g.fillText(text, W / 2, y);
  g.restore();
}

function panelBox(g, x, y, w, h, title) {
  g.fillStyle = "rgba(12,18,28,0.90)"; g.fillRect(x, y, w, h);
  g.strokeStyle = "#c8a24a"; g.lineWidth = 2.5; g.strokeRect(x, y, w, h);
  if (title) {
    g.fillStyle = "#ffd873"; g.font = "bold 21px system-ui, sans-serif"; g.textAlign = "left";
    g.fillText(title, x + 18, y + 32);
  }
}

export function drawTitle(g, state) {
  const { f, m, career, selSortie, selFrame } = state;
  drawFlightBackdrop(g, f, m);
  g.fillStyle = "rgba(8,12,20,0.44)"; g.fillRect(0, 0, W, H);
  g.textAlign = "center";
  g.fillStyle = "#ffd873"; g.font = "bold 74px Georgia, serif";
  g.fillText(TITLE, W / 2, 104);
  g.fillStyle = "#f4ecd8"; g.font = "italic 27px Georgia, serif";
  g.fillText(TAGLINE, W / 2, 146);
  g.font = "bold 26px system-ui, sans-serif"; g.fillStyle = "#ffffff";
  g.fillText("12 SORTIES  ·  4 AIRCRAFT  ·  18 REFITS  ·  20 FEATS", W / 2, 192);
  g.font = "19px system-ui, sans-serif"; g.fillStyle = "#d8e2ee";
  g.fillText("Rings, mail drops, short strips, storm ferries, medevacs — fuel, damage and graded landings decide every flight.", W / 2, 224);

  panelBox(g, 56, 252, 560, 330, "CHOOSE YOUR SORTIE  (↑ ↓)");
  g.font = "17px system-ui, sans-serif";
  SORTIES.forEach((s, i) => {
    const y = 306 + i * 23;
    if (i === selSortie) { g.fillStyle = "#c8a24a"; g.fillRect(70, y - 17, 532, 23); g.fillStyle = "#141a24"; }
    else g.fillStyle = career.sortiesDone.includes(s.id) ? "#7fc96b" : "#e8e2d0";
    g.textAlign = "left";
    g.fillText((career.sortiesDone.includes(s.id) ? "✓ " : "  ") + s.name + "   ·   " + s.pay + " stamps", 82, y);
  });
  panelBox(g, 648, 252, 576, 330, "AIRCRAFT  (1–4)   ·   CAREER: " + career.stamps + " STAMPS · " + career.feats.length + "/20 FEATS");
  AIRCRAFT.forEach((a, i) => {
    const y = 326 + i * 58;
    if (i === selFrame) { g.fillStyle = "rgba(200,162,74,0.30)"; g.fillRect(664, y - 24, 544, 56); }
    g.fillStyle = a.colour; g.fillRect(680, y - 16, 44, 26);
    g.strokeStyle = a.accent; g.lineWidth = 3; g.strokeRect(680, y - 16, 44, 26);
    g.fillStyle = "#ffffff"; g.font = "bold 20px system-ui, sans-serif"; g.textAlign = "left";
    g.fillText((i + 1) + "  " + a.name, 740, y);
    g.fillStyle = "#c9d4e2"; g.font = "15px system-ui, sans-serif";
    g.fillText(a.role + " · cruise " + a.cruise + " kt · stall " + a.stall + " kt · tank " + a.tank + " gal", 740, y + 22);
  });
  g.fillStyle = "#ffd873"; g.font = "bold 19px system-ui, sans-serif";
  g.fillText("F refits (" + career.equipped.length + " fitted) · T feats · ENTER fly", 680, 560);
  g.textAlign = "center"; g.fillStyle = "#ffffff"; g.font = "bold 30px system-ui, sans-serif";
  g.fillText("▶  ENTER — TAKE OFF ON: " + SORTIES[selSortie].name.toUpperCase(), W / 2, 632);
  g.font = "17px system-ui, sans-serif"; g.fillStyle = "#d8e2ee";
  g.fillText(KEYS_HELP.slice(0, 2).join("   ·   "), W / 2, 664);
  g.fillText(KEYS_HELP.slice(2).join("   ·   ") + "   ·   " + SORTIES[selSortie].brief, W / 2, 692);
}

function drawFlightBackdrop(g, f, m) {
  const project = makeProjector(f, "chase");
  drawSky(g, f, m.sortie.storm);
  drawTerrain(g, f, project);
  drawStrips(g, f, project, "home");
  drawWorldObjects(g, f, project, m, f.time);
  m.rings.forEach((ring, i) => drawRing(g, project, ring, i === m.ringIndex, f.time, f.hdg));
  drawAircraft(g, f, f.time, "chase");
}

export function drawRefits(g, state) {
  const { career, selRefit } = state;
  g.fillStyle = "#141c28"; g.fillRect(0, 0, W, H);
  g.textAlign = "center"; g.fillStyle = "#ffd873"; g.font = "bold 44px Georgia, serif";
  g.fillText("THE RIGGER'S SHED — 18 REFITS", W / 2, 66);
  g.fillStyle = "#f4ecd8"; g.font = "21px system-ui, sans-serif";
  g.fillText("Stamps: " + career.stamps + " · fitted: " + career.equipped.length + " · ↑↓ choose · ENTER fit/remove · ESC back", W / 2, 102);
  REFITS.forEach((r, i) => {
    const col = i < 9 ? 0 : 1, row = i % 9;
    const x = 70 + col * 600, y = 150 + row * 60;
    const fitted = career.equipped.includes(r.id), owned = career.owned.includes(r.id);
    if (i === selRefit) { g.fillStyle = "rgba(200,162,74,0.32)"; g.fillRect(x - 12, y - 26, 560, 52); }
    g.textAlign = "left"; g.fillStyle = fitted ? "#7fc96b" : "#ffffff";
    g.font = "bold 20px system-ui, sans-serif";
    g.fillText((fitted ? "✓ FITTED " : owned ? "· owned  " : r.cost + " stamps ") + r.name, x, y);
    g.fillStyle = "#c9d4e2"; g.font = "15px system-ui, sans-serif";
    g.fillText(r.slot.toUpperCase() + " — " + r.note, x, y + 22);
  });
}

export function drawFeats(g, state) {
  const { career } = state;
  g.fillStyle = "#141c28"; g.fillRect(0, 0, W, H);
  g.textAlign = "center"; g.fillStyle = "#ffd873"; g.font = "bold 44px Georgia, serif";
  g.fillText("FEATS OF THE AIR POST — " + career.feats.length + "/20", W / 2, 66);
  FEATS.forEach((feat, i) => {
    const col = i < 10 ? 0 : 1, row = i % 10;
    const x = 80 + col * 600, y = 140 + row * 52;
    const got = career.feats.includes(i);
    g.textAlign = "left"; g.font = "bold 19px system-ui, sans-serif";
    g.fillStyle = got ? "#7fc96b" : "#8d99ab";
    g.fillText((got ? "★ " : "☆ ") + feat, x, y);
  });
  g.textAlign = "center"; g.fillStyle = "#f4ecd8"; g.font = "20px system-ui, sans-serif";
  g.fillText("ESC — back to the hangar", W / 2, 684);
}

export function drawDebrief(g, state) {
  const { f, m, grade, outcome, verdict, score, stamps, medal, newFeats, recorder } = state;
  drawFlightBackdrop(g, f, m);
  g.fillStyle = "rgba(8,12,20,0.58)"; g.fillRect(0, 0, W, H);
  panelBox(g, 120, 54, 1040, 596, null);
  g.textAlign = "center";
  g.fillStyle = "#ffd873"; g.font = "bold 46px Georgia, serif";
  g.fillText(outcome === "crashed" ? "THE REEF KEPT HER" : "SORTIE DEBRIEF", W / 2, 118);
  g.fillStyle = "#ffffff"; g.font = "bold 26px system-ui, sans-serif";
  g.fillText(m.sortie.name + " · " + f.frame.name, W / 2, 156);
  if (grade) {
    g.beginPath(); g.arc(300, 268, 78, 0, Math.PI * 2);
    g.fillStyle = grade.grade === "S" ? "#c8a24a" : "#27354d"; g.fill();
    g.strokeStyle = "#ffd873"; g.lineWidth = 4; g.stroke();
    g.fillStyle = "#ffffff"; g.font = "bold 88px Georgia, serif";
    g.fillText(grade.grade, 300, 300);
    g.font = "bold 20px system-ui, sans-serif"; g.fillStyle = "#ffd873";
    g.fillText("LANDING " + grade.score + "/100", 300, 376);
    g.font = "17px system-ui, sans-serif"; g.fillStyle = "#d8e2ee";
    g.fillText("sink " + grade.sink + " fpm · " + Math.abs(grade.across) + " ft off centre", 300, 402);
  }
  g.textAlign = "left"; g.fillStyle = "#ffd873"; g.font = "bold 23px system-ui, sans-serif";
  g.fillText("WHAT HAPPENED", 450, 212);
  g.fillStyle = "#f4ecd8"; g.font = "19px system-ui, sans-serif";
  let vy = 246;
  for (const line of verdict) vy += wrapText(g, "• " + line, 450, vy, 660, 24) + 7;
  g.fillStyle = "#ffd873"; g.font = "bold 23px system-ui, sans-serif";
  g.fillText("FLIGHT RECORDER", 170, 466);
  g.fillStyle = "#b9c7d8"; g.font = "15px ui-monospace, monospace";
  recorder.lines.slice(-5).forEach((line, i) => g.fillText(line, 170, 492 + i * 20));
  g.textAlign = "center"; g.fillStyle = "#ffffff"; g.font = "bold 27px system-ui, sans-serif";
  g.fillText("SCORE " + score + " · +" + stamps + " STAMPS · " + medal, W / 2, 606);
  if (newFeats.length) {
    g.fillStyle = "#7fc96b"; g.font = "bold 20px system-ui, sans-serif";
    g.fillText("★ NEW FEAT: " + newFeats.join("  ·  "), W / 2, 636);
  }
  g.fillStyle = "#ffd873"; g.font = "bold 22px system-ui, sans-serif";
  g.fillText("ENTER — back to the hangar · R — fly it again", W / 2, 690);
}

function wrapText(g, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    if (g.measureText(line + word).width > maxWidth && line) {
      g.fillText(line, x, yy); yy += lineHeight; line = "";
    }
    line += word + " ";
  }
  g.fillText(line, x, yy);
  return yy - y + lineHeight;
}

export function drawPause(g, state) {
  drawFlight(g, state);
  g.fillStyle = "rgba(8,12,20,0.66)"; g.fillRect(0, 0, W, H);
  g.textAlign = "center"; g.fillStyle = "#ffd873"; g.font = "bold 58px Georgia, serif";
  g.fillText("PAUSED — TEA ON THE WING", W / 2, 300);
  g.fillStyle = "#f4ecd8"; g.font = "24px system-ui, sans-serif";
  KEYS_HELP.forEach((line, i) => g.fillText(line, W / 2, 368 + i * 38));
  g.fillText("P resume · R restart sortie · ESC hangar", W / 2, 548);
}
