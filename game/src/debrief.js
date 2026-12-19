// debrief.js — the flight recorder and the postmaster's verdict. Every
// event worth remembering is stamped with sortie time, then read back
// on the debrief screen under WHAT HAPPENED.

export function newRecorder() {
  return { lines: [], samples: [] };
}

export function record(rec, time, text) {
  const mm = String(Math.floor(time / 60)).padStart(2, "0");
  const ss = String(Math.floor(time % 60)).padStart(2, "0");
  rec.lines.push(mm + ":" + ss + "  " + text);
  if (rec.lines.length > 60) rec.lines.shift();
}

export function sample(rec, f) {
  rec.samples.push({ t: Math.round(f.time), alt: Math.round(f.z),
    kt: Math.round(f.speed), hdg: Math.round(f.hdg), fuel: +f.fuel.toFixed(1) });
  if (rec.samples.length > 240) rec.samples.shift();
}

// Turn the raw outcome into plain language a pilot can learn from.
export function whatHappened(m, f, grade, outcome) {
  const lines = [];
  if (outcome === "crashed") lines.push("The reef kept the aeroplane. The post, mostly, survived.");
  else if (outcome === "ditched") lines.push("She floats, for now. The mail boat has been signalled.");
  else if (grade) lines.push("Touchdown grade " + grade.grade + " — " + grade.notes.join("; ") + ".");
  if (m.rings.length) lines.push("Rings threaded: " + m.ringIndex + " of " + m.rings.length + ".");
  if (m.zones.length) lines.push("Bundles in the circle: " + m.dropped + " of " + m.zones.length + ".");
  lines.push("Fuel remaining: " + f.fuel.toFixed(1) + " gal" +
    (f.fuel < 4 ? " — bingo nerves, justified." : "."));
  const d = f.damage, worst = Object.entries(d).sort((a, b) => b[1] - a[1])[0];
  lines.push(worst[1] < 5 ? "Airframe: not a scratch worth logging."
    : "Worst damage: " + worst[0] + " at " + Math.round(worst[1]) + "% — the riggers have been told.");
  if (f.maxAlt > 3000) lines.push("Highest point of the sortie: " + Math.round(f.maxAlt) + " ft.");
  lines.push("Distance flown: " + (f.distance / 6076).toFixed(1) + " nautical miles in " +
    Math.floor(f.time / 60) + "m " + String(Math.floor(f.time % 60)).padStart(2, "0") + "s.");
  return lines;
}

export function medalFor(score) {
  if (score >= 1500) return "GOLD POST HORN";
  if (score >= 1050) return "SILVER SATchel".toUpperCase();
  if (score >= 650) return "BRONZE STAMP";
  return "WOODEN PROPELLER";
}
