// audio.js — engine, wind and warning sounds from raw oscillators.
// No files, no network: the whole soundtrack is arithmetic.

export function newAudio() {
  let ctx = null, engine = null, engineGain = null, wind = null, windGain = null, muted = false;

  function ensure() {
    if (ctx || typeof AudioContext === "undefined") return;
    ctx = new AudioContext();
    engine = ctx.createOscillator(); engine.type = "sawtooth";
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(lp).connect(engineGain).connect(ctx.destination);
    engine.start();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(bp).connect(windGain).connect(ctx.destination);
    wind.start();
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === "suspended") ctx.resume(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    update(f) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = f.engineOut ? 0 : 38 + f.throttle * 62;
      engine.frequency.setTargetAtTime(rpm, t, 0.08);
      engineGain.gain.setTargetAtTime(muted ? 0 : (f.engineOut ? 0 : 0.035 + f.throttle * 0.05), t, 0.1);
      windGain.gain.setTargetAtTime(muted ? 0 : Math.min(0.09, f.speed / 2400), t, 0.15);
    },
    beep(freq, secs) {
      if (!ctx || muted) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = freq || 880;
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (secs || 0.18));
      o.connect(g).connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + (secs || 0.18));
    },
    thump() { this.beep(72, 0.35); },
  };
}
