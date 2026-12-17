// Tiny Web Audio synth for sound effects. Nothing plays until the first user gesture.
let ctx = null, master = null, noiseBuf = null;
export const audio = { muted: false };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = audio.muted ? 0 : 0.5;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}
export function setMuted(m) {
  audio.muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}

function noise(dur, f0, f1, vol, type = 'bandpass', q = 1.5) {
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
function tone(dur, f0, f1, vol, type = 'sine', delay = 0) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}

let last = {};
export function sfx(name, vol = 1) {
  if (!ctx || audio.muted || vol < 0.03) return;
  const now = performance.now();
  if (last[name] && now - last[name] < (name === 'orb' ? 40 : 25)) return;
  last[name] = now;
  switch (name) {
    case 'swing': noise(0.14, 900, 3200, 0.25 * vol); break;
    case 'hit': tone(0.12, 160, 60, 0.6 * vol, 'sine'); noise(0.08, 2000, 600, 0.35 * vol); break;
    case 'bighit': tone(0.2, 120, 40, 0.8 * vol, 'sine'); noise(0.14, 1500, 300, 0.5 * vol, 'lowpass', 0.7); break;
    case 'parry': tone(0.25, 1800, 1700, 0.18 * vol, 'triangle'); tone(0.3, 2650, 2500, 0.12 * vol, 'triangle'); noise(0.05, 5000, 3000, 0.3 * vol); break;
    case 'parryUp': noise(0.06, 3000, 4000, 0.08 * vol); break;
    case 'roll': noise(0.18, 400, 200, 0.18 * vol, 'lowpass', 0.8); break;
    case 'orb': tone(0.07, 880, 1320, 0.08 * vol, 'sine'); break;
    case 'ko': tone(0.35, 300, 70, 0.4 * vol, 'sawtooth'); noise(0.25, 800, 120, 0.3 * vol, 'lowpass'); break;
    case 'fall': tone(0.6, 700, 90, 0.25 * vol, 'sine'); break;
    case 'spike': noise(0.1, 2500, 900, 0.35 * vol, 'highpass', 0.8); tone(0.08, 300, 120, 0.3 * vol, 'square'); break;
    case 'crack': noise(0.3, 300, 80, 0.4 * vol, 'lowpass', 0.6); break;
    case 'collapse': noise(0.7, 200, 40, 0.6 * vol, 'lowpass', 0.5); tone(0.5, 90, 35, 0.3 * vol); break;
    case 'dodge': noise(0.09, 4000, 6000, 0.1 * vol, 'highpass'); break;
    case 'ach': tone(0.12, 660, 660, 0.15, 'triangle'); tone(0.12, 880, 880, 0.15, 'triangle', 0.1); tone(0.25, 1320, 1320, 0.15, 'triangle', 0.2); break;
    case 'ui': tone(0.05, 600, 700, 0.08, 'triangle'); break;
  }
}
