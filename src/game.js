// Sword Brawl.io — simulation core (no DOM). Deterministic given a seed.
export const TAU = Math.PI * 2;
export const DT = 1 / 60;

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const ally = (a, b) => a.team >= 0 && a.team === b.team;
export const angDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Difficulty only changes bot decision quality and arena density, never stats.
export const DIFFS = {
  easy: { name: 'Easy', hill: 0.45, war: 0.75, bots: 20, orbs: 420, react: 0.5, parry: 0.05, roll: 0.07, aimErr: 0.42, edge: 0.4, spike: 0.35, punish: 0.12, aggr: 0.3, spacing: 0.12, collapse: [13, 18] },
  normal: { name: 'Normal', hill: 0.7, war: 0.7, bots: 28, orbs: 520, react: 0.33, parry: 0.2, roll: 0.16, aimErr: 0.24, edge: 0.7, spike: 0.65, punish: 0.4, aggr: 0.55, spacing: 0.4, collapse: [10, 15] },
  hard: { name: 'Hard', hill: 0.9, war: 0.8, bots: 36, orbs: 620, react: 0.16, parry: 0.55, roll: 0.32, aimErr: 0.08, edge: 0.95, spike: 0.95, punish: 0.9, aggr: 0.85, spacing: 0.9, collapse: [8, 12] },
};

export const ARENA_R = 1900;
export const BAND = 300; // depth of a collapsing edge sector
export const SECTORS = 24;
export const ARC = 2.6; // swing arc, radians (~150°)
export const PARRY_ACTIVE = 0.26;
export const PARRY_TOTAL = 0.48;
export const PARRY_CD = 0.55;
export const ROLL_T = 0.3;
export const ROLL_IFRAME = 0.26;
export const ROLL_CD = 0.95;
export const ROLL_SPEED = 640;
export const START_MASS = 10;

// Weapon classes change how you fight; weapon skins (data.js) only change the look.
// Blade: wide sweep. Spear: a narrow thrust with much longer reach, a touch slower and lighter.
export const CLASSES = {
  blade: { name: 'Blade', desc: 'Wide sweeping swing. Hits everything in front of you.', reach: 1, arc: ARC, dmg: 1, windup: 1, recover: 1, kb: 1 },
  spear: { name: 'Spear', desc: 'Narrow thrust with long reach. Up close only the shaft lands (70%): keep foes at the tip.', reach: 1.35, arc: 0.95, dmg: 0.97, windup: 1.1, recover: 1.15, kb: 1, shaft: 0.7, zone: 0.3 }, // in Warlord mode the shaft lands at WAR.shaft instead: in the crush around a giant close jabs count for more
  maul: { name: 'Maul', desc: 'Slow, heavy smash with short reach. Hits hardest and sends foes flying: the ring-out weapon.', reach: 0.85, arc: 1.9, dmg: 1.3, windup: 1.45, recover: 1.3, kb: 1.45, heavy: 1, vsBoss: 1.25 }, // vsBoss: a Warlord barely moves, so maul blows crack its armour instead
};
export const CLASS_IDS = Object.keys(CLASSES);
// The Warlord (Warlord mode only): a slow giant with a wide, telegraphed sweep and a deep health pool.
export const WARLORD = { name: 'Warlord', reach: 1.15, arc: 3.3, dmg: 1, windup: 1.7, recover: 1.5, kb: 1.25, hp: 4, speed: 0.8, kbTaken: 0.5 };
// Warlord mode: a 3-minute match. Warlords rise one at a time, each wave bigger.
// Score 1 point per 10 damage dealt to a Warlord and a bonus for the felling blow.
export const WAR = { dur: 180, first: 8, gap: 10, mass: 900, step: 300, hp: 4, fell: 30, per: 10, r: 800, koCost: 0.15, shaft: 0.85 };
// Share of bots that carry a spear. Drawn from its own RNG so arenas and bot sizes stay the same per seed.
export const SPEAR_SHARE = 0.3;
// Share of bots that carry a maul, drawn from the top of the same roll so the spear picks per seed don't change.
export const MAUL_SHARE = 0.15;

export function statsFor(m, cls) {
  const s = Math.sqrt(m);
  const k = Math.min(1, m / 2000);
  const C = CLASSES[cls] || (cls === 'warlord' ? WARLORD : CLASSES.blade);
  if (cls === 'warlord') {
    // Warlords keep the original curve, so Warlord mode stays as balanced
    const r = Math.min(90, 14 + 2.1 * s);
    return {
      r, reach: r + (44 + 1.1 * s) * C.reach, arc: C.arc, kb: C.kb, heavy: 0, vsBoss: 1, shaft: 0, zone: 0,
      maxHp: (140 + 10 * s) * C.hp, dmg: (18 + 0.9 * s) * C.dmg, speed: 235 * Math.pow(1 + m / 1200, -0.3) * C.speed,
      windup: (0.17 + 0.13 * k) * C.windup, swing: 0.13 + 0.07 * k, recover: (0.2 + 0.14 * k) * C.recover,
    };
  }
  // Growth has no ceiling: the body keeps widening and swings keep slowing, so a giant is a big, slow target.
  // The weapon outgrows the body only slowly (no sweeping the map). Hits on smaller foes land harder the bigger the
  // size gap (resolveHit), so a giant one-shots fresh spawns while evenly matched fights keep their pace.
  const r = 14 + 2.1 * s;
  const slow = Math.log2(Math.max(1, m / 2000)); // extra slowness past 2,000 might
  return {
    r,
    reach: r + (44 + 0.6 * s) * C.reach,
    arc: C.arc,
    kb: C.kb,
    heavy: C.heavy || 0, // maul: drawn with a big head
    vsBoss: C.vsBoss || 1, // damage multiplier against a Warlord
    shaft: C.shaft || 0, // spear: a hit inside the shaft zone lands with the shaft, for less damage and knockback
    zone: C.zone || 0, // shaft zone: gap between bodies under this share of the spear's length
    maxHp: 140 + 10 * s + GROW.hp * m, // grows in step with damage, so evenly matched giants trade several hits
    dmg: (18 + 0.9 * s + GROW.dmg * m) * C.dmg, // keeps rising with might; resolveHit adds the size-gap bonus
    speed: 235 * Math.pow(1 + m / 1200, -0.3),
    windup: (0.17 + 0.13 * k + 0.06 * slow) * C.windup * GROW.wind, // a readable wind-up, so parries are fair
    swing: 0.13 + 0.07 * k + 0.03 * slow,
    recover: (0.2 + 0.14 * k + 0.06 * slow) * C.recover,
  };
}
// Bots gang up on the biggest fighter once it passes GANG.min might; bigger bonus while it recovers from a swing.
// read: bots parry a foe over readRatio times their size at parry*read+0.1 (up to readMax).
export const GANG = { min: 400, bounty: 260, punish: 200, readRatio: 2, read: 2, readMax: 0.8 };
// Growth tuning: damage bonus from the size gap ((attacker/target)^edge, up to edgeMax; a smaller attacker gets
// (target/attacker)^under, up to underMax: giants are easier to hurt), and knockback resistance: full knockback up
// to resFrom might, then ((resFrom+80)/(mass+80))^res.
export const GROW = { wind: 1.3, hp: 0.25, dmg: 0.07, edge: 0.3, edgeMax: 8, under: 0.3, underMax: 2, res: 0.35, resFrom: 60 };
// Cached per fighter: stats only change with might or class. Saves thousands of small objects a second.
export function fstats(f) {
  if (f._sm !== f.mass || f._sc !== f.cls) { f._s = statsFor(f.mass, f.cls); f._sm = f.mass; f._sc = f.cls; }
  return f._s;
}

const NAMES = ['Brakka', 'Velm', 'Oskar', 'Tide', 'Rook', 'Mirelle', 'Gast', 'Juno', 'Pell', 'Harrow', 'Kestrel', 'Duna', 'Fenn', 'Ivo', 'Sable', 'Thorne', 'Wren', 'Corvin', 'Lute', 'Maro', 'Nix', 'Quill', 'Ruma', 'Stav', 'Tamsin', 'Ulla', 'Varek', 'Yorra', 'Zeb', 'Bram', 'Cinder', 'Dorn', 'Elko', 'Frey', 'Grit', 'Hale', 'Isk', 'Jorund', 'Kip', 'Lark', 'Moss', 'Nell', 'Orrin', 'Pike', 'Rhun', 'Siv', 'Tor', 'Vale', 'Wick', 'Ysolde', 'Axle', 'Bolt', 'Crag', 'Dusk', 'Ember', 'Flint'];

// Arena layouts. Old saves have no layout and get 'classic'.
export const LAYOUTS = {
  classic: { name: 'Classic', desc: 'Open ring, crumbling edge, spike pads.', pit: 0, pillars: 0, spikes: 1 },
  hollow: { name: 'Hollow', desc: 'A pit in the middle: two edges to fall from.', pit: 420, pillars: 0, spikes: 0.7 },
  pillars: { name: 'Pillars', desc: 'Stone pillars: knock foes into them for a wall-slam.', pit: 0, pillars: 10, spikes: 0.5 },
  moat: { name: 'Moat', desc: 'An island ringed by a chasm. Four narrow bridges cross it.', pit: 0, pillars: 0, spikes: 0.6, moat: { r0: 640, r1: 900, bw: 95 } },
  gale: { name: 'Gale Peak', desc: 'Gusts sweep the peak. Arrows warn which way; small fighters are pushed hardest.', pit: 0, pillars: 0, spikes: 0.6, gale: true },
  ice: { name: 'Frozen Lake', desc: 'Slick ice: you slide when you turn or stop, and knockback carries farther.', pit: 0, pillars: 0, spikes: 0.5, ice: true },
};
// Gale Peak: calm, a warning, then a gust that pushes everyone one way. Hits carried downwind fly farther.
export const GALE = { calm: [8, 12], warn: 2.5, blow: 3.5, push: 200, half: 300, kb: 0.8, lee: 70 };
export const galePush = (m) => GALE.push / (1 + m / GALE.half);
// Frozen Lake: movement eases toward where you steer (grip, per second) and knockback fades slower.
export const ICE = { grip: 3.5, kbFric: 3.9, edge: 1.35 };
// The daily pool was fixed before Moat existed, so earlier days keep their arena.
const DAILY_OLD = ['classic', 'hollow', 'pillars'];
// Gale Peak joined on 2026-12-18, so that day keeps the four-arena pool it started with.
const DAILY_18 = ['classic', 'hollow', 'pillars', 'moat'];
// Frozen Lake joined on 2026-12-18 too, so 2026-12-19 keeps the five-arena pool it was announced with.
const DAILY_19 = ['classic', 'hollow', 'pillars', 'moat', 'gale'];

// King of the Hill: a 3-minute match. Stand in the hill to score; alone you score triple.
export const HILL = { dur: 180, r: 240, move: 36, warn: 6, alone: 3, shared: 1 };
// Team Brawl: Blue (yours) vs Red. First team to the target knockouts, or the leader at the bell.
export const TEAM = { dur: 180, target: { easy: 25, normal: 40, hard: 50 }, names: ['Blue', 'Red'] };
// Easy only: a weak stumble off the Moat's lip is caught at the ledge; a real knock still sends you in.
export const LEDGE_CATCH = 300;
export const LAYOUT_IDS = Object.keys(LAYOUTS);
export const SLAM_SPEED = 380;

// Daily twists: small rule changes for the daily arena.
export const TWISTS = {
  none: { name: 'No twist', desc: '' },
  glass: { name: 'Glass Floor', desc: 'The edge crumbles twice as often.', collapse: 0.5 },
  heavy: { name: 'Heavy Blows', desc: 'Every hit knocks 50% farther.', kb: 1.5 },
  spikes: { name: 'Spike Storm', desc: 'Twice the spike pads.', spikes: 2 },
  feast: { name: 'Feast', desc: 'Twice the orbs.', orbs: 2 },
  giants: { name: 'Land of Giants', desc: 'Rivals start much bigger.', botMass: 2.2 },
};
export const TWIST_IDS = Object.keys(TWISTS).filter((k) => k !== 'none');

export function dailySpec(date = new Date()) {
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  let h = 2166136261;
  for (const c of key) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = mulberry(h >>> 0);
  const pool = key >= '2026-12-20' ? LAYOUT_IDS : key >= '2026-12-19' ? DAILY_19 : key >= '2026-12-18' ? DAILY_18 : DAILY_OLD;
  return { key, seed: h >>> 0, layout: pool[Math.floor(r() * pool.length)], twist: TWIST_IDS[Math.floor(r() * TWIST_IDS.length)], diff: 'normal' };
}

export function createWorld({ twist = 'none', layout = 'classic', diff = 'normal', seed = 1, playerName = 'You', weapon = 'sword', outfit = 'recruit', cosmetics = null, noPlayer = false, mode = 'brawl', cls = 'blade', spearShare = SPEAR_SHARE, maulShare = MAUL_SHARE } = {}) {
  const D = DIFFS[diff] || DIFFS.normal;
  const rand = mulberry(seed);
  const w = {
    diff, D, rand, t: 0, nextId: 1,
    fighters: [], orbs: [], spikes: [], events: [],
    sectors: Array.from({ length: SECTORS }, () => ({ s: 0, t: 0 })),
    collapseT: 6 + rand() * 4,
    player: null, cosmetics, spearShare, maulShare, clsRand: mulberry((seed ^ 0x5bea7) >>> 0),
    layout: LAYOUTS[layout] ? layout : 'classic', pit: 0, pillars: [],
    twist: TWISTS[twist] ? twist : 'none', mod: { kb: 1, collapse: 1, spikes: 1, orbs: 1, botMass: 1, ...TWISTS[twist] },
  };
  const L = LAYOUTS[w.layout];
  w.pit = L.pit;
  w.ice = !!L.ice;
  if (L.gale) w.gale = { state: 'calm', t: GALE.calm[0], dir: rand() * TAU };
  if (L.moat) { const o = rand() * TAU / 4; w.moat = { ...L.moat, bridges: [0, 1, 2, 3].map((i) => o + i * TAU / 4) }; }
  for (let i = 0; i < L.pillars; i++) {
    for (let tries = 0; tries < 60; tries++) {
      const a = (i / L.pillars) * TAU + (rand() - 0.5) * 0.5, d = i % 2 ? 650 + rand() * 250 : 1050 + rand() * 350;
      const x = Math.cos(a) * d, y = Math.sin(a) * d, r = 55 + rand() * 35;
      if (w.pillars.every((q) => Math.hypot(q.x - x, q.y - y) > q.r + r + 260)) { w.pillars.push({ x, y, r }); break; }
    }
  }
  // spike pads
  const nSp = Math.round((diff === 'easy' ? 7 : diff === 'hard' ? 11 : 9) * L.spikes * w.mod.spikes);
  for (let i = 0; i < nSp; i++) {
    for (let tries = 0; tries < 40; tries++) {
      const a = rand() * TAU, d = Math.max(320, w.pit + 260) + rand() * (ARENA_R - BAND - 200 - Math.max(320, w.pit + 260));
      const x = Math.cos(a) * d, y = Math.sin(a) * d, r = 70 + rand() * 50;
      if (w.spikes.every((s) => Math.hypot(s.x - x, s.y - y) > s.r + r + 220) && w.pillars.every((q) => Math.hypot(q.x - x, q.y - y) > q.r + r + 160)) {
        w.spikes.push({ x, y, r, period: 3.0 + rand() * 1.4, up: 1.1 + rand() * 0.4, ph: rand() * 5 });
        break;
      }
    }
  }
  if (mode === 'team') w.team = { score: [0, 0], over: false, winner: -1, target: TEAM.target[diff] || 40, coord: [true, true] };
  if (mode === 'war') w.war = { wave: 0, boss: 0, nextT: WAR.first, over: false, felled: 0 };
  if (mode === 'koth') { w.koth = { hill: null, next: null, moveT: HILL.move, over: false, king: 0, count: 0 }; w.koth.hill = pickHill(w, null, true); }
  for (let i = 0; i < Math.round(D.orbs * w.mod.orbs); i++) spawnOrb(w);
  if (!noPlayer) w.player = addFighter(w, { name: playerName, isPlayer: true, weapon, outfit, cls, team: w.team ? 0 : -1 });
  // teams: equal sides, the player counts for Blue
  const nb = w.team && !noPlayer ? D.bots - 1 : D.bots;
  for (let i = 0; i < nb; i++) {
    const m = START_MASS + Math.floor(Math.pow(rand(), 2.2) * 700 * w.mod.botMass);
    const team = w.team ? (noPlayer ? i % 2 : i < Math.floor(D.bots / 2) - 1 ? 0 : 1) : -1;
    addFighter(w, { name: NAMES[i % NAMES.length], mass: m, team });
  }
  return w;
}

export function spikeState(s, t) {
  const p = (t + s.ph) % s.period;
  if (p < s.up) return 2; // up
  if (p > s.period - 0.6) return 1; // warning
  return 0;
}

export function effR(w, a) {
  const i = Math.floor((((a % TAU) + TAU) % TAU) / (TAU / SECTORS)) % SECTORS;
  return w.sectors[i].s === 2 ? ARENA_R - BAND : ARENA_R;
}
// Moat: the chasm ring, crossed by bridges
function bridgeOf(m, x, y) {
  for (const a of m.bridges) {
    const c = Math.cos(a), s = Math.sin(a);
    if (x * c + y * s > 0 && Math.abs(-x * s + y * c) < m.bw) return a;
  }
  return null;
}
export function inHole(w, x, y) {
  const d = Math.hypot(x, y);
  if (d < w.pit) return true;
  const m = w.moat;
  return !!m && d > m.r0 && d < m.r1 && bridgeOf(m, x, y) === null;
}
export function blocked(w, x, y, pad) {
  const d = Math.hypot(x, y);
  if (d < w.pit + pad) return true;
  if (w.moat && d > w.moat.r0 - pad && d < w.moat.r1 + pad) return true;
  for (const s of w.spikes) if (Math.hypot(s.x - x, s.y - y) < s.r + pad) return true;
  for (const q of w.pillars) if (Math.hypot(q.x - x, q.y - y) < q.r + pad) return true;
  return false;
}
export function sectorAt(w, a) {
  return w.sectors[Math.floor((((a % TAU) + TAU) % TAU) / (TAU / SECTORS)) % SECTORS];
}

function spawnOrb(w, x, y, v) {
  const rand = w.rand;
  if (x === undefined) {
    for (let k = 0; k < 8; k++) {
      const a = rand() * TAU, d = Math.sqrt(rand()) * (ARENA_R - BAND - 60);
      x = Math.cos(a) * d; y = Math.sin(a) * d;
      if (!blocked(w, x, y, 10)) break;
    }
    v = rand() < 0.06 ? 8 : rand() < 0.3 ? 3 : 1;
  }
  w.orbs.push({ x, y, v, vx: 0, vy: 0, age: 0 });
}

function pickHill(w, prev, first) {
  const rand = w.rand, R = HILL.r;
  let best = null;
  for (let k = 0; k < 60; k++) {
    const a = rand() * TAU, d = first ? rand() * 700 : Math.sqrt(rand()) * (ARENA_R - BAND - R - 80);
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    if (w.pit && d - R < w.pit + 60) continue;
    if (w.moat && !(d + R < w.moat.r0 - 30 || d - R > w.moat.r1 + 30)) continue;
    if (w.pillars.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + 40)) continue;
    best = { x, y, r: R };
    if (!prev || Math.hypot(prev.x - x, prev.y - y) > 1000) break;
  }
  return best || { x: 0, y: w.pit ? w.pit + R + 80 : 0, r: R };
}

function safeSpot(w, avoid) {
  const rand = w.rand;
  let best = null, bestScore = -1e9;
  for (let k = 0; k < 14; k++) {
    const a = rand() * TAU, d = Math.sqrt(rand()) * (ARENA_R - BAND - 200);
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    let score = 9999;
    // distance to each foe's reach, not its centre, so giants count as nearer
    for (const f of w.fighters) if (f.alive) score = Math.min(score, (Math.hypot(f.x - x, f.y - y) - fstats(f).reach) * (f.isPlayer && avoid ? 0.6 : 1));
    if (blocked(w, x, y, 60)) score = -1e8;
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  return best;
}

// Warlords rise near the middle, as far from everyone as the middle allows.
function warSpot(w) {
  const rand = w.rand;
  let best = { x: 0, y: w.pit ? w.pit + 200 : 0 }, bs = -1e9;
  for (let k = 0; k < 20; k++) {
    const a = rand() * TAU, d = Math.sqrt(rand()) * WAR.r;
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    if (blocked(w, x, y, 130)) continue;
    let sc = 9999;
    for (const f of w.fighters) if (f.alive) sc = Math.min(sc, Math.hypot(f.x - x, f.y - y));
    if (sc > bs) { bs = sc; best = { x, y }; }
  }
  return best;
}

export function addFighter(w, o) {
  const rand = w.rand;
  const f = {
    id: w.nextId++, name: o.name, isPlayer: !!o.isPlayer,
    x: 0, y: 0, vx: 0, vy: 0, kx: 0, ky: 0, face: 0, aim: 0,
    mass: o.mass || START_MASS, hp: 1, alive: true, deadT: 0,
    state: 'idle', st: 0, stunT: 0, swingDir: 1, swingId: 0, sweep: 0, hitSet: new Set(), swingMult: 1,
    parryCd: 0, rollCd: 0, riposte: 0, freeze: 0, grace: 2.0, regenDelay: 0, spikeCd: 0,
    lastHitBy: 0, lastHitT: -99, rollDx: 0, rollDy: 0, fallT: 0,
    weapon: o.weapon, outfit: o.outfit, cls: CLASSES[o.cls] || o.cls === 'warlord' ? o.cls : 'blade', team: o.team ?? -1, boss: o.cls === 'warlord', wp: 0, hill: 0, hillT: 0, kingT: 0, mKos: 0, mDeaths: 0,
    input: { mx: 0, my: 0, aim: 0, swing: false, parry: false, roll: false },
    buf: { swing: 0, parry: 0, roll: 0 },
    rs: newRoundStats(), brain: null, skill: null,
  };
  if (!f.isPlayer) {
    const D = w.D;
    const j = () => 0.75 + rand() * 0.5; // per-bot variance
    f.skill = {
      react: D.react * j(), parry: clamp(D.parry * j(), 0, 0.9), roll: D.roll * j(), aimErr: D.aimErr * j(),
      edge: clamp(D.edge * j(), 0, 1), spike: clamp(D.spike * j(), 0, 1), punish: clamp(D.punish * j(), 0, 1),
      aggr: clamp(D.aggr * j(), 0.1, 1), spacing: clamp(D.spacing * j(), 0, 1),
    };
    f.brain = { mood: rand() < 0.5 ? 'farm' : 'hunt', moodT: 3 + rand() * 6, think: rand() * 0.1, target: 0, pend: null, handled: new Map(), strafe: rand() < 0.5 ? 1 : -1, wander: rand() * TAU, mx: 0, my: 0, swingWant: 0, hox: 0, hoy: 0 };
    if (!o.cls) { const c = w.clsRand ? w.clsRand() : 0.5; f.cls = c < w.spearShare ? 'spear' : c >= 1 - (w.maulShare || 0) ? 'maul' : 'blade'; }
    if (w.cosmetics) { f.weapon = w.cosmetics.weapons[Math.floor(rand() * w.cosmetics.weapons.length)]; f.outfit = w.cosmetics.outfits[Math.floor(rand() * w.cosmetics.outfits.length)]; }
  }
  if (f.boss) {
    // a giant never rolls and rarely parries; its reads still follow the difficulty
    const D = w.D;
    f.skill = { react: D.react, parry: D.parry * 0.3, roll: 0, aimErr: D.aimErr, edge: 1, spike: 1, punish: D.punish, aggr: 1, spacing: 0 };
    f.brain.mood = 'hunt';
    const p = warSpot(w);
    placeFighter(w, f, o.mass);
    f.x = p.x; f.y = p.y; f.face = Math.atan2(-p.y, -p.x); f.aim = f.face; f.grace = 1.2;
  } else placeFighter(w, f, o.mass || START_MASS);
  w.fighters.push(f);
  return f;
}

function newRoundStats() {
  return { kos: 0, ringouts: 0, spikeKos: 0, parries: 0, dodges: 0, riposteKos: 0, orbs: 0, maxMass: START_MASS, time: 0, bestRank: 99, koTimes: [], giantKo: false, hits: 0, dmg: 0 };
}

function placeFighter(w, f, mass) {
  const p = safeSpot(w, !f.isPlayer);
  f.x = p.x; f.y = p.y; f.mass = mass;
  const S = statsFor(mass, f.cls);
  f.hp = S.maxHp; f.alive = true; f.state = 'idle'; f.st = 0; f.kx = f.ky = 0; f.grace = 2.0; f.fallT = 0;
  f.face = Math.atan2(-p.y, -p.x); f.aim = f.face; f.riposte = 0; f.freeze = 0; f.lastHitBy = 0; f.lastHitT = -99;
  f.deadT = 0; f.parryCd = 0; f.rollCd = 0; f.stunT = 0; f.vx = f.vy = 0;
}

export function respawnPlayer(w) {
  const f = w.player;
  placeFighter(w, f, START_MASS);
  f.rs = newRoundStats();
  f.buf = { swing: 0, parry: 0, roll: 0 };
  f.kills = 0;
}

const canAct = (f) => f.state === 'idle' || (f.state === 'recover' && f.st > 0.5 * fstats(f).recover);
// what the HUD chips show: can this fighter roll / parry right now?
export const rollReady = (f) => f.rollCd <= 0 && (canAct(f) || f.state === 'recover');
export const parryReady = (f) => f.parryCd <= 0 && canAct(f);

function startSwing(w, f) {
  const S = fstats(f);
  f.state = 'windup'; f.st = 0; f.swingId++; f.hitSet.clear();
  f.swingDir = -f.swingDir;
  f.swingMult = f.riposte > 0 ? 2.2 : 1;
  f.swingWind = S.windup * (f.riposte > 0 ? 0.5 : 1);
  f.riposte = 0;
  w.events.push({ type: 'windup', f });
}

function step(w, f, dt) {
  const S = fstats(f);
  if (!f.alive) return;
  f.rs.time += f.isPlayer ? dt : 0;
  if (f.freeze > 0) { f.freeze -= dt; return; }
  f.grace = Math.max(0, f.grace - dt);
  f.parryCd = Math.max(0, f.parryCd - dt);
  f.rollCd = Math.max(0, f.rollCd - dt);
  f.riposte = Math.max(0, f.riposte - dt);
  f.spikeCd = Math.max(0, f.spikeCd - dt);
  f.regenDelay -= dt;
  if (f.regenDelay < 0 && f.hp < S.maxHp && f.state !== 'fall') f.hp = Math.min(S.maxHp, f.hp + S.maxHp * 0.035 * dt);

  if (f.state === 'fall') {
    f.fallT += dt;
    f.x += f.kx * dt * 0.4; f.y += f.ky * dt * 0.4;
    if (f.fallT > 0.6) kill(w, f, 'fall');
    return;
  }

  const inp = f.input;
  // input buffering
  // a roll pressed mid-swing is held a little longer, so it fires as soon as rolling is allowed again
  for (const k of ['swing', 'parry', 'roll']) { if (inp[k]) f.buf[k] = k === 'roll' ? 0.3 : 0.15; else f.buf[k] = Math.max(0, f.buf[k] - dt); }

  f.st += dt;
  let moveMul = 1, turn = 16;
  switch (f.state) {
    case 'windup':
      moveMul = 0.5; turn = 7;
      if (f.st >= f.swingWind) { f.state = 'swing'; f.st = 0; f.sweep = 0; w.events.push({ type: 'swing', f }); }
      break;
    case 'swing': {
      moveMul = 0.3; turn = 0;
      const p0 = f.sweep, p1 = Math.min(1, f.st / S.swing);
      f.sweep = p1;
      sweepHits(w, f, S, p0, p1);
      if (f.state === 'swing' && f.st >= S.swing) { f.state = 'recover'; f.st = 0; }
      break;
    }
    case 'recover':
      moveMul = 0.6; turn = 10;
      if (f.st >= S.recover) { f.state = 'idle'; f.st = 0; }
      break;
    case 'parry':
      moveMul = 0.3; turn = f.st < PARRY_ACTIVE ? 0 : 8;
      if (f.st >= PARRY_TOTAL) { f.state = 'idle'; f.st = 0; f.parryCd = PARRY_CD; }
      break;
    case 'roll':
      moveMul = 0; turn = 0;
      if (f.st >= ROLL_T) { f.state = 'idle'; f.st = 0; f.rollCd = ROLL_CD; }
      break;
    case 'stun':
      moveMul = 0.1; turn = 0;
      if (f.st >= f.stunT) { f.state = 'idle'; f.st = 0; }
      break;
  }

  // actions
  if (canAct(f) || (f.state === 'windup' && f.buf.roll > 0) || (f.state === 'recover' && f.buf.roll > 0)) {
    if (f.buf.roll > 0 && f.rollCd <= 0 && f.state !== 'windup') {
      let dx = inp.mx, dy = inp.my; const l = Math.hypot(dx, dy);
      if (l < 0.1) { dx = Math.cos(f.face); dy = Math.sin(f.face); } else { dx /= l; dy /= l; }
      f.state = 'roll'; f.st = 0; f.rollDx = dx; f.rollDy = dy; f.buf.roll = 0;
      w.events.push({ type: 'roll', f });
    } else if (canAct(f) && f.buf.parry > 0 && f.parryCd <= 0) {
      f.state = 'parry'; f.st = 0; f.buf.parry = 0; f.face = inp.aim;
      w.events.push({ type: 'parryUp', f });
    } else if (canAct(f) && f.buf.swing > 0) {
      f.face = inp.aim; f.buf.swing = 0;
      startSwing(w, f);
    }
  }

  // facing
  if (turn > 0) {
    const d = angDiff(f.face, inp.aim);
    const mx = turn * dt;
    f.face += clamp(d, -mx, mx);
  }

  // movement
  let mx = inp.mx, my = inp.my; const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  let vx = mx * S.speed * moveMul, vy = my * S.speed * moveMul;
  if (f.state === 'roll') { const e = 1 - (f.st / ROLL_T) * 0.5; vx = f.rollDx * ROLL_SPEED * e; vy = f.rollDy * ROLL_SPEED * e; }
  if (w.ice && f.state !== 'roll') {
    // on ice you keep your momentum and only ease toward where you steer
    const k = 1 - Math.exp(-ICE.grip * dt);
    vx = f.vx + (vx - f.vx) * k; vy = f.vy + (vy - f.vy) * k;
  }
  f.vx = vx; f.vy = vy;
  if (w.gale && w.gale.state === 'blow' && !f.boss) {
    // Warlords stand firm in the wind. For everyone else, the wind drives you toward the edge but dies away at the lip: only a hit sends you over
    const c = Math.cos(w.gale.dir), sn = Math.sin(w.gale.dir);
    let g = galePush(f.mass);
    const fd = Math.hypot(f.x, f.y);
    if (fd > 1 && f.x * c + f.y * sn > 0) g *= clamp((effR(w, Math.atan2(f.y, f.x)) - fd - GALE.lee) / 220, 0, 1);
    vx += c * g; vy += sn * g;
  }
  f.x += (vx + f.kx) * dt; f.y += (vy + f.ky) * dt;
  const fr = Math.exp(-(w.ice ? ICE.kbFric : 4.5) * dt); f.kx *= fr; f.ky *= fr;

  // edge / fall
  const d = Math.hypot(f.x, f.y);
  // pillars: solid; a hard knock into one is a wall-slam
  for (const q of w.pillars) {
    const dx = f.x - q.x, dy = f.y - q.y, dd = Math.hypot(dx, dy) || 1, min = q.r + S.r;
    if (dd < min) {
      const nx = dx / dd, ny = dy / dd;
      f.x = q.x + nx * min; f.y = q.y + ny * min;
      const into = -(f.kx * nx + f.ky * ny);
      if (into > SLAM_SPEED && f.grace <= 0) {
        const dmg = 10 + S.maxHp * 0.1 * Math.min(2, into / SLAM_SPEED);
        f.hp -= dmg; f.regenDelay = 3;
        f.state = 'stun'; f.st = 0; f.stunT = 0.45;
        w.events.push({ type: 'slam', f, x: f.x - nx * S.r, y: f.y - ny * S.r, amt: dmg });
        if (f.hp <= 0) { f.kx = f.ky = 0; kill(w, f, 'slam'); return; }
      }
      if (into > 0) { f.kx += nx * into * 1.3; f.ky += ny * into * 1.3; }
    }
  }
  if (w.moat && w.diff === 'easy' && d <= effR(w, Math.atan2(f.y, f.x)) && f.state !== 'roll' && inHole(w, f.x, f.y) && Math.hypot(f.kx, f.ky) < LEDGE_CATCH) {
    // Easy: catch a stumble at the nearer lip
    const m = w.moat, inner = d < (m.r0 + m.r1) / 2, r = inner ? m.r0 - 1 : m.r1 + 1;
    f.x = (f.x / d) * r; f.y = (f.y / d) * r; f.kx = f.ky = 0;
  }
  if ((d > effR(w, Math.atan2(f.y, f.x)) || inHole(w, f.x, f.y)) && f.state !== 'roll') {
    f.state = 'fall'; f.fallT = 0;
    w.events.push({ type: 'fall', f });
    return;
  }
  // spikes
  for (const s of w.spikes) {
    const dd = Math.hypot(f.x - s.x, f.y - s.y);
    if (dd < s.r + S.r * 0.6 && spikeState(s, w.t) === 2 && f.spikeCd <= 0 && f.grace <= 0 && f.state !== 'roll') {
      const dmg = 20 + S.maxHp * 0.08;
      f.hp -= dmg; f.spikeCd = 0.75; f.regenDelay = 3;
      const nx = (f.x - s.x) / (dd || 1), ny = (f.y - s.y) / (dd || 1);
      f.kx += nx * 340; f.ky += ny * 340;
      f.state = 'stun'; f.st = 0; f.stunT = 0.22;
      w.events.push({ type: 'spike', f, x: f.x, y: f.y, amt: dmg });
      if (f.hp <= 0) { kill(w, f, 'spike'); return; }
    }
  }
}

function sweepHits(w, f, S, p0, p1) {
  const A = S.arc, start = f.face - f.swingDir * A / 2;
  for (const t of w.fighters) {
    if (t === f || !t.alive || t.state === 'fall' || f.hitSet.has(t.id) || ally(f, t)) continue;
    const dx = t.x - f.x, dy = t.y - f.y, dist = Math.hypot(dx, dy);
    const tr = fstats(t).r;
    if (dist - tr > S.reach) continue;
    const th = Math.atan2(dy, dx);
    const wdt = Math.asin(Math.min(1, tr / Math.max(dist, 1)));
    const rel = angDiff(start, th) * f.swingDir;
    if (rel >= A * p0 - wdt && rel <= A * p1 + wdt) {
      f.hitSet.add(t.id);
      resolveHit(w, f, t, S);
      if (f.state !== 'swing') return; // got parried
    }
  }
}

export function resolveHit(w, a, t, S) {
  if (t.grace > 0) return;
  if (t.state === 'roll' && t.st < ROLL_IFRAME) {
    t.rs.dodges++;
    w.events.push({ type: 'dodge', f: t, by: a });
    return;
  }
  const toA = Math.atan2(a.y - t.y, a.x - t.x);
  if (t.state === 'parry' && t.st < PARRY_ACTIVE && Math.abs(angDiff(t.face, toA)) < 1.75) {
    a.state = 'stun'; a.st = 0; a.stunT = 0.85;
    const k = 300 * clamp(Math.sqrt((t.mass + 80) / (a.mass + 80)), 0.5, 1.8);
    a.kx -= Math.cos(toA) * k; a.ky -= Math.sin(toA) * k;
    t.riposte = 1.3; t.state = 'idle'; t.st = 0; t.parryCd = 0;
    a.freeze = t.freeze = 0.09;
    t.rs.parries++;
    w.events.push({ type: 'parry', f: t, by: a, x: (a.x + t.x) / 2, y: (a.y + t.y) / 2 });
    return;
  }
  const TS = fstats(t);
  const rip = a.swingMult > 1;
  const close = S.shaft && Math.hypot(t.x - a.x, t.y - a.y) - TS.r - S.r < (S.reach - S.r) * S.zone;
  const sh = close ? (w.war ? WAR.shaft : S.shaft) : 1;
  // size gap: a bigger attacker hits harder, and a smaller one finds the gaps in a giant (GROW)
  const rel = (a.mass + 80) / (t.mass + 80);
  const gap = a.boss || t.boss ? 1 : rel >= 1 ? Math.min(GROW.edgeMax, Math.pow(rel, GROW.edge)) : Math.min(GROW.underMax, Math.pow(1 / rel, GROW.under));
  // a Warlord takes hits on the original damage curve, so Warlord mode keeps its balance however big the fighters get
  const base = t.boss ? (18 + 0.9 * Math.sqrt(a.mass)) * (CLASSES[a.cls] || CLASSES.blade).dmg : S.dmg;
  const dmg = base * a.swingMult * sh * gap * (t.boss ? S.vsBoss : 1);
  t.hp -= dmg; t.regenDelay = 3; t.lastHitBy = a.id; t.lastHitT = w.t;
  const hurt = 1 - clamp(t.hp / TS.maxHp, 0, 1); // the more hurt, the farther you fly
  a.rs.hits++; a.rs.dmg += dmg;
  const ratio = Math.sqrt((a.mass + 80) / (t.mass + 80));
  if (t.boss && w.war && !w.war.over) a.wp += dmg / WAR.per;
  // knockback: strong against small fighters; medium and large ones resist it more the bigger they are (GROW.res)
  const res = t.boss ? WARLORD.kbTaken : Math.pow((GROW.resFrom + 80) / (Math.max(t.mass, GROW.resFrom) + 80), GROW.res);
  const k = res * w.mod.kb * S.kb * sh * 480 * clamp(ratio, 0.5, 2.2) * (rip ? 1.5 : 1) * (1 + 2.6 * hurt * hurt);
  const ang = Math.atan2(t.y - a.y, t.x - a.x);
  const gk = w.gale && w.gale.state === 'blow' && !t.boss ? 1 + GALE.kb * Math.max(0, Math.cos(ang - w.gale.dir)) : 1;
  t.kx += Math.cos(ang) * k * gk; t.ky += Math.sin(ang) * k * gk;
  let stun = (rip ? 0.32 : 0.17) * clamp(ratio * ratio, 0.3, 1.3);
  const armored = stun < 0.08 && (t.state === 'windup' || t.state === 'swing');
  if (!armored && t.state !== 'roll') { t.state = 'stun'; t.st = 0; t.stunT = stun; }
  const ko = t.hp <= 0;
  a.freeze = t.freeze = (rip ? 0.09 : 0.05) + (ko ? 0.05 : 0);
  w.events.push({ type: 'hit', f: t, by: a, x: t.x - Math.cos(ang) * TS.r * 0.6, y: t.y - Math.sin(ang) * TS.r * 0.6, amt: dmg, rip, ko, armored, shaft: close });
  if (ko) kill(w, t, rip ? 'riposte' : 'blade', a);
}

function kill(w, t, cause, byF) {
  if (!t.alive) return;
  let by = byF || null;
  if (!by && t.lastHitBy && w.t - t.lastHitT < 4) by = w.fighters.find((f) => f.id === t.lastHitBy && f.alive) || null;
  if (by && ally(by, t)) by = null;
  t.alive = false; t.deadT = 0; t.state = 'dead'; t.mDeaths++;
  // Warlord mode: a knockout costs a share of your points
  let lost = 0;
  if (w.war && !w.war.over && !t.boss && t.wp > 0) { lost = t.wp * WAR.koCost; t.wp -= lost; }
  const S = fstats(t);
  if (cause !== 'fall') {
    // drop half the mass as orbs
    let left = Math.floor(t.mass * 0.5);
    const rand = w.rand;
    while (left > 0) {
      const v = Math.min(left, left > 40 ? 8 : 3);
      left -= v;
      const a = rand() * TAU, sp = 60 + rand() * 260;
      const o = { x: t.x, y: t.y, v, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0 };
      w.orbs.push(o);
    }
  }
  if (by) {
    if (t.mass >= 3 * by.mass && t.mass >= 150) by.rs.giantKo = true;
    const gain = Math.floor(10 + t.mass * (cause === 'fall' ? 0.35 : 0.2));
    if (!by.boss) {
      by.mass += gain;
      by.hp = Math.min(fstats(by).maxHp, by.hp + fstats(by).maxHp * 0.25);
    }
    by.rs.kos++; by.rs.koTimes.push(w.t); by.mKos++;
    if (cause === 'fall') {
      by.rs.ringouts++;
      if (w.pit && Math.hypot(t.x, t.y) < w.pit + 40) by.rs.pitKos = (by.rs.pitKos || 0) + 1;
      const td = Math.hypot(t.x, t.y);
      if (w.moat && td > w.moat.r0 - 40 && td < w.moat.r1 + 40) by.rs.moatKos = (by.rs.moatKos || 0) + 1;
      if (w.ice) by.rs.iceKos = (by.rs.iceKos || 0) + 1;
      if (w.gale && w.gale.state === 'blow') by.rs.galeKos = (by.rs.galeKos || 0) + 1;
    }
    if (by.cls === 'spear') by.rs.spearKos = (by.rs.spearKos || 0) + 1;
    if (by.cls === 'maul' && cause === 'fall') by.rs.maulRingouts = (by.rs.maulRingouts || 0) + 1;
    if (cause === 'spike') by.rs.spikeKos++;
    if (cause === 'slam') by.rs.slamKos = (by.rs.slamKos || 0) + 1;
    if (cause === 'riposte') by.rs.riposteKos++;
    if (t.boss) { by.rs.warFells = (by.rs.warFells || 0) + 1; if (w.war && !w.war.over) by.wp += WAR.fell; }
    by.rs.maxMass = Math.max(by.rs.maxMass, by.mass);
  }
  if (w.team && !w.team.over && t.team >= 0) {
    // every knockout scores for the other side, ring-outs off the crumbling edge included
    const side = 1 - t.team;
    w.team.score[side]++;
    if (w.team.score[side] >= w.team.target) { w.team.over = true; w.team.winner = side; w.events.push({ type: 'teamEnd' }); }
  }
  if (t.boss && w.war) { w.war.felled++; w.war.boss = 0; w.war.nextT = WAR.gap; w.events.push({ type: 'warDown', f: t, by, wave: w.war.wave }); }
  w.events.push({ type: 'ko', f: t, by, cause, x: t.x, y: t.y, mass: t.mass, r: S.r, lost });
}

// --- Bot brain ---------------------------------------------------------
function botThink(w, f, dt) {
  const b = f.brain, sk = f.skill, inp = f.input, rand = w.rand;
  inp.swing = inp.parry = inp.roll = false;
  if (!f.alive) return;
  const S = fstats(f);

  // pending reaction (defence)
  if (b.pend) {
    b.pend.t -= dt;
    if (b.pend.t <= 0) {
      const act = b.pend.act; b.pend = null;
      if (act === 'parry') { inp.parry = true; inp.aim = b.pend_aim ?? inp.aim; }
      else if (act === 'roll') { inp.roll = true; b.rollHold = 0.1; }
      else if (act === 'back') { b.backT = 0.35; }
    }
  }
  b.backT = Math.max(0, (b.backT || 0) - dt);

  b.think -= dt;
  if (b.think > 0) { applyAvoid(w, f, S); return; }
  b.think = 0.08 + rand() * 0.05;

  // perceive threats: enemies winding up at me
  let threatened = null;
  for (const e of w.fighters) {
    if (e === f || !e.alive || e.state !== 'windup' || ally(e, f)) continue;
    const ES = fstats(e);
    const dx = f.x - e.x, dy = f.y - e.y, dist = Math.hypot(dx, dy);
    if (dist - S.r > ES.reach + 30) continue;
    if (Math.abs(angDiff(e.face, Math.atan2(dy, dx))) > 1.5) continue;
    if (b.handled.get(e.id) === e.swingId) continue;
    b.handled.set(e.id, e.swingId);
    threatened = e;
    const remain = e.swingWind - e.st; // honest: uses time already visible as the wind-up animation
    const delay = sk.react * (0.7 + rand() * 0.6);
    const r = rand();
    const away = Math.atan2(dy, dx);
    // a giant's swing is slow and easy to read: parry it far more often
    const pc = e.mass > f.mass * GANG.readRatio && !e.boss ? Math.min(GANG.readMax, sk.parry * GANG.read + 0.1) : sk.parry;
    if (r < pc && f.parryCd <= 0) {
      // aim for the parry window; reaction delay makes it hit or miss naturally
      const wantStart = Math.max(delay, remain + 0.03 - PARRY_ACTIVE * 0.5);
      b.pend = { t: wantStart, act: 'parry' }; b.pend_aim = Math.atan2(-dy, -dx);
    } else if (r < pc + sk.roll && f.rollCd <= 0) {
      const side = rand() < 0.5 ? 1 : -1;
      b.rx = Math.cos(away + side * 0.9); b.ry = Math.sin(away + side * 0.9);
      b.pend = { t: Math.max(delay, remain - 0.12), act: 'roll' };
    } else if (rand() < sk.spacing) {
      b.pend = { t: delay, act: 'back' };
    }
    break;
  }

  // mood: farm orbs or hunt foes
  b.moodT -= 0.1;
  if (b.moodT <= 0) {
    b.mood = w.koth && rand() < w.D.hill ? 'hill' : w.war && w.war.boss && rand() < w.D.war ? 'war' : rand() < 0.1 + sk.aggr * 0.6 ? 'hunt' : 'farm'; b.moodT = 4 + rand() * 7;
    b.hox = (rand() - 0.5) * HILL.r; b.hoy = (rand() - 0.5) * HILL.r;
  }
  if (w.koth && b.mood === 'hill' && w.koth.over) b.mood = 'hunt';
  if (b.mood === 'war' && !(w.war && w.war.boss)) b.mood = 'farm';
  if (f.boss) b.mood = 'hunt';
  // skilled bots head for the next hill as soon as it is announced
  const hc = w.koth ? (w.koth.next && sk.edge > 0.8 ? w.koth.next : w.koth.hill) : null;
  const toHill = hc ? Math.hypot(hc.x - f.x, hc.y - f.y) : 0;
  const range = f.boss ? 900 : b.mood === 'war' ? 1600 : b.mood === 'hunt' ? 520 : b.mood === 'hill' ? (toHill < hc.r + 300 ? 600 : 140 + S.reach) : 150 + S.reach;
  // team play: skilled bots coordinate more often (decisions only, never stats)
  const coord = !!w.team && w.team.coord[f.team] && rand() < 0.35 + sk.spacing * 0.6;
  // choose target
  let tgt = null, best = -1e9;
  for (const e of w.fighters) {
    if (e === f || !e.alive || e.state === 'fall' || e.grace > 0 || ally(e, f)) continue;
    const dist = Math.hypot(e.x - f.x, e.y - f.y);
    if (dist > range && !(e.lastHitBy === f.id && w.t - e.lastHitT < 2) && !(f.lastHitBy === e.id && w.t - f.lastHitT < 3 && dist < 450)) continue;
    const ratio = e.mass / f.mass;
    let sc = -dist;
    sc += (1 - e.hp / fstats(e).maxHp) * 200;
    if (b.mood === 'war' && e.boss) sc += 1200;
    else if (e.id === w.bigId && !w.team) sc += GANG.bounty * sk.aggr + (e.state === 'recover' || e.state === 'stun' ? GANG.punish * sk.punish : 0); // gang up on the giant, above all while it recovers
    else if (ratio > 2.5) sc -= 400 * (1 - sk.aggr);
    if (ratio < 0.15 && dist > S.reach + 60) sc -= 500; // giants don't chase specks across the map
    if (e.grace > 0 || e.rs.time < 0) sc -= 300;
    if (e.id === b.target) sc += 120;
    if (coord && w.team.focus !== false) {
      // focus: pile onto foes a teammate is already hurting, the more wounded the better
      const hurt = 1 - e.hp / fstats(e).maxHp;
      const mateHit = e.lastHitBy && w.t - e.lastHitT < 1.5 && w.fighters.some((m) => m.id === e.lastHitBy && ally(m, f));
      if (dist < S.reach + 260) sc += (mateHit ? 140 : 0) + hurt * 160 * sk.aggr; // only foes already close: no chasing
    }
    if (b.mood === 'hill') { const eh = Math.hypot(e.x - hc.x, e.y - hc.y); if (eh < hc.r + 60) sc += 250; else if (toHill < hc.r + 300) sc -= 300; }
    if (w.moat && ((Math.hypot(e.x, e.y) < w.moat.r0) !== (Math.hypot(f.x, f.y) < w.moat.r0)) && dist > 300) sc -= 400;
    if (sc > best) { best = sc; tgt = e; }
  }
  const lowHp = f.hp < S.maxHp * 0.3;
  if (tgt && lowHp && !f.boss && tgt.mass > f.mass * 0.7 && rand() > sk.aggr * 0.5) tgt = null; // retreat
  // regroup: outnumbered nearby, fall back toward the nearest teammates unless the foe is open to a punish
  let regroup = null;
  if (coord && w.team.regroup !== false && sk.spacing >= 0.6) { // only bots that defend well can afford to back off
    let mates = 1, foes = 0, cx = 0, cy = 0, cn = 0;
    for (const e of w.fighters) {
      if (e === f || !e.alive || e.state === 'fall') continue;
      const d = Math.hypot(e.x - f.x, e.y - f.y);
      if (ally(e, f)) { if (d < 450) mates++; else if (d < 1100) { cx += e.x; cy += e.y; cn++; } }
      else if (d < 450 && e.mass > f.mass * 0.4) foes++;
    }
    if (foes > mates && cn > 0) {
      const punishable = tgt && (tgt.state === 'recover' || tgt.state === 'stun');
      if (!punishable) { regroup = [cx / cn, cy / cn]; tgt = null; }
    }
  }
  b.target = tgt ? tgt.id : 0;

  let gx = 0, gy = 0;
  if (regroup) {
    const [tx, ty] = via(w, f, regroup[0], regroup[1]);
    gx = tx - f.x; gy = ty - f.y; const l = Math.hypot(gx, gy) || 1; gx /= l; gy /= l;
    inp.aim = Math.atan2(gy, gx);
    b.mx = gx; b.my = gy; applyAvoid(w, f, S); return;
  }
  if (tgt) {
    const TS = fstats(tgt);
    const dx = tgt.x - f.x, dy = tgt.y - f.y, dist = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    inp.aim = ang + (rand() - 0.5) * sk.aimErr * 2;
    if (f.state === 'parry' || b.pend?.act === 'parry') inp.aim = ang;
    const outranged = TS.reach > S.reach + 8;
    const punishable = tgt.state === 'recover' || tgt.state === 'stun' || (tgt.state === 'swing' && tgt.sweep > 0.6);
    const spear = S.shaft > 0, shaftZone = (S.reach - S.r) * S.zone + TS.r + S.r, inShaft = spear && dist < shaftZone;
    let want = spear ? S.reach * 0.85 + TS.r * 0.3 : S.reach * 0.8 + TS.r * 0.5;
    if (outranged && !punishable && rand() < sk.spacing) {
      // vs a spear already inside its shaft: stay close; otherwise wait outside their reach
      const hug = TS.shaft && dist < (TS.reach - TS.r) * TS.zone + S.r + TS.r;
      want = hug ? S.r + TS.r + 12 : TS.reach + S.r + 35;
    }
    if (punishable && rand() < sk.punish) want = S.reach * 0.6;
    // edge pressure: skilled bots get on the inward side of a foe near the edge
    const td = Math.hypot(tgt.x, tgt.y) || 1;
    const edgeGap = effR(w, Math.atan2(tgt.y, tgt.x)) - td;
    let px = tgt.x - (dx / dist) * want, py = tgt.y - (dy / dist) * want;
    if (edgeGap < 420 && rand() < 0.3 + sk.edge * 0.6) {
      const k = clamp(1 - edgeGap / 420, 0, 1);
      const ix = tgt.x - (tgt.x / td) * want, iy = tgt.y - (tgt.y / td) * want;
      px = px + (ix - px) * k; py = py + (iy - py) * k;
    }
    if (w.moat && rand() < sk.edge * 0.8) {
      // moat: stand on the far side of the chasm's lip so hits drive them in
      const m = w.moat, inner = td < m.r0, gap = inner ? m.r0 - td : td - m.r1;
      if (gap > 0 && gap < 300 && bridgeOf(m, tgt.x, tgt.y) === null) {
        const k = clamp(1 - gap / 300, 0, 1), sgn = inner ? -1 : 1;
        const ox = tgt.x + sgn * (tgt.x / td) * want, oy = tgt.y + sgn * (tgt.y / td) * want;
        px = px + (ox - px) * k; py = py + (oy - py) * k;
      }
    }
    if (w.pit && td - w.pit < 360 && rand() < 0.3 + sk.edge * 0.6) {
      // pit: get on the outer side so hits drive them inward
      const k = clamp(1 - (td - w.pit) / 360, 0, 1);
      const ox = tgt.x + (tgt.x / td) * want, oy = tgt.y + (tgt.y / td) * want;
      px = px + (ox - px) * k; py = py + (oy - py) * k;
    }
    for (const q of w.pillars) {
      // pin foes against pillars: stand on the far side from the pillar
      const qd = Math.hypot(tgt.x - q.x, tgt.y - q.y);
      if (qd < q.r + TS.r + 140 && rand() < sk.edge * 0.7) {
        const k = clamp(1 - (qd - q.r - TS.r) / 140, 0, 1);
        const ox = tgt.x + ((tgt.x - q.x) / qd) * want, oy = tgt.y + ((tgt.y - q.y) / qd) * want;
        px = px + (ox - px) * k; py = py + (oy - py) * k;
      }
    }
    [px, py] = via(w, f, px, py);
    const ex = px - f.x, ey = py - f.y, el = Math.hypot(ex, ey) || 1;
    const err = dist - want;
    gx = (ex / el) * clamp(el / 60, 0, 1);
    gy = (ey / el) * clamp(el / 60, 0, 1);
    // strafe
    if (Math.abs(err) < 70) { gx += (-dy / dist) * 0.6 * b.strafe; gy += (dx / dist) * 0.6 * b.strafe; }
    if (rand() < 0.02) b.strafe *= -1;
    const inRange = dist - TS.r < S.reach * 0.95;
    if (inRange && canAct(f) && !threatened) {
      let p = punishable ? 0.3 + sk.punish * 0.6 : 0.06 + sk.aggr * 0.16;
      if (inShaft && !punishable && rand() < sk.spacing) p *= 0.3; // a skilled spear backs off to the tip instead of poking with the shaft
      if (rand() < p) inp.swing = true;
    }
    // riposte: swing straight away
    if (f.riposte > 0 && inRange) inp.swing = true;
    // gap closer
    if (!inRange && punishable && dist < S.reach + 160 && f.rollCd <= 0 && rand() < sk.roll * sk.punish) {
      inp.roll = true;
    }
  } else if (b.mood === 'hill') {
    const [tx, ty] = via(w, f, hc.x + b.hox, hc.y + b.hoy);
    gx = tx - f.x; gy = ty - f.y; const l = Math.hypot(gx, gy) || 1;
    gx = (gx / l) * clamp(l / 80, 0, 1); gy = (gy / l) * clamp(l / 80, 0, 1); inp.aim = Math.atan2(gy, gx);
    if (l < 60) { b.hox = (rand() - 0.5) * HILL.r; b.hoy = (rand() - 0.5) * HILL.r; }
  } else {
    // seek orbs
    let ob = null, bd = 1e12;
    const mySide = w.moat ? Math.hypot(f.x, f.y) < (w.moat.r0 + w.moat.r1) / 2 : true;
    for (let i = 0; i < w.orbs.length; i += 1) {
      const o = w.orbs[i];
      let d2 = (o.x - f.x) ** 2 + (o.y - f.y) ** 2 - o.v * 6000;
      if (w.moat && (Math.hypot(o.x, o.y) < (w.moat.r0 + w.moat.r1) / 2) !== mySide) d2 += 250000;
      if (d2 < bd) { bd = d2; ob = o; }
    }
    if (ob) { const [tx, ty] = via(w, f, ob.x, ob.y); gx = tx - f.x; gy = ty - f.y; const l = Math.hypot(gx, gy) || 1; gx /= l; gy /= l; inp.aim = Math.atan2(gy, gx); }
    else { b.wander += (rand() - 0.5) * 0.6; gx = Math.cos(b.wander); gy = Math.sin(b.wander); }
  }
  if (b.backT > 0 && threatened == null) {
    const e = w.fighters.find((x) => x.id === b.target);
    if (e) { const dx = f.x - e.x, dy = f.y - e.y, l = Math.hypot(dx, dy) || 1; gx = dx / l; gy = dy / l; }
  }
  b.mx = gx; b.my = gy;
  applyAvoid(w, f, S);
}

// Route across the moat by the best bridge; elsewhere head straight there.
function via(w, f, tx, ty) {
  const m = w.moat; if (!m) return [tx, ty];
  const fd = Math.hypot(f.x, f.y), mid = (m.r0 + m.r1) / 2;
  const fs = fd < m.r0 ? 0 : fd > m.r1 ? 1 : 2, ts = Math.hypot(tx, ty) < mid ? 0 : 1;
  if (fs === ts) return [tx, ty];
  if (fs === 2) {
    // on a bridge: walk off along it toward the target's side
    let a = Math.atan2(f.y, f.x), bd = 9;
    for (const q of m.bridges) { const dd = Math.abs(angDiff(q, Math.atan2(f.y, f.x))); if (dd < bd) { bd = dd; a = q; } }
    const r = ts === 0 ? m.r0 - 90 : m.r1 + 90;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }
  let best = m.bridges[0], bc = 1e12;
  for (const a of m.bridges) {
    const bx = Math.cos(a) * mid, by = Math.sin(a) * mid;
    const c = Math.hypot(bx - f.x, by - f.y) + Math.hypot(tx - bx, ty - by);
    if (c < bc) { bc = c; best = a; }
  }
  const c = Math.cos(best), s = Math.sin(best);
  const lat = -f.x * s + f.y * c, along = f.x * c + f.y * s;
  const nearR = fs === 0 ? m.r0 - 60 : m.r1 + 60, farR = fs === 0 ? m.r1 + 90 : m.r0 - 90;
  if (Math.abs(lat) < m.bw * 0.55 && Math.abs(along - nearR) < 80) return [c * farR, s * farR];
  return [c * nearR, s * nearR];
}

const rand01 = (w) => w.rand();
function applyAvoid(w, f, S) {
  const b = f.brain, sk = f.skill, inp = f.input;
  let gx = b.mx, gy = b.my;
  if (b.backT > 0) {
    const e = w.fighters.find((x) => x.id === b.target);
    if (e && e.alive) { const dx = f.x - e.x, dy = f.y - e.y, l = Math.hypot(dx, dy) || 1; gx = dx / l; gy = dy / l; }
  }
  // edges
  const d = Math.hypot(f.x, f.y), a = Math.atan2(f.y, f.x);
  const sec = sectorAt(w, a);
  let er = effR(w, a);
  if (sec.s === 1 && sk.edge > 0.3) er = ARENA_R - BAND;
  const margin = (60 + 200 * sk.edge) * (w.ice ? ICE.edge : 1);
  if (d > er - margin) {
    const push = clamp((d - (er - margin)) / margin, 0, 1) * (0.6 + sk.edge * 2.4);
    gx -= (f.x / d) * push; gy -= (f.y / d) * push;
  }
  // gale: skilled bots lean into the wind when the downwind edge is close
  if (w.gale && w.gale.state !== 'calm' && rand01(w) < 0.25 + sk.edge * 0.75) {
    const c = Math.cos(w.gale.dir), s = Math.sin(w.gale.dir);
    const look = 250 + 450 * sk.edge;
    const ax = f.x + c * look, ay = f.y + s * look;
    if (Math.hypot(ax, ay) > effR(w, Math.atan2(ay, ax)) - 60) {
      const k = w.gale.state === 'blow' ? 1.2 : 0.7;
      gx -= c * k * (0.5 + sk.edge); gy -= s * k * (0.5 + sk.edge);
    }
  }
  // pit
  if (w.pit && d < w.pit + margin) {
    const push = clamp((w.pit + margin - d) / margin, 0, 1) * (0.6 + sk.edge * 2.4);
    gx += (f.x / (d || 1)) * push; gy += (f.y / (d || 1)) * push;
  }
  // moat: keep off the lip unless lined up with a bridge; on a bridge, keep to its middle
  if (w.moat) {
    const m = w.moat;
    if (d > m.r0 - margin && d < m.r1 + margin) {
      let q = m.bridges[0], bd = 9;
      for (const bq of m.bridges) { const dd = Math.abs(angDiff(bq, a)); if (dd < bd) { bd = dd; q = bq; } }
      const c = Math.cos(q), s = Math.sin(q), lat = -f.x * s + f.y * c;
      if (Math.abs(lat) < m.bw * 0.8) {
        const k = clamp(Math.abs(lat) / m.bw, 0, 1) * (0.4 + sk.edge * 2.2) * Math.sign(lat);
        gx += s * k; gy -= c * k;
      } else {
        const inner = d < (m.r0 + m.r1) / 2;
        const gap = inner ? m.r0 - d : d - m.r1;
        const push = clamp((margin - gap) / margin, 0, 1.5) * (0.6 + sk.edge * 2.4);
        const sg = inner ? -1 : 1;
        gx += sg * (f.x / d) * push; gy += sg * (f.y / d) * push;
      }
    }
  }
  // pillars: slide around
  for (const q of w.pillars) {
    const dx = f.x - q.x, dy = f.y - q.y, dd = Math.hypot(dx, dy) || 1;
    if (dd < q.r + S.r + 50) { const push = (1 - (dd - q.r - S.r) / 50) * 0.9; gx += (dx / dd) * push - (dy / dd) * 0.5 * push; gy += (dy / dd) * push + (dx / dd) * 0.5 * push; }
  }
  // spikes
  for (const s of w.spikes) {
    const dx = f.x - s.x, dy = f.y - s.y, dd = Math.hypot(dx, dy);
    const st = spikeState(s, w.t);
    if (dd < s.r + S.r + 70 && (st === 2 || (st === 1 && sk.spike > 0.5) || sk.spike > 0.85)) {
      const push = (1 - (dd - s.r) / (S.r + 70)) * (0.5 + sk.spike * 1.8);
      gx += (dx / (dd || 1)) * push; gy += (dy / (dd || 1)) * push;
    }
  }
  inp.mx = gx; inp.my = gy;
  if (b.rollHold > 0) { b.rollHold -= DT; inp.mx = b.rx; inp.my = b.ry; }
}

// --- World step --------------------------------------------------------
export function stepWorld(w, dt = DT) {
  w.t += dt;
  // the biggest fighter draws a crowd: bots gang up on a runaway giant
  let big = null;
  for (const f of w.fighters) if (f.alive && !f.boss && (!big || f.mass > big.mass)) big = f;
  w.bigId = big && big.mass >= GANG.min ? big.id : 0;
  // collapses
  w.collapseT -= dt;
  const active = w.sectors.filter((s) => s.s !== 0).length;
  if (w.collapseT <= 0) {
    const [lo, hi] = w.D.collapse;
    w.collapseT = (lo + w.rand() * (hi - lo)) * w.mod.collapse;
    if (active < 5) {
      const solid = w.sectors.map((s, i) => (s.s === 0 ? i : -1)).filter((i) => i >= 0);
      const i = solid[Math.floor(w.rand() * solid.length)];
      w.sectors[i].s = 1; w.sectors[i].t = 3;
      w.events.push({ type: 'crack', i });
    }
  }
  for (let i = 0; i < SECTORS; i++) {
    const s = w.sectors[i];
    if (s.s === 0) continue;
    s.t -= dt;
    if (s.t <= 0) {
      if (s.s === 1) { s.s = 2; s.t = 16; w.events.push({ type: 'collapse', i }); }
      else { s.s = 0; w.events.push({ type: 'restore', i }); }
    }
  }

  if (w.gale) stepGale(w, dt);
  for (const f of w.fighters) if (f.brain) botThink(w, f, dt);
  for (const f of w.fighters) step(w, f, dt);

  // body separation
  const F = w.fighters;
  for (let i = 0; i < F.length; i++) {
    const a = F[i]; if (!a.alive || a.state === 'fall') continue;
    const ar = fstats(a).r;
    for (let j = i + 1; j < F.length; j++) {
      const c = F[j]; if (!c.alive || c.state === 'fall') continue;
      const dx = c.x - a.x, dy = c.y - a.y;
      const cr = fstats(c).r, min = ar + cr;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2), o = (min - d) / d;
        const wa = c.mass / (a.mass + c.mass), wc = 1 - wa;
        a.x -= dx * o * wa * 0.5; a.y -= dy * o * wa * 0.5;
        c.x += dx * o * wc * 0.5; c.y += dy * o * wc * 0.5;
      }
    }
  }

  // orbs: drift, collect
  const grid = new Map();
  for (const f of F) {
    if (!f.alive || f.state === 'fall') continue;
    const k = ((f.x / 200) | 0) * 1000 + ((f.y / 200) | 0);
    (grid.get(k) || grid.set(k, []).get(k)).push(f);
  }
  const orbs = w.orbs;
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    o.age += dt;
    if (o.vx || o.vy) {
      o.x += o.vx * dt; o.y += o.vy * dt;
      const fr = Math.exp(-4 * dt); o.vx *= fr; o.vy *= fr;
      if (Math.abs(o.vx) + Math.abs(o.vy) < 4) o.vx = o.vy = 0;
      const od = Math.hypot(o.x, o.y);
      if (od > effR(w, Math.atan2(o.y, o.x)) || inHole(w, o.x, o.y)) { orbs.splice(i, 1); continue; }
    }
    if (o.age < 0.25) continue;
    const cx = (o.x / 200) | 0, cy = (o.y / 200) | 0;
    let taken = false;
    for (let gx = cx - 1; gx <= cx + 1 && !taken; gx++) for (let gy = cy - 1; gy <= cy + 1 && !taken; gy++) {
      const cell = grid.get(gx * 1000 + gy); if (!cell) continue;
      for (const f of cell) {
        if (f.boss) continue;
        const r = fstats(f).r + 10;
        if ((f.x - o.x) ** 2 + (f.y - o.y) ** 2 < r * r) {
          f.mass += o.v; f.rs.orbs++; f.rs.maxMass = Math.max(f.rs.maxMass, f.mass);
          if (f.isPlayer) w.events.push({ type: 'orb', f, v: o.v });
          taken = true; break;
        }
      }
    }
    if (taken) orbs.splice(i, 1);
  }
  // orbs sitting in a collapsed band fall away
  if (((w.t * 60) | 0) % 30 === 0) {
    for (let i = orbs.length - 1; i >= 0; i--) { const o = orbs[i]; if (Math.hypot(o.x, o.y) > effR(w, Math.atan2(o.y, o.x))) orbs.splice(i, 1); }
  }
  const target = Math.round(w.D.orbs * w.mod.orbs);
  let n = 0;
  while (orbs.length < target && n < 4) { spawnOrb(w); n++; }

  // hp scaling as mass changes: keep hp fraction sensible
  for (const f of F) {
    if (!f.alive) {
      if (f.boss) { f.deadT += dt; continue; }
      if (!f.isPlayer) { f.deadT += dt; if (f.deadT > 2.5) placeFighter(w, f, START_MASS + Math.floor(Math.pow(w.rand(), 2) * 120)); }
      continue;
    }
    const S = fstats(f);
    if (f.hp > S.maxHp) f.hp = S.maxHp;
    // slow mass decay for the very large keeps the leaderboard moving
    if (f.mass > 600 && !f.boss) f.mass -= f.mass * 0.0025 * dt;
  }
  if (w.koth) stepHill(w, dt);
  if (w.war) stepWar(w, dt);
  if (w.team && !w.team.over && w.t >= TEAM.dur) {
    const [a, b] = w.team.score;
    w.team.over = true; w.team.winner = a > b ? 0 : b > a ? 1 : -1;
    w.events.push({ type: 'teamEnd' });
  }
  // player's best rank
  if (w.player && w.player.alive) {
    const p = w.player;
    let rank = 1;
    for (const f of F) if (f.alive && f !== p && f.mass > p.mass) rank++;
    p.rs.bestRank = Math.min(p.rs.bestRank, rank);
    p.rs.maxMass = Math.max(p.rs.maxMass, p.mass);
  }
}

function stepGale(w, dt) {
  const g = w.gale;
  g.t -= dt;
  if (g.t > 0) return;
  if (g.state === 'calm') {
    // the next gust turns at least 60° from the last, so the safe side changes
    g.dir += (w.rand() < 0.5 ? 1 : -1) * (Math.PI / 3 + w.rand() * Math.PI * 2 / 3);
    g.state = 'warn'; g.t = GALE.warn; w.events.push({ type: 'galeWarn', dir: g.dir });
  } else if (g.state === 'warn') { g.state = 'blow'; g.t = GALE.blow; w.events.push({ type: 'gale', dir: g.dir }); }
  else { g.state = 'calm'; const [lo, hi] = GALE.calm; g.t = lo + w.rand() * (hi - lo); }
}

function stepWar(w, dt) {
  const k = w.war;
  // fallen Warlords leave the field once their knockout has played out
  for (let i = w.fighters.length - 1; i >= 0; i--) { const f = w.fighters[i]; if (f.boss && !f.alive && f.deadT > 1.5) w.fighters.splice(i, 1); }
  if (k.over) return;
  if (w.t >= WAR.dur) { k.over = true; w.events.push({ type: 'warEnd' }); return; }
  if (k.boss) return;
  k.nextT -= dt;
  if (k.nextT <= 3 && !k.warned) { k.warned = true; w.events.push({ type: 'warWarn', wave: k.wave + 1 }); }
  if (k.nextT > 0) return;
  k.wave++; k.warned = false;
  const f = addFighter(w, { name: `Warlord ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][k.wave - 1] || k.wave}`, cls: 'warlord', mass: WAR.mass + WAR.step * (k.wave - 1) });
  k.boss = f.id;
  w.events.push({ type: 'warRise', f, wave: k.wave });
}

function stepHill(w, dt) {
  const k = w.koth;
  if (k.over) return;
  if (w.t >= HILL.dur) { k.over = true; k.king = 0; w.events.push({ type: 'hillEnd' }); return; }
  k.moveT -= dt;
  if (k.moveT <= HILL.warn && !k.next) { k.next = pickHill(w, k.hill); w.events.push({ type: 'hillWarn' }); }
  if (k.moveT <= 0) { k.hill = k.next; k.next = null; k.moveT = HILL.move; w.events.push({ type: 'hillMove' }); }
  const h = k.hill, inside = [];
  for (const f of w.fighters) if (f.alive && f.state !== 'fall' && Math.hypot(f.x - h.x, f.y - h.y) < h.r) inside.push(f);
  const rate = inside.length === 1 ? HILL.alone : HILL.shared;
  for (const f of inside) { f.hill += rate * dt; f.hillT += dt; if (inside.length === 1) f.kingT += dt; }
  const king = inside.length === 1 ? inside[0].id : 0;
  if (king && king !== k.king) w.events.push({ type: 'king', f: inside[0] });
  k.king = king; k.count = inside.length;
}

export function leaderboard(w, n = 8) {
  if (w.koth) return w.fighters.slice().sort((a, b) => b.hill - a.hill || b.mass - a.mass).slice(0, n);
  if (w.war) return w.fighters.filter((f) => !f.boss).sort((a, b) => b.wp - a.wp || b.mass - a.mass).slice(0, n);
  return w.fighters.filter((f) => f.alive).sort((a, b) => b.mass - a.mass).slice(0, n);
}
