// world.js — the Sable Reef itself: islands, strips, lighthouses, the
// caldera and the salt pans, all placed by hand so every sortie flies
// over country the pilot can learn. Coordinates: feet, x east, y north.

export const ISLANDS = [
  { name: "Home Cay", x: 0, y: 0, r: 5200, h: 260, kind: "green" },
  { name: "Gull Cay", x: 15000, y: 9000, r: 3600, h: 190, kind: "sand" },
  { name: "Salt Pan Isle", x: -17000, y: 13000, r: 4800, h: 90, kind: "salt" },
  { name: "Caldera Isle", x: 6000, y: 29000, r: 7600, h: 2100, kind: "caldera" },
  { name: "Tern Rocks", x: -12000, y: -11000, r: 3000, h: 150, kind: "rock" },
  { name: "Widow's Reef", x: 21000, y: -8000, r: 4200, h: 120, kind: "sand" },
  { name: "Lantern Isle", x: -4000, y: 21000, r: 3400, h: 320, kind: "green" },
];

// Runway strips: heading in degrees, length/width in feet. The home
// strip points north so a fresh pilot sees rings and reef ahead.
export const STRIPS = [
  { id: "home", name: "Home Cay Strip", x: 0, y: -600, hdg: 0, len: 3200, wid: 150 },
  { id: "gull", name: "Gull Cay Black Sand", x: 15000, y: 9000, hdg: 40, len: 1300, wid: 110 },
  { id: "salt", name: "Salt Pan Clinic Strip", x: -17000, y: 13000, hdg: 90, len: 2400, wid: 140 },
  { id: "caldera", name: "Caldera Shelf Strip", x: 6000, y: 23800, hdg: 350, len: 1800, wid: 120 },
  { id: "lantern", name: "Lantern Isle Strip", x: -4000, y: 21000, hdg: 160, len: 2000, wid: 120 },
];

export const LIGHTHOUSES = [
  { name: "Home Light", x: 2600, y: 2400 }, { name: "Gull Light", x: 17800, y: 11200 },
  { name: "Lantern Light", x: -1400, y: 23200 }, { name: "Widow Light", x: 23800, y: -5600 },
];

// Deterministic scatter (palms, rocks, huts) so the reef looks settled
// and every screenshot of the same place matches.
function seeded(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

export const SCATTER = (() => {
  const rnd = seeded(20261219), out = [];
  for (const isl of ISLANDS) {
    const n = Math.round(isl.r / 90);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * isl.r * 0.92;
      const x = isl.x + Math.cos(a) * d, y = isl.y + Math.sin(a) * d;
      out.push({ x, y, kind: rnd() < 0.72 ? "palm" : (rnd() < 0.5 ? "hut" : "rock"), s: 0.7 + rnd() * 0.9 });
    }
  }
  return out;
})();

export const CLOUDS = (() => {
  const rnd = seeded(777), out = [];
  for (let i = 0; i < 90; i++) out.push({
    x: (rnd() - 0.5) * 90000, y: (rnd() - 0.5) * 90000,
    z: 2600 + rnd() * 2600, s: 900 + rnd() * 2200, dark: rnd(),
  });
  return out;
})();

// Terrain height in feet at a point; 0 is the sea. Islands are smooth
// cones with a flattened top; the caldera gets a crater dip and rim.
export function terrainHeight(x, y) {
  let h = 0;
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, y - isl.y);
    if (d >= isl.r) continue;
    const t = 1 - d / isl.r;
    let ih = isl.h * Math.pow(t, 1.35);
    if (isl.kind === "caldera") {
      const rim = Math.exp(-Math.pow((d - isl.r * 0.42) / (isl.r * 0.16), 2));
      ih = isl.h * (0.35 * t + 0.75 * rim);
      if (d < isl.r * 0.3) ih = Math.min(ih, isl.h * 0.42); // crater floor
    }
    if (isl.kind === "salt") ih = Math.min(ih, 55);
    h = Math.max(h, ih);
  }
  // Gentle undulation so slopes read as land, not billiard cloth.
  if (h > 4) h += Math.sin(x * 0.0011) * Math.cos(y * 0.0013) * Math.min(38, h * 0.16);
  return h;
}

export function terrainKind(x, y) {
  const h = terrainHeight(x, y);
  if (h <= 2) return "sea";
  let best = null, bd = 1e18;
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, y - isl.y) - isl.r;
    if (d < bd) { bd = d; best = isl; }
  }
  if (h < 26) return best && best.kind === "salt" ? "salt" : "sand";
  if (best && best.kind === "salt") return "salt";
  if (h > 900) return "rock";
  if (h > 420) return "scrub";
  return "green";
}

export function stripById(id) { return STRIPS.find((s) => s.id === id) || STRIPS[0]; }

// Is a point over a strip? Returns {strip, along, across} in strip feet.
export function overStrip(x, y) {
  for (const s of STRIPS) {
    const rad = (s.hdg * Math.PI) / 180;
    const dx = x - s.x, dy = y - s.y;
    const along = dx * Math.sin(rad) + dy * Math.cos(rad);
    const across = dx * Math.cos(rad) - dy * Math.sin(rad);
    if (Math.abs(along) <= s.len / 2 && Math.abs(across) <= s.wid / 2)
      return { strip: s, along, across };
  }
  return null;
}

export function groundHeight(x, y) {
  const on = overStrip(x, y);
  if (on) return terrainHeight(on.strip.x, on.strip.y);
  return terrainHeight(x, y);
}

// Brass rings for a sortie: a learnable circuit over the named country.
export function makeRings(sortie) {
  const routes = {
    rings: [[0, 5200, 900], [5200, 9800, 1100], [12400, 8600, 800], [15800, 12800, 1000],
      [9000, 17600, 1300], [1200, 19600, 1100], [-5200, 15800, 900], [-9800, 8200, 1000], [-4200, 3200, 800]],
    drops: [[9000, 4200, 700], [15000, 9000, 650], [21000, -8000, 700], [-12000, -11000, 650]],
  };
  const src = routes[sortie.kind === "drops" || sortie.kind === "mixed" ? "drops" : "rings"];
  const count = sortie.rings || sortie.drops || 5;
  const rings = [];
  for (let i = 0; i < count; i++) {
    const p = src[i % src.length];
    rings.push({ x: p[0], y: p[1], z: p[2] + (i >= src.length ? 250 : 0), r: 260, done: false });
  }
  return rings;
}

export function makeDropZones(sortie) {
  const beaches = [[15000, 7600], [21000, -9400], [-12000, -12400], [-17000, 11600]];
  const n = sortie.drops || 0, out = [];
  for (let i = 0; i < n; i++) out.push({ x: beaches[i % beaches.length][0], y: beaches[i % beaches.length][1], r: 900, done: false });
  return out;
}
