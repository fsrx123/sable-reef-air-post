// aircraft.js — one aeroplane's live state, and how equipped refits
// bend its catalogue numbers. Physics reads stats, never the catalogue.

import { REFITS } from "./config.js";

export function buildStats(frame, equippedIds) {
  const s = {
    cruise: frame.cruise, vmax: frame.vmax, climb: frame.climb,
    stall: frame.stall, turn: frame.turn, tank: frame.tank,
    burn: frame.burn, hullMax: frame.hull,
    gearGuard: 1, hullGuard: 1, wingGuard: 1, engineGuard: 1,
    brake: 1, gyro: 0, radio: 0, lamp: 0, feather: 0, bingo: 1,
    cargo: 0, rescue: 1,
  };
  for (const id of equippedIds) {
    const r = REFITS.find((q) => q.id === id);
    if (!r) continue;
    const f = r.fx;
    if (f.gear) s.gearGuard *= f.gear;
    if (f.hull) s.hullGuard *= f.hull;
    if (f.wing) s.wingGuard *= f.wing;
    if (f.engine) s.engineGuard *= f.engine;
    if (f.brake) s.brake *= f.brake;
    if (f.tank) s.tank += f.tank;
    if (f.burn) s.burn *= f.burn;
    if (f.climb) s.climb *= f.climb;
    if (f.vmax) s.vmax += f.vmax;
    if (f.stall) s.stall += f.stall;
    if (f.turn) s.turn *= f.turn;
    if (f.gyro) s.gyro = 1;
    if (f.radio) s.radio = 1;
    if (f.lamp) s.lamp = 1;
    if (f.feather) s.feather = 1;
    if (f.bingo) s.bingo = f.bingo;
    if (f.cargo) s.cargo = 1;
    if (f.rescue) s.rescue = f.rescue;
  }
  return s;
}

export function newFlight(frame, stats, start) {
  return {
    frame, stats,
    x: start.x, y: start.y, z: start.z,       // feet east / north / up
    hdg: start.hdg,                            // degrees, 0 = north
    speed: start.speed,                        // knots indicated
    vs: 0,                                     // feet per minute
    pitch: 0, roll: 0,                         // degrees, for the view
    throttle: start.throttle, flaps: 0, gear: start.gear,
    fuel: stats.tank * (start.fuelFrac ?? 1),
    oil: 78, temp: 92,                         // psi / degrees, lit dials
    damage: { engine: 0, wing: 0, gear: 0, hull: 0 }, // 0 sound .. 100 wrecked
    onGround: start.onGround, stalled: false, engineOut: false,
    bundles: start.bundles || 0, time: 0, distance: 0,
    maxAlt: start.z, slowTime: 0, islandsSeen: new Set(),
  };
}

export function damageTotal(f) {
  const d = f.damage;
  return Math.round((d.engine + d.wing + d.gear + d.hull) / 4);
}

// Hurt one surface, honouring its refit guard. Returns true if it broke.
export function hurt(f, surface, amount) {
  const guard = { engine: f.stats.engineGuard, wing: f.stats.wingGuard,
    gear: f.stats.gearGuard, hull: f.stats.hullGuard }[surface] || 1;
  f.damage[surface] = Math.min(100, f.damage[surface] + amount * guard);
  if (surface === "engine" && f.damage.engine >= 85) f.engineOut = true;
  return f.damage[surface] >= 100;
}
