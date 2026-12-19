// main.js — the air post office itself: hangar, flight, pause and
// debrief, wired to physics, missions, the recorder and the career file.

import { AIRCRAFT, SORTIES, REFITS } from "./config.js";
import { stripById, terrainHeight } from "./world.js";
import { buildStats, newFlight, damageTotal } from "./aircraft.js";
import { stepFlight } from "./physics.js";
import { startSortie, checkObjectives, dropBundle, objectivesDone, scoreSortie, checkFeats } from "./missions.js";
import { newRecorder, record, sample, whatHappened, medalFor } from "./debrief.js";
import { newInput } from "./input.js";
import { newAudio } from "./audio.js";
import { drawFlight, drawTitle, drawRefits, drawFeats, drawDebrief, drawPause, W, H } from "./render.js";

const canvas = document.getElementById("game");
const g = canvas.getContext("2d");
canvas.width = W; canvas.height = H;
const input = newInput(canvas);
const audio = newAudio();

// Career: stamps, owned/fitted refits, feats, finished sorties.
function loadCareer() {
  try {
    const raw = localStorage.getItem("sable-reef-air-post");
    if (raw) return { stamps: 6, owned: [], equipped: [], feats: [], sortiesDone: [], framesFlown: [], ...JSON.parse(raw) };
  } catch (e) { /* private mode: fly without a file */ }
  return { stamps: 6, owned: [], equipped: [], feats: [], sortiesDone: [], framesFlown: [] };
}
const career = loadCareer();
function saveCareer() {
  try { localStorage.setItem("sable-reef-air-post", JSON.stringify(career)); } catch (e) { /* see above */ }
}

let screen = "title"; // title | refits | feats | flight | pause | debrief
let selSortie = 0, selFrame = 0, selRefit = 0;
let camera = "chase", score = 0;
let f = null, m = null, recorder = newRecorder();
let grade = null, outcome = "landed", verdict = [], stampsEarned = 0, newFeats = [];
let sampleTimer = 0, ended = false;

function setupFlight(sortie, frame, airborne) {
  const stats = buildStats(frame, career.equipped);
  const home = stripById("home");
  const start = airborne
    ? { x: 0, y: -2600, z: 1150, hdg: 8, speed: frame.cruise, throttle: 0.72,
        gear: false, onGround: false, fuelFrac: sortie.fuel || 0.92, bundles: sortie.drops || 0 }
    : { x: home.x, y: home.y - home.len / 2 + 260, z: terrainHeight(home.x, home.y) + 7,
        hdg: home.hdg, speed: 0, throttle: 0, gear: true, onGround: true,
        fuelFrac: sortie.fuel || 1, bundles: sortie.drops || 0 };
  f = newFlight(frame, stats, start);
  f.flaps = airborne ? 0 : 0.4;
  m = startSortie(sortie);
  recorder = newRecorder();
  record(recorder, 0, "Sortie opened: " + sortie.name + " in the " + frame.name);
  record(recorder, 0, "Wind " + sortie.wind + " kt from 290°, fuel " + f.fuel.toFixed(1) + " gal");
  grade = null; ended = false; score = 0; newFeats = [];
  if (!career.framesFlown.includes(frame.id)) career.framesFlown.push(frame.id);
}

function beginSortie() {
  const sortie = SORTIES[selSortie], frame = AIRCRAFT[selFrame];
  setupFlight(sortie, frame, sortie.start === "air");
  screen = "flight"; camera = "chase";
  audio.unlock(); audio.beep(660, 0.15);
}

function finishSortie(how) {
  if (ended) return;
  ended = true; outcome = how;
  const scored = scoreSortie(m, f, grade);
  score = scored.score; stampsEarned = scored.stamps;
  career.stamps += stampsEarned;
  if (objectivesDone(m) && !career.sortiesDone.includes(m.sortie.id))
    career.sortiesDone.push(m.sortie.id);
  const ctx = { feats: new Set(career.feats), framesFlown: new Set(career.framesFlown),
    equippedCount: career.equipped.length, sortiesDone: new Set(career.sortiesDone) };
  newFeats = checkFeats(m, f, grade, ctx);
  for (const name of newFeats) {
    const idx = ["First Post", "Greased It", "Thread the Needle", "Bingo Nerves", "Storm Runner",
      "Night Owl", "Feather Touch", "Centreline Saint", "Slow Hand", "High Post", "Reef Runner",
      "Dead-Stick", "Crosswind Crab", "Full Satchel", "Medevac Angel", "Caldera Kisser",
      "Salt Flat Slider", "Four Frames", "Master Rigger", "Postmaster"]
      .findIndex((p) => name.startsWith(p));
    if (idx >= 0 && !career.feats.includes(idx)) career.feats.push(idx);
  }
  verdict = whatHappened(m, f, grade, outcome);
  record(recorder, f.time, "Sortie closed: " + outcome + ", score " + score);
  saveCareer();
  screen = "debrief";
  audio.beep(outcome === "crashed" ? 196 : 880, 0.3);
}

function onTouchdown(touchGrade, onStrip, sink) {
  grade = touchGrade;
  m.landed = onStrip;
  audio.thump();
  const targetStrip = m.sortie.strip || "home";
  const rightStrip = onStrip && onStrip.strip.id === targetStrip;
  if (damageTotal(f) >= 78 || Math.abs(sink) > 780) { finishSortie("crashed"); return; }
  if (terrainHeight(f.x, f.y) <= 2 && !onStrip && f.frame.id !== "tern") { finishSortie("ditched"); return; }
  if (m.sortie.kind === "land" && rightStrip) finishSortie("landed");
  else if (objectivesDone(m) && rightStrip) finishSortie("landed");
  else if (objectivesDone(m) && onStrip) finishSortie("landed");
  else {
    m.message = onStrip ? "Down safe — objectives still open, take off again"
      : "Down off-strip — throttle up and hop back to a strip";
    m.messageUntil = f.time + 4;
  }
}

function handleKeys(keys) {
  for (const k of keys) {
    audio.unlock();
    if (screen === "title") {
      if (k === "arrowdown") selSortie = (selSortie + 1) % SORTIES.length;
      else if (k === "arrowup") selSortie = (selSortie + SORTIES.length - 1) % SORTIES.length;
      else if (["1", "2", "3", "4"].includes(k)) selFrame = Number(k) - 1;
      else if (k === "f") screen = "refits";
      else if (k === "t") screen = "feats";
      else if (k === "enter" || k === "click") beginSortie();
    } else if (screen === "refits") {
      if (k === "arrowdown") selRefit = (selRefit + 1) % REFITS.length;
      else if (k === "arrowup") selRefit = (selRefit + REFITS.length - 1) % REFITS.length;
      else if (k === "escape") screen = "title";
      else if (k === "enter") {
        const r = REFITS[selRefit];
        if (career.equipped.includes(r.id)) career.equipped = career.equipped.filter((id) => id !== r.id);
        else {
          if (!career.owned.includes(r.id)) {
            if (career.stamps < r.cost) { audio.beep(220, 0.2); continue; }
            career.stamps -= r.cost; career.owned.push(r.id);
          }
          career.equipped.push(r.id);
        }
        saveCareer(); audio.beep(740, 0.12);
        setupFlight(SORTIES[selSortie], AIRCRAFT[selFrame], true);
      }
    } else if (screen === "feats") {
      if (k === "escape" || k === "enter") screen = "title";
    } else if (screen === "flight") {
      if (k === "c") camera = camera === "chase" ? "cockpit" : "chase";
      else if (k === "g" && !f.onGround) { f.gear = !f.gear; record(recorder, f.time, "Gear " + (f.gear ? "down" : "up")); audio.beep(520, 0.1); }
      else if (k === " ") f.flaps = f.flaps >= 1 ? 0 : Math.min(1, f.flaps + 0.5);
      else if (k === "b") record(recorder, f.time, dropBundle(m, f));
      else if (k === "p") screen = "pause";
      else if (k === "r") beginSortie();
      else if (k === "m") audio.toggleMute();
      else if (k === "escape") { screen = "title"; setupFlight(SORTIES[selSortie], AIRCRAFT[selFrame], true); }
    } else if (screen === "pause") {
      if (k === "p" || k === "enter") screen = "flight";
      else if (k === "r") beginSortie();
      else if (k === "escape") { screen = "title"; setupFlight(SORTIES[selSortie], AIRCRAFT[selFrame], true); }
    } else if (screen === "debrief") {
      if (k === "enter" || k === "escape") { screen = "title"; setupFlight(SORTIES[selSortie], AIRCRAFT[selFrame], true); }
      else if (k === "r") beginSortie();
    }
  }
}

// Deterministic portrait states for screenshots: the game's own code,
// posed. ?shot=flight|title|landing|debrief
function poseForShot(shot) {
  if (shot === "title") { selSortie = 0; setupFlight(SORTIES[0], AIRCRAFT[0], true); screen = "title"; }
  else if (shot === "landing") {
    selSortie = 8; setupFlight(SORTIES[8], AIRCRAFT[0], true);
    Object.assign(f, { x: -180, y: -3900, z: 540, hdg: 3, speed: 72, throttle: 0.34, gear: true, flaps: 1, vs: -380, roll: -7, pitch: -3, fuel: 19 });
    m.message = "FINAL APPROACH — HOME STRIP AHEAD · GEAR DOWN · FLAPS FULL";
    m.messageUntil = 999; screen = "flight";
  } else if (shot === "debrief") {
    selSortie = 0; setupFlight(SORTIES[0], AIRCRAFT[0], true);
    m.ringIndex = 6; m.rings.forEach((r) => { r.done = true; });
    Object.assign(f, { z: 268, speed: 0, fuel: 23.4, time: 412, distance: 61000, maxAlt: 2100, onGround: true, gear: true });
    grade = { grade: "S", score: 94, sink: 62, across: 5, notes: ["Feathered on — barely a sigh from the tyres", "Dead on the centreline"] };
    outcome = "landed"; score = 1620; stampsEarned = 5; newFeats = ["Greased It — land with grade S"];
    ["Sortie opened: Dawn Ring Run", "Ring 3 of 6 threaded clean", "BINGO check passed — 23 gal aboard",
     "Touchdown — grade S (94/100)", "Sortie closed: landed, score 1620"]
      .forEach((line, i) => record(recorder, i * 80, line));
    verdict = whatHappened(m, f, grade, outcome);
    screen = "debrief";
  } else { // flight: the cover — mid-sortie, brass ring and Gull Cay strip ahead
    selSortie = 0; setupFlight(SORTIES[0], AIRCRAFT[0], true);
    m.ringIndex = 2; m.rings[0].done = true; m.rings[1].done = true; score = 240;
    Object.assign(f, { x: 9600, y: 7650, z: 920, hdg: 74, speed: 121, throttle: 0.74, gear: false, flaps: 0, vs: 340, roll: 9, pitch: 4, fuel: 31 });
    m.message = "THREAD THE BRASS RING — GULL CAY STRIP BEYOND";
    m.messageUntil = 999; screen = "flight";
  }
  f.time = Math.max(f.time, 42);
}

const shot = new URLSearchParams(location.search).get("shot");
if (shot) poseForShot(shot);
else setupFlight(SORTIES[0], AIRCRAFT[0], true);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleKeys(input.takePressed());
  if (screen === "flight" && !shot) {
    const events = stepFlight(f, input.read(), dt, { sortie: m.sortie, onTouchdown });
    for (const e of events) record(recorder, f.time, e);
    for (const e of checkObjectives(m, f)) { record(recorder, f.time, e); audio.beep(990, 0.16); score += 120; }
    sampleTimer += dt;
    if (sampleTimer > 2) { sampleTimer = 0; sample(recorder, f); }
    if (f.onGround && f.speed < 2 && f.time > 20 && objectivesDone(m) && m.sortie.kind !== "land")
      finishSortie("landed");
    audio.update(f);
  } else if (screen === "title" && !shot) {
    f.time += dt; // lighthouses turn and rings pulse behind the hangar
  }
  const state = { f, m, camera, score, career, selSortie, selFrame, selRefit,
    grade, outcome, verdict, stamps: stampsEarned, medal: medalFor(score), newFeats, recorder };
  if (screen === "title") drawTitle(g, state);
  else if (screen === "refits") drawRefits(g, state);
  else if (screen === "feats") drawFeats(g, state);
  else if (screen === "pause") drawPause(g, state);
  else if (screen === "debrief") drawDebrief(g, state);
  else drawFlight(g, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
