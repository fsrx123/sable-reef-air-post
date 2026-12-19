// physics.js — how the aeroplane answers: throttle and turn discipline,
// stall, crosswind drift, storm turbulence, fuel burn, per-surface
// damage and the graded touchdown. One step() per frame, dt in seconds.

import { groundHeight, overStrip, terrainHeight } from "./world.js";
import { hurt } from "./aircraft.js";

const KT_TO_FPS = 1.68781;

export function windVector(sortie, t) {
  // Wind blows from the west-northwest, gusting; storm sorties gust hard.
  const gust = 1 + Math.sin(t * 0.7) * 0.18 + Math.sin(t * 2.3) * 0.1 * (1 + sortie.storm * 2);
  const kt = sortie.wind * gust, from = 290 * Math.PI / 180;
  return { kt, x: -Math.sin(from) * kt * KT_TO_FPS, y: -Math.cos(from) * kt * KT_TO_FPS };
}

// Grade a touchdown the way the postmaster would: sink, centreline,
// speed and surface. Returns {grade, score, notes[]}.
export function gradeLanding(f, sinkFpm, acrossFt, onStrip) {
  const notes = [];
  let score = 100;
  const sink = Math.abs(sinkFpm);
  if (sink < 80) notes.push("Feathered on — barely a sigh from the tyres");
  else if (sink < 220) notes.push("Firm, honest arrival");
  else if (sink < 450) { notes.push("Dropped her in — the satchel felt that"); score -= 26; }
  else { notes.push("Arrived like a falling piano"); score -= 52; }
  score -= Math.max(0, sink - 80) / 14;
  if (onStrip) {
    if (Math.abs(acrossFt) < 10) notes.push("Dead on the centreline");
    else if (Math.abs(acrossFt) < 40) notes.push("Near enough the centreline");
    else { notes.push("Wandered toward the edge markers"); score -= 14; }
    score -= Math.abs(acrossFt) / 6;
  } else { notes.push("Not on a strip at all"); score -= 30; }
  if (f.speed > f.stats.stall + 34) { notes.push("Fast over the fence — floated half the strip"); score -= 16; }
  if (!f.gear) { notes.push("Gear was still up"); score -= 34; }
  score = Math.max(0, Math.min(100, Math.round(score)));
  const grade = score >= 90 ? "S" : score >= 76 ? "A" : score >= 58 ? "B" : score >= 36 ? "C" : "D";
  return { grade, score, notes, sink: Math.round(sink), across: Math.round(acrossFt) };
}

// Advance the flight. input: {pitch, roll, throttleDelta, brake} each
// -1..1. env: {sortie, recorder, onEvent}. Returns events for the log.
export function stepFlight(f, input, dt, env) {
  const events = [];
  const s = f.stats, sortie = env.sortie;
  f.time += dt;

  // Throttle: the lever moves, the engine follows with a spool lag.
  f.throttle = clamp(f.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const dead = f.engineOut || f.fuel <= 0;
  if (f.fuel <= 0 && !f.engineOut) { f.engineOut = true; events.push("Engine stopped — tanks dry"); }
  const power = dead ? 0 : f.throttle * (1 - f.damage.engine / 160);

  // Fuel burn and the bingo decision: warn while options still exist.
  if (!dead) f.fuel = Math.max(0, f.fuel - s.burn * (0.25 + f.throttle * 0.95) * dt / 3600);
  const bingoGal = s.tank * 0.14 * s.bingo;
  if (f.fuel < bingoGal && !f.bingoWarned) {
    f.bingoWarned = true;
    events.push("BINGO FUEL — " + f.fuel.toFixed(1) + " gal: head home or commit");
  }

  // Roll banks the aeroplane; bank turns her. Keener with aileron refit,
  // sloppier with a bent wing — damage you can feel in your hands.
  const wingPenalty = 1 - f.damage.wing / 220;
  f.roll += (input.roll * 52 * s.turn * wingPenalty - f.roll) * Math.min(1, dt * 3.2);
  const turnRate = f.onGround ? input.roll * 14 : Math.tan(f.roll * Math.PI / 180) * 9.5 * Math.min(1.4, 90 / Math.max(45, f.speed));
  f.hdg = (f.hdg + turnRate * dt + 360) % 360;

  // Pitch trades speed for height; flaps lower the stall and add drag.
  f.pitch += (input.pitch * 17 - f.pitch) * Math.min(1, dt * 2.6);
  const stallKt = s.stall - f.flaps * 5;
  const drag = 1 + f.flaps * 0.16 + (f.gear ? 0.07 : 0) + (dead && !s.feather ? 0.22 : 0);
  const targetSpeed = f.onGround
    ? (power > 0.15 ? s.vmax * power / drag : 0)
    : clamp(s.cruise * (0.42 + power * 0.85) / drag - f.pitch * 1.9, 18, s.vmax);
  f.speed += (targetSpeed - f.speed) * Math.min(1, dt * (f.onGround ? 0.5 : 0.42));
  if (input.brake && f.onGround) f.speed = Math.max(0, f.speed - 26 * s.brake * dt);

  const wasStalled = f.stalled;
  f.stalled = !f.onGround && f.speed < stallKt;
  if (f.stalled && !wasStalled) events.push("STALL — nose down, let her breathe");
  if (!f.stalled && wasStalled) events.push("Stall recovered");

  // Vertical speed: climb power, pitch, stall sink, storm downdraught.
  let vsTarget = 0;
  if (!f.onGround) {
    vsTarget = (power * s.climb - 260) * Math.min(1.25, f.speed / s.cruise)
      + f.pitch * 46 - Math.max(0, stallKt - f.speed) * 42;
    if (sortie.storm > 0.4) vsTarget += Math.sin(f.time * 1.7) * 420 * sortie.storm;
  }
  f.vs += (vsTarget - f.vs) * Math.min(1, dt * 1.8);
  f.z += f.vs * dt / 60;
  f.maxAlt = Math.max(f.maxAlt, f.z);
  if (f.speed < 60 && !f.onGround) f.slowTime += dt; else if (f.speed >= 60) f.slowTime = 0;

  // Move over the ground: heading plus honest crosswind drift.
  const wind = windVector(sortie, f.time);
  const rad = f.hdg * Math.PI / 180, fps = f.speed * KT_TO_FPS;
  const vx = Math.sin(rad) * fps + (f.onGround ? 0 : wind.x);
  const vy = Math.cos(rad) * fps + (f.onGround ? 0 : wind.y);
  f.x += vx * dt; f.y += vy * dt;
  f.distance += Math.hypot(vx, vy) * dt;

  // Oil and temperature follow power and engine health; dials tell truth.
  f.oil += ((dead ? 4 : 52 + power * 44 - f.damage.engine * 0.4) - f.oil) * dt * 0.8;
  f.temp += ((dead ? 40 : 74 + power * 38 + f.damage.engine * 0.35) - f.temp) * dt * 0.5;

  // Ground contact: liftoff, touchdown grading, terrain and sea.
  const ground = groundHeight(f.x, f.y);
  const gearH = f.gear ? 7 : 3;
  if (f.onGround) {
    f.z = ground + gearH;
    if (f.speed > stallKt + 9 && input.pitch > 0.25) {
      f.onGround = false; f.vs = 320; events.push("Airborne — reef falling away below");
    }
  } else if (f.z <= ground + gearH) {
    const on = overStrip(f.x, f.y);
    const sink = f.vs;
    f.z = ground + gearH;
    if (ground <= 2 && !on) {
      // Ditching: floats forgive a little, the sea forgives nothing else.
      const floaty = f.frame.id === "tern";
      hurt(f, "hull", floaty ? 12 : 55); hurt(f, "engine", floaty ? 6 : 40);
      events.push(floaty ? "Settled onto the lagoon" : "DITCHED in the sea");
      f.onGround = true; f.speed *= floaty ? 0.7 : 0.25;
      env.onTouchdown(gradeLanding(f, sink, 999, false), on, sink);
    } else {
      const grade = gradeLanding(f, sink, on ? on.across : 999, !!on);
      if (!f.gear) { hurt(f, "hull", 34); hurt(f, "engine", 18); }
      if (Math.abs(sink) > 450) { hurt(f, "gear", 42); hurt(f, "wing", 20); }
      else if (Math.abs(sink) > 260) { hurt(f, "gear", 18); }
      if (!on && terrainHeight(f.x, f.y) > 60) { hurt(f, "hull", 26); hurt(f, "gear", 22); }
      events.push("Touchdown — grade " + grade.grade + " (" + grade.score + "/100)");
      f.onGround = true; f.vs = 0;
      env.onTouchdown(grade, on, sink);
    }
  }
  // Keep the pilot in the archipelago; the reef is the whole world here.
  f.x = clamp(f.x, -42000, 42000); f.y = clamp(f.y, -42000, 52000);
  f.z = Math.min(f.z, 9000);
  return events;
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
