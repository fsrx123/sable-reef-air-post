// missions.js — what a sortie asks of the pilot, checked live: rings
// threaded, bundles dropped, the right strip found, feats banked.

import { FEATS } from "./config.js";
import { makeRings, makeDropZones, stripById, ISLANDS } from "./world.js";
import { damageTotal } from "./aircraft.js";

export function startSortie(sortie) {
  return {
    sortie,
    rings: sortie.kind === "rings" || sortie.kind === "mixed" ? makeRings(sortie) : [],
    zones: makeDropZones(sortie),
    ringIndex: 0, dropped: 0, landed: null, finished: false,
    message: sortie.brief, messageUntil: 6,
  };
}

export function currentTarget(m) {
  if (m.ringIndex < m.rings.length) {
    const r = m.rings[m.ringIndex];
    return { x: r.x, y: r.y, z: r.z, label: "RING " + (m.ringIndex + 1) + "/" + m.rings.length, kind: "ring" };
  }
  const zone = m.zones.find((z) => !z.done);
  if (zone) return { x: zone.x, y: zone.y, z: 0, label: "DROP ZONE", kind: "drop" };
  const strip = stripById(m.sortie.strip || "home");
  return { x: strip.x, y: strip.y, z: 0, label: "LAND · " + strip.name.toUpperCase(), kind: "land" };
}

// Called every frame; returns event strings for the recorder.
export function checkObjectives(m, f) {
  const events = [];
  const ring = m.rings[m.ringIndex];
  if (ring && !f.onGround) {
    const d = Math.hypot(f.x - ring.x, f.y - ring.y, (f.z - ring.z) * 1.4);
    if (d < ring.r + 90) {
      ring.done = true; m.ringIndex++;
      events.push("Ring " + m.ringIndex + " of " + m.rings.length + " threaded clean");
      m.message = m.ringIndex >= m.rings.length ? "All rings flown — bring her home" : "Ring threaded!";
      m.messageUntil = f.time + 3;
    }
  }
  for (const isl of ISLANDS)
    if (Math.hypot(f.x - isl.x, f.y - isl.y) < isl.r) f.islandsSeen.add(isl.name);
  return events;
}

// The B key: a bundle leaves the hatch and falls where physics says.
export function dropBundle(m, f) {
  if (f.bundles <= 0 || f.onGround) return "No bundles aboard";
  f.bundles--;
  const lead = f.speed * 1.2; // bundles carry forward as they fall
  const rad = f.hdg * Math.PI / 180;
  const lx = f.x + Math.sin(rad) * lead, ly = f.y + Math.cos(rad) * lead;
  const zone = m.zones.find((z) => !z.done && Math.hypot(lx - z.x, ly - z.y) < z.r);
  if (zone) {
    zone.done = true; m.dropped++;
    m.message = "Bundle away — splash of sand, dead in the circle";
    m.messageUntil = f.time + 3.5;
    return "Mail bundle dropped clean (" + m.dropped + "/" + m.zones.length + ")";
  }
  m.message = "Bundle away — wide of the circle";
  m.messageUntil = f.time + 3;
  return "Mail bundle dropped wide";
}

export function objectivesDone(m) {
  return m.ringIndex >= m.rings.length && m.zones.every((z) => z.done);
}

// Score the sortie for the debrief: objectives, landing, damage, fuel.
export function scoreSortie(m, f, grade) {
  let score = 0;
  score += m.ringIndex * 120 + m.dropped * 160;
  if (grade) score += grade.score * 4;
  score += Math.max(0, 200 - damageTotal(f) * 3);
  score += Math.round(Math.min(120, f.fuel * 3));
  if (objectivesDone(m)) score += 300;
  const stamps = Math.max(1, Math.round(m.sortie.pay * (objectivesDone(m) ? 1 : 0.4)
    * (grade && grade.score >= 76 ? 1.25 : 1) * (m.sortie.kind === "land" ? f.stats.rescue : 1)));
  return { score, stamps };
}

// Feat checks, by index into FEATS. ctx carries career facts.
export function checkFeats(m, f, grade, ctx) {
  const got = [];
  const has = (i, cond) => { if (cond && !ctx.feats.has(i)) got.push(i); };
  has(0, true);
  has(1, grade && grade.grade === "S");
  has(2, m.ringIndex >= 6);
  has(3, f.fuel < 4 && grade);
  has(4, m.sortie.id === "storm-ferry" && objectivesDone(m));
  has(6, grade && grade.sink < 60);
  has(7, grade && Math.abs(grade.across) < 8);
  has(8, f.slowTime >= 60);
  has(9, f.maxAlt > 4500);
  has(10, f.islandsSeen.size >= 4);
  has(11, f.engineOut && grade && grade.score >= 36);
  has(12, m.sortie.wind >= 18 && grade && grade.score >= 58);
  has(13, m.dropped >= 4);
  has(14, m.sortie.id === "medevac" && damageTotal(f) === 0);
  has(15, m.sortie.id === "caldera" && m.ringIndex >= 5);
  has(16, m.landed && m.landed.strip.id === "salt");
  has(17, ctx.framesFlown.size >= 4);
  has(18, ctx.equippedCount >= 6);
  has(19, ctx.sortiesDone.size >= 12);
  return got.map((i) => FEATS[i]);
}
