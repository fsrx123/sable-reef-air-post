// input.js — keyboard and mouse, translated into pilot intentions.
// Held keys are state; one-shot keys are queued for the main loop.

export function newInput(canvas) {
  const held = new Set(), pressed = [];
  let mouseX = 0.5, mouseY = 0.5, mouseSteer = false;

  addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (!held.has(k)) pressed.push(k);
    held.add(k);
  });
  addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()));
  canvas.addEventListener("mousemove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouseX = (e.clientX - r.left) / r.width;
    mouseY = (e.clientY - r.top) / r.height;
    mouseSteer = true;
  });
  canvas.addEventListener("mousedown", () => pressed.push("click"));

  const axis = (neg, pos) => (held.has(pos) ? 1 : 0) - (held.has(neg) ? 1 : 0);

  return {
    takePressed() { return pressed.splice(0, pressed.length); },
    // pitch: + climbs. roll: + banks right. throttleDelta: lever rate.
    read() {
      let pitch = axis("arrowdown", "arrowup");
      let roll = axis("arrowleft", "arrowright") + axis("a", "d");
      if (mouseSteer && pitch === 0 && roll === 0) {
        pitch = Math.max(-1, Math.min(1, (0.5 - mouseY) * 2.4));
        roll = Math.max(-1, Math.min(1, (mouseX - 0.5) * 2.4));
        if (Math.abs(pitch) < 0.12) pitch = 0;
        if (Math.abs(roll) < 0.12) roll = 0;
      }
      let throttleDelta = axis("s", "w");
      if (held.has("shift")) throttleDelta += 0.45;
      if (held.has("control")) throttleDelta -= 0.45;
      return {
        pitch: Math.max(-1, Math.min(1, pitch)),
        roll: Math.max(-1, Math.min(1, roll)),
        throttleDelta: Math.max(-1, Math.min(1, throttleDelta)),
        brake: held.has(" "),
      };
    },
  };
}
