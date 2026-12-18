import { statsFor, fstats, ARENA_R, BAND, SECTORS, TAU, ARC, PARRY_ACTIVE, spikeState, ROLL_T, ICE, effR } from './game.js';
import { WEAPONS, OUTFITS } from './data.js';

export const fx = { parts: [], texts: [], shake: 0, flash: 0 };
const crackLines = [];
for (let i = 0; i < SECTORS; i++) {
  const ls = [];
  let s = i * 9301 + 49297;
  const r = () => ((s = (s * 233280 + 49297) % 2147483647) / 2147483647);
  for (let k = 0; k < 7; k++) {
    const a = (i + 0.1 + r() * 0.8) * (TAU / SECTORS);
    const d0 = ARENA_R - BAND - 10 + r() * 40;
    const pts = [[a, d0]];
    let aa = a, dd = d0;
    for (let j = 0; j < 4; j++) { aa += (r() - 0.5) * 0.04; dd += 50 + r() * 40; pts.push([aa, dd]); }
    ls.push(pts);
  }
  crackLines.push(ls);
}

export function spawnParts(x, y, n, color, sp = 260, life = 0.45, size = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, v = sp * (0.3 + Math.random() * 0.7);
    fx.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color, size: size * (0.6 + Math.random() * 0.8) });
  }
  if (fx.parts.length > 700) fx.parts.splice(0, fx.parts.length - 700);
}
export function floatText(x, y, text, color = '#fff', size = 18, life = 0.9) {
  fx.texts.push({ x, y, text, color, size, life, max: life });
  if (fx.texts.length > 40) fx.texts.shift();
}
export function updateFx(dt) {
  for (let i = fx.parts.length - 1; i >= 0; i--) {
    const p = fx.parts[i];
    p.life -= dt; if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; const f = Math.exp(-5 * dt); p.vx *= f; p.vy *= f;
  }
  for (let i = fx.texts.length - 1; i >= 0; i--) { const t = fx.texts[i]; t.life -= dt; t.y -= 40 * dt; if (t.life <= 0) fx.texts.splice(i, 1); }
  fx.shake = Math.max(0, fx.shake - dt * 30);
  fx.flash = Math.max(0, fx.flash - dt * 3);
}

export const cam = { x: 0, y: 0, z: 1 };

export function render(ctx, w, W, H, dpr, opts) {
  const p = opts.focus;
  if (p) {
    const S = fstats(p);
    const view = 520 + S.reach * 3;
    const tz = Math.sqrt(W * H) / view;
    cam.z += (tz - cam.z) * 0.05;
    cam.x += (p.x - cam.x) * 0.18; cam.y += (p.y - cam.y) * 0.18;
  }
  let sx = 0, sy = 0;
  if (opts.shake && fx.shake > 0) { sx = (Math.random() - 0.5) * fx.shake; sy = (Math.random() - 0.5) * fx.shake; }
  const z = cam.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // void
  ctx.fillStyle = '#07060b';
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - cam.x * z + sx), dpr * (H / 2 - cam.y * z + sy));
  const vx0 = cam.x - W / 2 / z, vx1 = cam.x + W / 2 / z, vy0 = cam.y - H / 2 / z, vy1 = cam.y + H / 2 / z;
  const inView = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;

  // arena floor
  if (w.ice) {
    // brighter, bluer ice than the stone floors, palest at the middle
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ARENA_R);
    g.addColorStop(0, '#4d7392'); g.addColorStop(0.7, '#3d5f7e'); g.addColorStop(1, '#2f4b66');
    ctx.fillStyle = g;
  } else ctx.fillStyle = '#2a2530';
  ctx.beginPath(); ctx.arc(0, 0, ARENA_R, 0, TAU); ctx.fill();
  if (w.ice) {
    // Frozen Lake: pale sheen bands and hairline cracks frozen into the surface
    ctx.strokeStyle = 'rgba(200,235,255,0.07)'; ctx.lineWidth = 40;
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(-ARENA_R, -1500 + i * 480); ctx.lineTo(ARENA_R, -1900 + i * 480); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(220,245,255,0.16)'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (const pts of iceCracks) pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  // tiles: rings and spokes
  ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let r = 200; r < ARENA_R; r += 200) { ctx.moveTo(r, 0); ctx.arc(0, 0, r, 0, TAU); }
  for (let i = 0; i < 48; i++) { const a = i * TAU / 48; ctx.moveTo(Math.cos(a) * 200, Math.sin(a) * 200); ctx.lineTo(Math.cos(a) * ARENA_R, Math.sin(a) * ARENA_R); }
  ctx.stroke();
  if (w.pit) {
    // central pit
    const g = ctx.createRadialGradient(0, 0, w.pit * 0.2, 0, 0, w.pit);
    g.addColorStop(0, '#000'); g.addColorStop(1, '#0d0a12');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, w.pit, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,60,0.45)'; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = '#5b5068'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 0, w.pit + 8, 0, TAU); ctx.stroke();
  } else if (w.ice) {
    // a snowflake at the centre
    ctx.strokeStyle = 'rgba(210,240,255,0.22)'; ctx.lineWidth = 8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6, c = Math.cos(a), s = Math.sin(a); ctx.moveTo(0, 0); ctx.lineTo(c * 160, s * 160); ctx.moveTo(c * 100, s * 100); ctx.lineTo(c * 100 + Math.cos(a + 0.7) * 45, s * 100 + Math.sin(a + 0.7) * 45); ctx.moveTo(c * 100, s * 100); ctx.lineTo(c * 100 + Math.cos(a - 0.7) * 45, s * 100 + Math.sin(a - 0.7) * 45); }
    ctx.stroke();
  } else if (w.gale) {
    // compass rose for Gale Peak; the needle swings to the coming gust
    ctx.fillStyle = 'rgba(150,200,235,0.1)';
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8, L = i % 2 ? 130 : 240, c = Math.cos(a), s = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(c * L, s * L); ctx.lineTo(-s * 34, c * 34); ctx.lineTo(s * 34, -c * 34); ctx.closePath(); ctx.fill();
    }
    if (w.gale.state !== 'calm') {
      const c = Math.cos(w.gale.dir), s = Math.sin(w.gale.dir);
      ctx.fillStyle = w.gale.state === 'blow' ? 'rgba(160,220,255,0.55)' : `rgba(160,220,255,${0.25 + 0.2 * Math.sin(w.t * 12)})`;
      ctx.beginPath(); ctx.moveTo(c * 260, s * 260); ctx.lineTo(-s * 40, c * 40); ctx.lineTo(s * 40, -c * 40); ctx.closePath(); ctx.fill();
    }
  } else {
    // centre emblem
    ctx.strokeStyle = 'rgba(179,38,46,0.35)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(0, 0, 150, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-90, -90); ctx.lineTo(90, 90); ctx.moveTo(90, -90); ctx.lineTo(-90, 90); ctx.stroke();
  }
  if (w.moat) drawMoat(ctx, w.moat, w.t, z);
  if (w.koth) drawHill(ctx, w);
  // edge sectors
  const sw = TAU / SECTORS;
  for (let i = 0; i < SECTORS; i++) {
    const s = w.sectors[i];
    const a0 = i * sw, a1 = a0 + sw;
    if (s.s === 1) {
      const pulse = 0.25 + 0.2 * Math.sin(w.t * 14);
      ctx.fillStyle = `rgba(255,80,40,${pulse})`;
      ctx.beginPath(); ctx.arc(0, 0, ARENA_R, a0, a1); ctx.arc(0, 0, ARENA_R - BAND, a1, a0, true); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(20,10,10,0.9)'; ctx.lineWidth = 5;
      ctx.beginPath();
      for (const pts of crackLines[i]) { pts.forEach(([a, d], j) => { const x = Math.cos(a) * d, y = Math.sin(a) * d; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); }
      ctx.stroke();
    } else if (s.s === 2) {
      ctx.fillStyle = '#07060b';
      ctx.beginPath(); ctx.arc(0, 0, ARENA_R + 4, a0 - 0.002, a1 + 0.002); ctx.arc(0, 0, ARENA_R - BAND, a1 + 0.002, a0 - 0.002, true); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,60,0.5)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, 0, ARENA_R - BAND, a0, a1); ctx.stroke();
      if (s.t < 3) { // regrowing hint
        ctx.strokeStyle = `rgba(150,140,170,${0.4 * (1 - s.t / 3)})`; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 0, ARENA_R - BAND / 2, a0, a1); ctx.stroke();
      }
    }
  }
  // rim
  ctx.strokeStyle = w.ice ? '#a9d4ea' : '#5b5068'; ctx.lineWidth = 10;
  for (let i = 0; i < SECTORS; i++) {
    if (w.sectors[i].s === 2) continue;
    ctx.beginPath(); ctx.arc(0, 0, ARENA_R, i * sw, (i + 1) * sw); ctx.stroke();
  }
  if (w.ice && p && p.alive && p.state !== 'fall') drawSlideStop(ctx, w, p);

  // spikes
  for (const s of w.spikes) {
    if (!inView(s.x, s.y, s.r + 20)) continue;
    const st = spikeState(s, w.t);
    ctx.fillStyle = st === 2 ? '#3a1518' : '#1d1a22';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = st === 1 ? `rgba(255,90,60,${0.5 + 0.5 * Math.sin(w.t * 30)})` : st === 2 ? '#ff5a3c' : '#3c3644';
    ctx.lineWidth = 4; ctx.stroke();
    const n = Math.floor(s.r / 14);
    for (let ring = 0; ring < 2; ring++) {
      const rr = ring ? s.r * 0.45 : s.r * 0.8;
      const cnt = ring ? Math.ceil(n * 0.5) : n;
      for (let k = 0; k < cnt; k++) {
        const a = k * TAU / cnt + ring * 0.3;
        const x = s.x + Math.cos(a) * rr, y = s.y + Math.sin(a) * rr;
        if (st === 2) {
          ctx.fillStyle = '#d8d0dc';
          ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x + 7, y + 6); ctx.lineTo(x - 7, y + 6); ctx.closePath(); ctx.fill();
        } else {
          ctx.fillStyle = st === 1 ? '#7a6a80' : '#2c2733';
          ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
        }
      }
    }
  }

  // orbs: one path per colour for glow and core (cheap with 1000+ orbs)
  const ORB = [[1, 5, '#7fd8ff'], [3, 7, '#ff6a7a'], [8, 10, '#ffcf40']];
  for (const [v, r, c] of ORB) {
    const glow = new Path2D(), core = new Path2D();
    let any = false;
    for (const o of w.orbs) {
      if ((o.v >= 8 ? 8 : o.v >= 3 ? 3 : 1) !== v || !inView(o.x, o.y, 20)) continue;
      any = true;
      glow.moveTo(o.x + r * 2, o.y); glow.arc(o.x, o.y, r * 2, 0, TAU);
      core.moveTo(o.x + r, o.y); core.arc(o.x, o.y, r, 0, TAU);
    }
    if (!any) continue;
    ctx.fillStyle = c;
    ctx.globalAlpha = 0.25; ctx.fill(glow);
    ctx.globalAlpha = 1; ctx.fill(core);
  }

  // pillars
  for (const q of w.pillars || []) {
    if (!inView(q.x, q.y, q.r + 40)) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(q.x + q.r * 0.25, q.y + q.r * 0.3, q.r * 1.05, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6d6478'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a8095'; ctx.beginPath(); ctx.arc(q.x - q.r * 0.15, q.y - q.r * 0.15, q.r * 0.78, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#4a4254'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,34,48,0.6)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(q.x - q.r * 0.5, q.y - q.r * 0.1); ctx.lineTo(q.x + q.r * 0.1, q.y + q.r * 0.2); ctx.lineTo(q.x + q.r * 0.3, q.y + q.r * 0.6); ctx.stroke();
  }

  // fighters (smaller first so big ones draw over)
  const list = w.fighters.filter((f) => f.alive && inView(f.x, f.y, 260)).sort((a, b) => a.mass - b.mass);
  for (const f of list) drawFighter(ctx, w, f, opts);
  // bars first, then names on top of every bar; the player's name last of all
  for (const f of list) drawLabel(ctx, w, f, z, opts, 'bar');
  for (const f of list) if (!f.isPlayer) drawLabel(ctx, w, f, z, opts, 'name');
  for (const f of list) if (f.isPlayer) drawLabel(ctx, w, f, z, opts, 'name');

  // particles
  for (const q of fx.parts) {
    ctx.globalAlpha = Math.max(0, q.life / q.max);
    ctx.fillStyle = q.color;
    ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of fx.texts) {
    ctx.globalAlpha = Math.min(1, t.life / t.max * 2);
    ctx.font = `800 ${t.size / z}px system-ui, sans-serif`;
    ctx.lineWidth = 4 / z; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(t.text, t.x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // hill or Warlord off screen: an arrow on a ring around the player points the way
  const boss = w.war && !w.war.over && w.war.boss ? w.fighters.find((f) => f.id === w.war.boss && f.alive) : null;
  const goal = w.koth && !w.koth.over ? w.koth.hill : boss ? { x: boss.x, y: boss.y, r: fstats(boss).r } : null;
  if (goal && p && p.alive) {
    const h = goal;
    const hx = (h.x - cam.x) * z + W / 2, hy = (h.y - cam.y) * z + H / 2;
    if (hx < -h.r * z || hx > W + h.r * z || hy < -h.r * z || hy > H + h.r * z) {
      let tx = h.x, ty = h.y;
      const m = w.moat;
      if (m) {
        // hill across the chasm: point at the best bridge instead of straight into it
        const mid = (m.r0 + m.r1) / 2, pd = Math.hypot(p.x, p.y);
        if ((pd < mid) !== (Math.hypot(h.x, h.y) < mid) && (pd < m.r0 || pd > m.r1)) {
          let bc = 1e12;
          for (const q of m.bridges) {
            const bx = Math.cos(q) * mid, by = Math.sin(q) * mid, c = Math.hypot(bx - p.x, by - p.y) + Math.hypot(h.x - bx, h.y - by);
            if (c < bc) { bc = c; const er = pd < mid ? m.r0 - 40 : m.r1 + 40; tx = Math.cos(q) * er; ty = Math.sin(q) * er; }
          }
        }
      }
      const a = Math.atan2(ty - p.y, tx - p.x);
      // on a ring around the player, clear of the HUD corners
      // a little tighter below the player so it never lands on the cooldown chips
      const rr = Math.min(W, H) * (Math.sin(a) > 0.5 ? 0.3 : 0.4), ex = W / 2 + Math.cos(a) * rr, ey = H / 2 + Math.sin(a) * rr;
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
      ctx.fillStyle = boss ? '#ff6a4a' : '#ffd45a'; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-4, 0); ctx.lineTo(-10, 12); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
    }
  }
  if (w.gale && w.gale.state !== 'calm') drawGale(ctx, w, W, H, p);
  if (fx.flash > 0) { ctx.fillStyle = `rgba(255,40,40,${fx.flash * 0.25})`; ctx.fillRect(0, 0, W, H); }
  // vignette when low hp
  if (p && p.alive && p.hp < fstats(p).maxHp * 0.3) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(1, `rgba(140,0,0,${0.35 + 0.1 * Math.sin(w.t * 6)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
}

// Gale Peak, screen space: chevrons around the player warn of the gust; streaks while it blows.
function drawGale(ctx, w, W, H, p) {
  const g = w.gale, c = Math.cos(g.dir), s = Math.sin(g.dir);
  if (g.state === 'blow') {
    ctx.strokeStyle = 'rgba(200,235,255,0.22)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath();
    const span = W + H, n = 46;
    for (let i = 0; i < n; i++) {
      const h1 = Math.sin(i * 127.1) * 43758.5453, h2 = Math.sin(i * 311.7) * 12345.678;
      const u = ((h1 - Math.floor(h1)) * span + w.t * 900) % span - span / 2, v = ((h2 - Math.floor(h2)) - 0.5) * span;
      const x = W / 2 + c * u - s * v, y = H / 2 + s * u + c * v, L = 40 + (i % 5) * 14;
      ctx.moveTo(x, y); ctx.lineTo(x - c * L, y - s * L);
    }
    ctx.stroke();
  }
  if (!p || !p.alive) return;
  const rr = Math.min(W, H) * 0.3, warn = g.state === 'warn';
  const al = warn ? 0.75 + 0.25 * Math.sin(w.t * 14) : 0.55;
  ctx.save(); ctx.translate(W / 2 + c * rr, H / 2 + s * rr); ctx.rotate(g.dir);
  ctx.fillStyle = `rgba(185,232,255,${al})`; ctx.strokeStyle = 'rgba(10,30,50,0.6)'; ctx.lineWidth = 2;
  for (let k = 0; k < 3; k++) {
    const o = k * 16 - 16;
    ctx.beginPath(); ctx.moveTo(o + 12, 0); ctx.lineTo(o - 6, -14); ctx.lineTo(o, 0); ctx.lineTo(o - 6, 14); ctx.closePath(); ctx.stroke(); ctx.fill();
  }
  ctx.restore();
  if (warn) {
    ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tx = W / 2 + c * (rr + 40), ty = H / 2 + s * (rr + 40);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.fillStyle = '#cfeeff';
    const txt = `GUST ${Math.ceil(g.t)}`;
    ctx.strokeText(txt, tx, ty); ctx.fillText(txt, tx, ty);
  }
}

function weaponAngle(f, S) {
  const A = S.arc, rest = S.shaft ? 0.35 : 0.9;
  const start = f.face - f.swingDir * A / 2, end = f.face + f.swingDir * A / 2;
  switch (f.state) {
    case 'windup': { const k = Math.min(1, f.st / f.swingWind); return start - f.swingDir * (S.shaft ? 0.15 : 0.45) * k; }
    case 'swing': { const e = 1 - Math.pow(1 - f.sweep, 2); return start + f.swingDir * A * e; }
    case 'recover': { const k = Math.min(1, f.st / S.recover); return end + (f.face + f.swingDir * rest - end) * k * k; }
    case 'parry': return f.face;
    default: return f.face + f.swingDir * rest;
  }
}
// spear thrust: drawn pulled back at rest and in the wind-up, full length during the thrust
function weaponExt(f, S) {
  if (!S.shaft) return 1;
  switch (f.state) {
    case 'windup': return 0.78 - 0.1 * Math.min(1, f.st / f.swingWind);
    case 'swing': return 0.68 + 0.32 * Math.min(1, f.sweep * 1.6);
    case 'recover': return 1 - 0.22 * Math.min(1, f.st / S.recover);
    default: return 0.78;
  }
}

// fixed hairline cracks for Frozen Lake (same every match)
// Frozen Lake: near the rim, mark where your slide will stop; red with a cross when that is over the edge
function drawSlideStop(ctx, w, p) {
  const sp = Math.hypot(p.vx || 0, p.vy || 0) + Math.hypot(p.kx, p.ky);
  if (sp < 60) return;
  const x = p.x + (p.vx || 0) / ICE.grip + p.kx / ICE.kbFric, y = p.y + (p.vy || 0) / ICE.grip + p.ky / ICE.kbFric;
  const d = Math.hypot(x, y), lip = effR(w, Math.atan2(y, x));
  if (d < lip - 420) return;
  const over = d > lip, a = over ? 0.85 : 0.35 + 0.4 * (1 - (lip - d) / 420);
  ctx.strokeStyle = over ? `rgba(255,90,70,${a})` : `rgba(220,245,255,${a})`;
  ctx.lineWidth = 5; ctx.setLineDash([14, 10]);
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(x, y, 18, 0, TAU); ctx.stroke();
  if (over) { ctx.beginPath(); ctx.moveTo(x - 12, y - 12); ctx.lineTo(x + 12, y + 12); ctx.moveTo(x + 12, y - 12); ctx.lineTo(x - 12, y + 12); ctx.stroke(); }
}
const iceCracks = (() => {
  let a = 1234567;
  const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  const out = [];
  for (let k = 0; k < 26; k++) {
    const ang = r() * TAU, d = Math.sqrt(r()) * 1500;
    let x = Math.cos(ang) * d, y = Math.sin(ang) * d, h = r() * TAU;
    const pts = [[x, y]];
    for (let j = 0; j < 5; j++) { h += (r() - 0.5) * 1.2; const L = 40 + r() * 90; x += Math.cos(h) * L; y += Math.sin(h) * L; pts.push([x, y]); }
    out.push(pts);
  }
  return out;
})();

// The Warlord's look is its own: no outfit or skin a player can wear matches it.
const BOSS_O = { body: '#3a1616', trim: '#c0392b', helm: 'horns', plume: null };
const BOSS_W = { blade: '#5d6168', edge: '#ff7a4a', hilt: '#2a1208', style: 'axe', glow: '#ff3c1f' };
function drawFighter(ctx, w, f, opts) {
  const S = fstats(f), r = S.r;
  const O = f.boss ? BOSS_O : OUTFITS[f.outfit] || OUTFITS.recruit, Wp = f.boss ? BOSS_W : WEAPONS[f.weapon] || WEAPONS.sword;
  let scale = 1;
  if (f.state === 'fall') scale = Math.max(0.05, 1 - f.fallT / 0.6);
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(scale, scale);
  if (f.state === 'fall') ctx.rotate(f.fallT * 8);
  if (f.team >= 0) {
    ctx.strokeStyle = f.team === 0 ? 'rgba(91,180,255,0.85)' : 'rgba(255,90,90,0.85)';
    ctx.lineWidth = Math.max(5, r * 0.14); ctx.beginPath(); ctx.arc(0, 0, r + ctx.lineWidth, 0, TAU); ctx.stroke();
  }
  if (f.boss) {
    // a smouldering ring so the Warlord reads at any zoom
    ctx.strokeStyle = `rgba(255,70,40,${0.35 + 0.2 * Math.sin(w.t * 4)})`; ctx.lineWidth = Math.max(6, r * 0.16);
    ctx.beginPath(); ctx.arc(0, 0, r + ctx.lineWidth * 1.2, 0, TAU); ctx.stroke();
  }
  // telegraph
  if (f.state === 'windup') {
    const k = Math.min(1, f.st / f.swingWind);
    const friend = f.isPlayer || (w.player && f.team >= 0 && f.team === w.player.team);
    ctx.fillStyle = friend ? `rgba(255,255,255,${0.05 + 0.12 * k})` : `rgba(255,60,60,${0.06 + 0.2 * k})`;
    if (f.swingMult > 1) ctx.fillStyle = `rgba(255,210,60,${0.1 + 0.25 * k})`;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, S.reach, f.face - S.arc / 2, f.face + S.arc / 2); ctx.closePath(); ctx.fill();
    if (S.shaft && f.isPlayer) {
      // your spear: shade the shaft zone so the sweet spot (the tip) reads
      const zr = r + (S.reach - r) * S.zone;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, zr, f.face - S.arc / 2, f.face + S.arc / 2); ctx.closePath(); ctx.fill();
    }
  }
  if (f.state === 'swing') {
    const start = f.face - f.swingDir * S.arc / 2, cur = weaponAngle(f, S);
    ctx.fillStyle = f.swingMult > 1 ? 'rgba(255,215,90,0.45)' : 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.moveTo(0, 0);
    if (f.swingDir > 0) ctx.arc(0, 0, S.reach, start, cur); else ctx.arc(0, 0, S.reach, cur, start);
    ctx.closePath(); ctx.fill();
  }
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(r * 0.15, r * 0.25, r * 1.05, r * 0.95, 0, 0, TAU); ctx.fill();
  // roll ghost
  if (f.state === 'roll') {
    ctx.globalAlpha = 0.3; ctx.fillStyle = O.body;
    ctx.beginPath(); ctx.arc(-f.rollDx * r * 0.9, -f.rollDy * r * 0.9, r * 0.9, 0, TAU); ctx.fill();
    ctx.globalAlpha = f.st < 0.26 ? 0.6 : 1;
  }
  if (f.grace > 0 && Math.floor(w.t * 10) % 2) ctx.globalAlpha = 0.45;
  // weapon behind/in front: draw weapon after body when swinging
  const wa = weaponAngle(f, S);
  const drawW = () => drawWeapon(ctx, Wp, wa, r, S.reach * weaponExt(f, S), !!S.shaft, !!S.heavy);
  if (f.state !== 'swing') drawW();
  // body
  ctx.fillStyle = O.body;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.16); ctx.strokeStyle = O.trim; ctx.stroke();
  // helmet
  drawHelm(ctx, O, f.face, r);
  if (f.state === 'swing') drawW();
  // parry shield
  if (f.state === 'parry') {
    const act = f.st < PARRY_ACTIVE;
    ctx.strokeStyle = act ? 'rgba(130,220,255,0.95)' : 'rgba(130,220,255,0.35)';
    ctx.lineWidth = act ? 7 : 4;
    ctx.beginPath(); ctx.arc(0, 0, r + 12, f.face - 1.75, f.face + 1.75); ctx.stroke();
  }
  if (f.riposte > 0) {
    ctx.strokeStyle = `rgba(255,210,60,${0.5 + 0.4 * Math.sin(w.t * 20)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, TAU); ctx.stroke();
  }
  if (f.state === 'stun' && f.stunT > 0.4) {
    ctx.fillStyle = '#ffe066';
    for (let k = 0; k < 3; k++) { const a = w.t * 6 + k * TAU / 3; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.35 - r * 1.1, 4, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawHelm(ctx, O, face, r) {
  const cx = Math.cos(face), cy = Math.sin(face);
  ctx.save();
  ctx.rotate(face);
  ctx.fillStyle = O.trim;
  switch (O.helm) {
    case 'hood':
      ctx.beginPath(); ctx.arc(-r * 0.1, 0, r * 0.78, 0, TAU); ctx.fill();
      break;
    case 'horns':
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.fill();
      ctx.fillStyle = '#efe6d2';
      ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.5); ctx.quadraticCurveTo(r * 0.2, -r * 1.25, r * 0.55, -r * 1.05); ctx.lineTo(r * 0.15, -r * 0.45); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-r * 0.1, r * 0.5); ctx.quadraticCurveTo(r * 0.2, r * 1.25, r * 0.55, r * 1.05); ctx.lineTo(r * 0.15, r * 0.45); ctx.fill();
      break;
    case 'crown':
      ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd45a';
      for (let k = 0; k < 5; k++) { const a = k * TAU / 5; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.14, 0, TAU); ctx.fill(); }
      break;
    case 'crest':
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.fill();
      if (O.plume) { ctx.fillStyle = O.plume; ctx.fillRect(-r * 0.9, -r * 0.13, r * 1.1, r * 0.26); }
      break;
    default:
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.fill();
      if (O.plume) { ctx.fillStyle = O.plume; ctx.beginPath(); ctx.arc(-r * 0.45, 0, r * 0.22, 0, TAU); ctx.fill(); }
  }
  // visor slit shows facing
  ctx.fillStyle = '#ffeedd';
  ctx.fillRect(r * 0.35, -r * 0.3, r * 0.14, r * 0.6);
  ctx.restore();
}

function drawWeapon(ctx, Wp, a, r, reach, spear, heavy) {
  ctx.save();
  ctx.rotate(a);
  const L = reach, base = spear ? -r * 0.5 : r * 0.55;
  const th = Math.max(4, r * 0.22);
  ctx.lineCap = 'round';
  if (heavy) {
    // maul: a thick haft and a big two-faced head in the skin's colours, banded with its edge colour
    const hw = th * 2.7, hl = th * 3.2;
    if (Wp.glow) { ctx.fillStyle = Wp.glow; ctx.globalAlpha *= 0.35; ctx.fillRect(L - hl * 1.25, -hw * 1.25, hl * 1.5, hw * 2.5); ctx.globalAlpha /= 0.35; }
    ctx.strokeStyle = Wp.hilt; ctx.lineWidth = th * 0.8;
    ctx.beginPath(); ctx.moveTo(base, 0); ctx.lineTo(L - hl * 0.5, 0); ctx.stroke();
    ctx.fillStyle = Wp.blade; ctx.fillRect(L - hl, -hw, hl, hw * 2);
    ctx.fillStyle = Wp.edge; ctx.fillRect(L - th * 0.55, -hw, th * 0.55, hw * 2); ctx.fillRect(L - hl, -hw, th * 0.55, hw * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(L - hl * 0.62, -hw, th * 0.45, hw * 2);
    ctx.restore();
    return;
  }
  if (spear) {
    // long hilt-coloured shaft, a leaf-shaped head in the skin's blade colours
    const hl = Math.max(th * 3.4, (L - base) * 0.22), hw = th * 0.95;
    if (Wp.glow) { ctx.strokeStyle = Wp.glow; ctx.globalAlpha *= 0.35; ctx.lineWidth = th * 2.2; ctx.beginPath(); ctx.moveTo(L - hl, 0); ctx.lineTo(L, 0); ctx.stroke(); ctx.globalAlpha /= 0.35; }
    ctx.strokeStyle = Wp.hilt; ctx.lineWidth = th * 0.55;
    ctx.beginPath(); ctx.moveTo(base, 0); ctx.lineTo(L - hl * 0.8, 0); ctx.stroke();
    ctx.fillStyle = Wp.blade;
    ctx.beginPath(); ctx.moveTo(L - hl, 0); ctx.quadraticCurveTo(L - hl * 0.55, -hw * 1.5, L, 0); ctx.quadraticCurveTo(L - hl * 0.55, hw * 1.5, L - hl, 0); ctx.fill();
    ctx.strokeStyle = Wp.edge; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L - hl * 0.85, 0); ctx.lineTo(L - th * 0.3, 0); ctx.stroke();
    ctx.fillStyle = Wp.edge; ctx.fillRect(L - hl - th * 0.4, -th * 0.55, th * 0.4, th * 1.1);
    ctx.restore();
    return;
  }
  if (Wp.glow) { ctx.strokeStyle = Wp.glow; ctx.globalAlpha *= 0.35; ctx.lineWidth = th * 2.4; ctx.beginPath(); ctx.moveTo(base + th, 0); ctx.lineTo(L, 0); ctx.stroke(); ctx.globalAlpha /= 0.35; }
  switch (Wp.style) {
    case 'axe': case 'hammer': case 'club': {
      ctx.strokeStyle = Wp.hilt; ctx.lineWidth = th * 0.6;
      ctx.beginPath(); ctx.moveTo(base, 0); ctx.lineTo(L - th, 0); ctx.stroke();
      ctx.fillStyle = Wp.blade;
      if (Wp.style === 'axe') {
        ctx.beginPath(); ctx.moveTo(L - th * 3.2, 0); ctx.quadraticCurveTo(L - th * 1.5, -th * 3.2, L, -th * 2.4); ctx.lineTo(L, th * 0.6); ctx.quadraticCurveTo(L - th * 1.5, th * 0.8, L - th * 3.2, 0); ctx.fill();
        ctx.strokeStyle = Wp.edge; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(L, -th * 2.4); ctx.lineTo(L, th * 0.6); ctx.stroke();
      } else if (Wp.style === 'hammer') {
        ctx.fillRect(L - th * 2.4, -th * 1.6, th * 2.4, th * 3.2);
        ctx.fillStyle = Wp.edge; ctx.fillRect(L - th * 0.5, -th * 1.6, th * 0.5, th * 3.2);
      } else {
        ctx.beginPath(); ctx.ellipse(L - th * 1.6, 0, th * 1.8, th * 1.1, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(L - th * 0.3, -th * 0.7, th * 0.7, 0, TAU); ctx.arc(L - th * 0.3, th * 0.7, th * 0.7, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'katana': {
      ctx.strokeStyle = Wp.hilt; ctx.lineWidth = th * 0.7;
      ctx.beginPath(); ctx.moveTo(base, 0); ctx.lineTo(base + th * 2.2, 0); ctx.stroke();
      ctx.fillStyle = Wp.blade;
      ctx.beginPath(); ctx.moveTo(base + th * 2.2, -th * 0.35); ctx.quadraticCurveTo((base + L) / 2, -th * 0.9, L, -th * 0.9); ctx.quadraticCurveTo((base + L) / 2, th * 0.1, base + th * 2.2, th * 0.35); ctx.fill();
      break;
    }
    case 'cleaver': {
      ctx.strokeStyle = Wp.hilt; ctx.lineWidth = th * 0.7;
      ctx.beginPath(); ctx.moveTo(base, 0); ctx.lineTo(base + th * 2, 0); ctx.stroke();
      ctx.fillStyle = Wp.blade;
      ctx.beginPath(); ctx.moveTo(base + th * 2, -th * 0.4); ctx.lineTo(L, -th * 0.8); ctx.lineTo(L, th * 1.6); ctx.lineTo(base + th * 2, th * 0.8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = Wp.edge; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(base + th * 2, th * 0.8); ctx.lineTo(L, th * 1.6); ctx.stroke();
      break;
    }
    default: {
      ctx.strokeStyle = Wp.hilt; ctx.lineWidth = th * 0.7;
      ctx.beginPath(); ctx.moveTo(base, 0); ctx.lineTo(base + th * 1.8, 0); ctx.stroke();
      ctx.strokeStyle = '#8a7a5a'; ctx.lineWidth = th * 0.5;
      ctx.beginPath(); ctx.moveTo(base + th * 1.8, -th * 1.1); ctx.lineTo(base + th * 1.8, th * 1.1); ctx.stroke();
      ctx.fillStyle = Wp.blade;
      ctx.beginPath(); ctx.moveTo(base + th * 2, -th * 0.5); ctx.lineTo(L - th * 1.2, -th * 0.5); ctx.lineTo(L, 0); ctx.lineTo(L - th * 1.2, th * 0.5); ctx.lineTo(base + th * 2, th * 0.5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = Wp.edge; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(base + th * 2, 0); ctx.lineTo(L - th, 0); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawLabel(ctx, w, f, z, opts, part) {
  if (f.state === 'fall') return;
  const S = fstats(f), r = S.r;
  const fs = Math.min(20 / z, Math.max(11 / z, r * 0.45));
  if (part === 'name') {
  ctx.font = `700 ${fs}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const y = f.y + r + fs * 1.0;
  ctx.lineWidth = 4 / z; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineJoin = 'round';
  const label = (opts.crown === f.id ? '♛ ' : '') + f.name;
  ctx.strokeText(label, f.x, y);
  ctx.fillStyle = f.isPlayer ? '#ffe9a8' : f.boss ? '#ff8a66' : f.team === 0 ? '#9fd4ff' : f.team === 1 ? '#ffaaaa' : '#e8e2ee';
  ctx.fillText(label, f.x, y);
    return;
  }
  const frac = f.hp / S.maxHp;
  if (frac < 0.999 || f.isPlayer || f.boss) {
    const bw = Math.max(40, r * (f.boss ? 2.6 : 2)), bh = Math.max(4 / z, r * 0.14), by = f.y - r - bh * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(f.x - bw / 2 - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = frac > 0.5 ? '#5bd46b' : frac > 0.25 ? '#f2c94c' : '#e5484d';
    ctx.fillRect(f.x - bw / 2, by, bw * Math.max(0, frac), bh);
  }
}

function drawMoat(ctx, m, t, z = 1) {
  ctx.fillStyle = '#07060b';
  ctx.beginPath(); ctx.arc(0, 0, m.r1, 0, TAU); ctx.arc(0, 0, m.r0, 0, TAU, true); ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(255,120,60,0.4)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(0, 0, m.r0, 0, TAU); ctx.moveTo(m.r1, 0); ctx.arc(0, 0, m.r1, 0, TAU); ctx.stroke();
  for (const a of m.bridges) {
    ctx.save(); ctx.rotate(a);
    ctx.fillStyle = '#4a3a2c'; ctx.fillRect(m.r0 - 14, -m.bw, m.r1 - m.r0 + 28, m.bw * 2);
    ctx.strokeStyle = 'rgba(20,12,8,0.7)'; ctx.lineWidth = 3; ctx.beginPath();
    for (let x = m.r0; x < m.r1; x += 26) { ctx.moveTo(x, -m.bw); ctx.lineTo(x, m.bw); }
    ctx.stroke();
    ctx.strokeStyle = '#7a6248'; ctx.lineWidth = 7; ctx.beginPath();
    ctx.moveTo(m.r0 - 14, -m.bw); ctx.lineTo(m.r1 + 14, -m.bw); ctx.moveTo(m.r0 - 14, m.bw); ctx.lineTo(m.r1 + 14, m.bw); ctx.stroke();
    // markers: lantern posts at each end and faint chevrons on the approach, so bridges read from afar
    // sizes have a floor in screen pixels so the lanterns stay readable when zoomed far out
    const glow = 0.7 + 0.25 * Math.sin(t * 3), px = 1 / z;
    const gR = Math.max(46, 26 * px), pR = Math.max(13, 7 * px), cR = Math.max(8, 4.5 * px);
    for (const x of [m.r0 - 14, m.r1 + 14]) for (const y of [-m.bw, m.bw]) {
      ctx.fillStyle = `rgba(255,190,90,${glow * 0.32})`; ctx.beginPath(); ctx.arc(x, y, gR, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3a2a1c'; ctx.beginPath(); ctx.arc(x, y, pR, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(255,215,130,${Math.min(1, glow + 0.1)})`; ctx.beginPath(); ctx.arc(x, y, cR, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,205,110,0.3)'; ctx.lineWidth = Math.max(10, 3 * px); ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [x0, dir] of [[m.r0 - 70, 1], [m.r0 - 150, 1], [m.r1 + 70, -1], [m.r1 + 150, -1]]) {
      ctx.moveTo(x0 - dir * 22, -40); ctx.lineTo(x0 + dir * 10, 0); ctx.lineTo(x0 - dir * 22, 40);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawHill(ctx, w) {
  const k = w.koth, h = k.hill;
  if (k.next) {
    const n = k.next;
    ctx.setLineDash([40, 30]); ctx.lineDashOffset = -w.t * 60;
    ctx.strokeStyle = `rgba(255,212,90,${0.45 + 0.25 * Math.sin(w.t * 8)})`; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (k.over) return;
  const col = k.king ? (w.player && k.king === w.player.id ? '91,212,255' : '255,212,90') : k.count ? '255,150,80' : '255,212,90';
  ctx.fillStyle = `rgba(${col},${0.1 + 0.04 * Math.sin(w.t * 4)})`;
  ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(${col},0.85)`; ctx.lineWidth = 10; ctx.stroke();
  ctx.strokeStyle = `rgba(${col},0.3)`; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(h.x, h.y, h.r * (0.55 + 0.4 * ((w.t * 0.6) % 1)), 0, TAU); ctx.stroke();
  // crown glyph
  ctx.fillStyle = `rgba(${col},0.35)`; ctx.beginPath();
  const c = 60; ctx.moveTo(h.x - c, h.y + c * 0.5); ctx.lineTo(h.x - c, h.y - c * 0.3); ctx.lineTo(h.x - c * 0.5, h.y + c * 0.05); ctx.lineTo(h.x, h.y - c * 0.6); ctx.lineTo(h.x + c * 0.5, h.y + c * 0.05); ctx.lineTo(h.x + c, h.y - c * 0.3); ctx.lineTo(h.x + c, h.y + c * 0.5); ctx.closePath(); ctx.fill();
}

export function drawMinimap(ctx, w, size, me, crownId) {
  const s = size / 2 / ARENA_R;
  ctx.clearRect(0, 0, size, size);
  ctx.save(); ctx.translate(size / 2, size / 2);
  ctx.fillStyle = 'rgba(20,16,26,0.75)'; ctx.beginPath(); ctx.arc(0, 0, size / 2 - 1, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  const sw = TAU / SECTORS;
  for (let i = 0; i < SECTORS; i++) {
    const st = w.sectors[i].s; if (!st) continue;
    ctx.strokeStyle = st === 1 ? 'rgba(255,120,60,0.9)' : '#000';
    ctx.lineWidth = BAND * s;
    ctx.beginPath(); ctx.arc(0, 0, (ARENA_R - BAND / 2) * s, i * sw, (i + 1) * sw); ctx.stroke();
  }
  if (w.pit) { ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, w.pit * s, 0, TAU); ctx.fill(); }
  if (w.moat) {
    const m = w.moat;
    ctx.strokeStyle = '#000'; ctx.lineWidth = (m.r1 - m.r0) * s; ctx.beginPath(); ctx.arc(0, 0, (m.r0 + m.r1) / 2 * s, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#7a6248'; ctx.lineWidth = Math.max(2, m.bw * 2 * s);
    ctx.beginPath(); for (const a of m.bridges) { ctx.moveTo(Math.cos(a) * m.r0 * s, Math.sin(a) * m.r0 * s); ctx.lineTo(Math.cos(a) * m.r1 * s, Math.sin(a) * m.r1 * s); } ctx.stroke();
  }
  if (w.gale && w.gale.state !== 'calm') {
    const c = Math.cos(w.gale.dir), sn = Math.sin(w.gale.dir), L = size * 0.32;
    ctx.strokeStyle = w.gale.state === 'blow' ? 'rgba(170,225,255,0.8)' : 'rgba(170,225,255,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-c * L, -sn * L); ctx.lineTo(c * L, sn * L);
    ctx.moveTo(c * L, sn * L); ctx.lineTo(c * L * 0.7 - sn * L * 0.2, sn * L * 0.7 + c * L * 0.2);
    ctx.moveTo(c * L, sn * L); ctx.lineTo(c * L * 0.7 + sn * L * 0.2, sn * L * 0.7 - c * L * 0.2); ctx.stroke();
  }
  if (w.koth && !w.koth.over) {
    const h = w.koth.hill;
    ctx.fillStyle = 'rgba(255,212,90,0.35)'; ctx.strokeStyle = '#ffd45a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(h.x * s, h.y * s, Math.max(5, h.r * s), 0, TAU); ctx.fill(); ctx.stroke();
    if (w.koth.next) { ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(w.koth.next.x * s, w.koth.next.y * s, Math.max(5, h.r * s), 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
  }
  ctx.fillStyle = '#8a8095';
  for (const q of w.pillars || []) { ctx.beginPath(); ctx.arc(q.x * s, q.y * s, Math.max(2, q.r * s), 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,90,60,0.6)';
  for (const sp of w.spikes) { ctx.beginPath(); ctx.arc(sp.x * s, sp.y * s, Math.max(1.5, sp.r * s), 0, TAU); ctx.fill(); }
  for (const f of w.fighters) {
    if (!f.alive || f === me) continue;
    if (f.boss) { ctx.fillStyle = '#ff4a2a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(f.x * s, f.y * s, 5, 0, TAU); ctx.fill(); ctx.stroke(); continue; }
    const big = f.id === crownId;
    ctx.fillStyle = big ? '#ffd45a' : f.team === 0 ? 'rgba(91,180,255,0.85)' : f.team === 1 ? 'rgba(255,90,90,0.8)' : 'rgba(230,220,240,0.55)';
    ctx.beginPath(); ctx.arc(f.x * s, f.y * s, big ? 3.5 : Math.min(3, 1.2 + Math.sqrt(f.mass) * 0.05), 0, TAU); ctx.fill();
  }
  if (me && me.alive) { ctx.fillStyle = '#5bd4ff'; ctx.beginPath(); ctx.arc(me.x * s, me.y * s, 3.5, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.restore();
}

export const drawFighterPublic = (c, w, f) => drawFighter(c, w, f, {});
