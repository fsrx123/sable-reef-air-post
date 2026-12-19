// cockpit.js — the lit instrument panel: six round dials with real
// needles, damage bars per surface, throttle, flap and gear lamps.
// Drawn big and bright so a screenshot reads as a flown aeroplane.

function dial(g, x, y, r, label, valueText, frac, danger) {
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = "#10151d"; g.fill();
  g.lineWidth = 3; g.strokeStyle = danger ? "#ff5a3c" : "#c8a24a"; g.stroke();
  // Tick ring
  g.strokeStyle = "#e8e2d0"; g.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7));
    g.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
    g.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  g.strokeStyle = danger ? "#ff5a3c" : "#ffd873"; g.lineWidth = 4;
  g.beginPath(); g.moveTo(x, y);
  g.lineTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9)); g.stroke();
  g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fillStyle = "#e8e2d0"; g.fill();
  g.fillStyle = "#f4ecd8"; g.textAlign = "center";
  g.font = "bold " + Math.round(r * 0.44) + "px system-ui, sans-serif";
  g.fillText(valueText, x, y + r * 0.26);
  g.font = "bold " + Math.round(r * 0.24) + "px system-ui, sans-serif";
  g.fillStyle = "#c8a24a"; g.fillText(label, x, y + r * 0.64);
  g.restore();
}

function compass(g, x, y, r, hdg) {
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = "#10151d"; g.fill();
  g.lineWidth = 3; g.strokeStyle = "#c8a24a"; g.stroke();
  const pts = ["N", "E", "S", "W"];
  g.textAlign = "center"; g.textBaseline = "middle";
  for (let i = 0; i < 12; i++) {
    const a = ((i * 30 - hdg) * Math.PI) / 180 - Math.PI / 2;
    const major = i % 3 === 0;
    g.fillStyle = i === 0 ? "#ff5a3c" : "#e8e2d0";
    g.font = "bold " + (major ? Math.round(r * 0.44) : Math.round(r * 0.26)) + "px system-ui, sans-serif";
    g.fillText(major ? pts[i / 3] : "·", x + Math.cos(a) * (r - 13), y + Math.sin(a) * (r - 13));
  }
  g.fillStyle = "#ffd873";
  g.beginPath(); g.moveTo(x, y - r + 2); g.lineTo(x - 6, y - r + 13); g.lineTo(x + 6, y - r + 13); g.fill();
  g.font = "bold " + Math.round(r * 0.4) + "px system-ui, sans-serif";
  g.fillStyle = "#f4ecd8";
  g.fillText(String(Math.round(hdg)).padStart(3, "0") + "°", x, y + r * 0.34);
  g.restore();
}

function bar(g, x, y, w, label, frac, colour) {
  g.save();
  g.fillStyle = "rgba(10,14,20,0.72)"; g.fillRect(x - 4, y - 13, w + 8, 26);
  g.fillStyle = "#e8e2d0"; g.font = "bold 12px system-ui, sans-serif"; g.textAlign = "left";
  g.fillText(label, x, y + 4);
  g.fillStyle = "#2a3242"; g.fillRect(x + 52, y - 7, w - 52, 13);
  g.fillStyle = colour; g.fillRect(x + 52, y - 7, (w - 52) * Math.max(0, Math.min(1, frac)), 13);
  g.restore();
}

// The full panel across the bottom of the screen. scale 1 = chase view,
// larger in cockpit view where the panel is the aeroplane.
export function drawPanel(g, W, H, f, scale) {
  const ph = 118 * scale;
  g.save();
  const grad = g.createLinearGradient(0, H - ph, 0, H);
  grad.addColorStop(0, "rgba(24,30,42,0.94)"); grad.addColorStop(1, "rgba(10,13,19,0.97)");
  g.fillStyle = grad; g.fillRect(0, H - ph, W, ph);
  g.fillStyle = "#c8a24a"; g.fillRect(0, H - ph, W, 3);
  const cy = H - ph / 2, r = 44 * scale;
  const xs = [72, 178, 284, 390, 496, 602].map((v) => v * scale + 8);
  dial(g, xs[0], cy, r, "AIRSPEED KT", String(Math.round(f.speed)), f.speed / 220, f.stalled);
  dial(g, xs[1], cy, r, "ALTITUDE FT", String(Math.round(f.z)), f.z / 6000, false);
  compass(g, xs[2], cy, r, f.hdg);
  dial(g, xs[3], cy, r, "VERT FT/MIN", (f.vs >= 0 ? "+" : "") + Math.round(f.vs / 10) * 10, 0.5 + f.vs / 4000, f.vs < -900);
  dial(g, xs[4], cy, r, "FUEL GAL", f.fuel.toFixed(0), f.fuel / f.stats.tank, f.fuel < f.stats.tank * 0.14);
  dial(g, xs[5], cy, r, "OIL / TEMP", Math.round(f.oil) + "/" + Math.round(f.temp), f.temp / 160, f.temp > 128 || f.oil < 18);

  // Right block: throttle, lamps, per-surface damage.
  const bx = W - 330 * scale, bw = 300 * scale;
  bar(g, bx, H - ph + 26 * scale, bw, "THR", f.throttle, "#ffd873");
  const d = f.damage;
  const dmg = (v) => (v > 65 ? "#ff5a3c" : v > 30 ? "#ffb03c" : "#7fc96b");
  bar(g, bx, H - ph + 54 * scale, bw / 2 - 6, "ENG", 1 - d.engine / 100, dmg(d.engine));
  bar(g, bx + bw / 2 + 6, H - ph + 54 * scale, bw / 2 - 6, "WING", 1 - d.wing / 100, dmg(d.wing));
  bar(g, bx, H - ph + 82 * scale, bw / 2 - 6, "GEAR", 1 - d.gear / 100, dmg(d.gear));
  bar(g, bx + bw / 2 + 6, H - ph + 82 * scale, bw / 2 - 6, "HULL", 1 - d.hull / 100, dmg(d.hull));
  g.font = "bold " + Math.round(15 * scale) + "px system-ui, sans-serif"; g.textAlign = "left";
  const lamp = (x, text, on, colour) => {
    g.fillStyle = on ? colour : "#3a4356";
    g.beginPath(); g.arc(x, H - 16 * scale, 7 * scale, 0, Math.PI * 2); g.fill();
    g.fillStyle = on ? "#f4ecd8" : "#7d8798"; g.fillText(text, x + 11 * scale, H - 11 * scale);
  };
  lamp(bx, "GEAR " + (f.gear ? "DOWN" : "UP"), f.gear, "#7fc96b");
  lamp(bx + 116 * scale, "FLAPS " + Math.round(f.flaps * 100) + "%", f.flaps > 0, "#ffd873");
  lamp(bx + 212 * scale, f.engineOut ? "ENG OUT" : "ENG OK", !f.engineOut, f.engineOut ? "#ff5a3c" : "#7fc96b");
  g.restore();
}
