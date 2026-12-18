import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, statsFor, respawnPlayer, DIFFS, PARRY_ACTIVE, ROLL_IFRAME, galePush, dailySpec, CLASSES, WAR, WARLORD, leaderboard, addFighter, resolveHit, fstats, GROW } from '../src/game.js';
import { ACHIEVEMENTS, WEAPONS, OUTFITS } from '../src/data.js';

const lone = (diff = 'normal') => {
  const w = createWorld({ diff, seed: 3 });
  // keep only player + one bot, park them in the middle
  w.fighters = w.fighters.slice(0, 2);
  const [p, b] = w.fighters;
  p.x = 0; p.y = 0; b.x = 60; b.y = 0; p.grace = b.grace = 0; b.mass = p.mass = 10; b.cls = p.cls = 'blade'; b.hp = p.hp = statsFor(10).maxHp;
  b.brain = null; b.input = { mx: 0, my: 0, aim: Math.PI, swing: false, parry: false, roll: false };
  w.spikes = []; w.orbs = []; w.D = { ...w.D, orbs: 0 };
  return { w, p, b };
};

test('bot counts match difficulty', () => {
  for (const [d, D] of Object.entries(DIFFS)) assert.equal(createWorld({ diff: d, seed: 1 }).fighters.length, D.bots + 1);
});

test('growth gives reach and health but slower swings', () => {
  const a = statsFor(10), b = statsFor(1000);
  assert.ok(b.reach > a.reach && b.maxHp > a.maxHp && b.windup > a.windup && b.speed < a.speed);
});

test('a swing lands after its wind-up and damages', () => {
  const { w, p, b } = lone();
  p.input.aim = 0; p.input.swing = true;
  const hp0 = b.hp;
  for (let i = 0; i < 40; i++) { stepWorld(w); p.input.swing = false; }
  assert.ok(b.hp < hp0, 'bot took damage');
});

test('a timed parry staggers the attacker and grants a riposte', () => {
  const { w, p, b } = lone();
  b.input.swing = true; b.input.aim = Math.PI;
  p.input.aim = 0;
  const wind = statsFor(10).windup;
  let parried = false;
  for (let i = 0; i < 60; i++) {
    const t = i / 60;
    p.input.parry = t > wind - PARRY_ACTIVE * 0.5 && t < wind;
    stepWorld(w); b.input.swing = false;
    if (w.events.some((e) => e.type === 'parry')) parried = true;
    w.events.length = 0;
  }
  assert.ok(parried);
  assert.equal(p.rs.parries, 1);
});

test('rolling through a swing dodges it', () => {
  const { w, p, b } = lone();
  b.input.swing = true;
  const hp0 = p.hp;
  const wind = statsFor(10).windup;
  for (let i = 0; i < 60; i++) {
    p.input.roll = Math.abs(i / 60 - (wind - 0.02)) < 0.01; p.input.mx = 1;
    stepWorld(w); b.input.swing = false;
  }
  assert.equal(p.hp, hp0);
  assert.ok(p.rs.dodges >= 1);
});

test('stepping past the edge is a fall, and a knockout follows', () => {
  const w = createWorld({ diff: 'easy', seed: 9 });
  const p = w.player; p.x = 1895; p.y = 0; p.input.mx = 1; p.grace = 0;
  let ko = null;
  for (let i = 0; i < 90 && !ko; i++) { stepWorld(w); ko = w.events.find((e) => e.type === 'ko' && e.f === p); }
  assert.ok(ko); assert.equal(ko.cause, 'fall');
  respawnPlayer(w); assert.ok(p.alive); assert.equal(p.mass, 10);
});

test('full rounds run with no NaNs and bots trade knockouts', () => {
  for (const d of Object.keys(DIFFS)) {
    const w = createWorld({ diff: d, seed: 5, noPlayer: true });
    let kos = 0;
    for (let i = 0; i < 60 * 60; i++) { stepWorld(w); kos += w.events.filter((e) => e.type === 'ko').length; w.events.length = 0; }
    assert.ok(kos > 5, d + ' kos ' + kos);
    for (const f of w.fighters) assert.ok(Number.isFinite(f.x) && Number.isFinite(f.mass) && Number.isFinite(f.hp));
  }
});

test('every cosmetic unlock points at a real achievement; 15+ achievements', () => {
  const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
  assert.ok(ids.size >= 15);
  for (const it of [...Object.values(WEAPONS), ...Object.values(OUTFITS)]) if (it.ach) assert.ok(ids.has(it.ach), it.name);
});

test('Hollow: walking into the central pit is a fall', () => {
  const w = createWorld({ layout: 'hollow', diff: 'easy', seed: 4 });
  const p = w.player; p.x = 430; p.y = 0; p.input.mx = -1; p.grace = 0;
  let ko = null;
  for (let i = 0; i < 90 && !ko; i++) { stepWorld(w); ko = w.events.find((e) => e.type === 'ko' && e.f === p); }
  assert.ok(ko); assert.equal(ko.cause, 'fall');
});

test('Pillars: solid, and a hard knock into one is a wall-slam', () => {
  const w = createWorld({ layout: 'pillars', diff: 'easy', seed: 4 });
  assert.ok(w.pillars.length >= 8);
  const q = w.pillars[0], p = w.player;
  w.fighters = [p]; p.grace = 0;
  p.x = q.x + q.r + 60; p.y = q.y; p.kx = -900; p.ky = 0;
  let slam = false;
  for (let i = 0; i < 30; i++) { stepWorld(w); if (w.events.some((e) => e.type === 'slam')) slam = true; w.events.length = 0; }
  assert.ok(slam);
  assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= q.r + statsFor(p.mass).r - 0.5);
});

test('unknown layout falls back to classic (old saves)', () => {
  assert.equal(createWorld({ layout: undefined, seed: 1 }).layout, 'classic');
  assert.equal(createWorld({ layout: 'nope', seed: 1 }).layout, 'classic');
});

test('daily spec is stable for a date and twists change the rules', async () => {
  const { TWISTS } = await import('../src/game.js');
  const a = dailySpec(new Date(2026, 11, 17)), b = dailySpec(new Date(2026, 11, 17)), c = dailySpec(new Date(2026, 11, 18));
  assert.deepEqual(a, b);
  assert.notEqual(a.seed, c.seed);
  assert.ok(TWISTS[a.twist] && a.twist !== 'none');
  const feast = createWorld({ twist: 'feast', seed: 2, noPlayer: true });
  const plain = createWorld({ seed: 2, noPlayer: true });
  assert.ok(feast.orbs.length > plain.orbs.length * 1.8);
  const st = createWorld({ twist: 'spikes', seed: 2, noPlayer: true });
  assert.ok(st.spikes.length > plain.spikes.length);
});

test('Moat: the chasm is a fall, a bridge is safe', async () => {
  const { inHole } = await import('../src/game.js');
  const w = createWorld({ layout: 'moat', diff: 'normal', seed: 4 });
  const m = w.moat, a = m.bridges[0], mid = (m.r0 + m.r1) / 2;
  assert.ok(!inHole(w, Math.cos(a) * mid, Math.sin(a) * mid)); // on a bridge
  const off = a + Math.PI / 4;
  assert.ok(inHole(w, Math.cos(off) * mid, Math.sin(off) * mid)); // between bridges
  const p = w.player; w.fighters = [p]; p.grace = 0;
  p.x = Math.cos(off) * (m.r0 - 20); p.y = Math.sin(off) * (m.r0 - 20); p.input.mx = Math.cos(off); p.input.my = Math.sin(off);
  let ko = null;
  for (let i = 0; i < 120 && !ko; i++) { stepWorld(w); ko = w.events.find((e) => e.type === 'ko' && e.f === p); w.events.length = 0; }
  assert.ok(ko); assert.equal(ko.cause, 'fall');
  // walking straight along a bridge crosses safely
  const w2 = createWorld({ layout: 'moat', diff: 'easy', seed: 4 });
  const q = w2.player; w2.fighters = [q]; w2.spikes = []; q.grace = 0;
  const b = w2.moat.bridges[1];
  q.x = Math.cos(b) * (m.r0 - 60); q.y = Math.sin(b) * (m.r0 - 60); q.input.mx = Math.cos(b); q.input.my = Math.sin(b);
  for (let i = 0; i < 120; i++) stepWorld(w2);
  assert.ok(q.alive && Math.hypot(q.x, q.y) > m.r1);
});

test('King of the Hill: alone scores triple, shared scores single, match ends', async () => {
  const { HILL } = await import('../src/game.js');
  const w = createWorld({ diff: 'easy', seed: 5, mode: 'koth' });
  const h = w.koth.hill, [p, b] = w.fighters;
  w.fighters = [p, b]; w.spikes = [];
  for (const f of [p, b]) { f.brain = null; f.input = { mx: 0, my: 0, aim: 0, swing: false, parry: false, roll: false }; }
  p.x = h.x; p.y = h.y; b.x = h.x + h.r + 400; b.y = h.y;
  for (let i = 0; i < 60; i++) stepWorld(w);
  assert.ok(Math.abs(p.hill - HILL.alone) < 0.1, String(p.hill));
  b.x = h.x + 80; b.y = h.y; b.grace = p.grace = 5;
  const before = p.hill;
  for (let i = 0; i < 60; i++) stepWorld(w);
  assert.ok(Math.abs(p.hill - before - HILL.shared) < 0.15, String(p.hill - before));
  w.t = HILL.dur - 0.01; stepWorld(w);
  assert.ok(w.koth.over);
});

test('daily arenas for days before Moat existed are unchanged', async () => {
  // recorded before Moat was added
  assert.equal(dailySpec(new Date(2026, 11, 17)).layout, 'pillars');
  assert.equal(dailySpec(new Date(2026, 11, 17)).twist, 'giants');
});

test('Team Brawl: even sides, no friendly hits, knockouts score for the other side', async () => {
  const { TEAM } = await import('../src/game.js');
  const w = createWorld({ diff: 'normal', seed: 6, mode: 'team' });
  const blue = w.fighters.filter((f) => f.team === 0).length, red = w.fighters.filter((f) => f.team === 1).length;
  assert.equal(blue, red); assert.equal(blue + red, DIFFS.normal.bots);
  assert.equal(w.player.team, 0);
  // a teammate's swing passes through
  const p = w.player, mate = w.fighters.find((f) => f.team === 0 && f !== p), foe = w.fighters.find((f) => f.team === 1);
  w.fighters = [p, mate, foe]; w.spikes = []; w.orbs = []; w.D = { ...w.D, orbs: 0 };
  for (const f of [mate, foe]) { f.brain = null; f.input = { mx: 0, my: 0, aim: 0, swing: false, parry: false, roll: false }; f.grace = 0; }
  p.grace = 0; p.x = 0; p.y = 0; mate.x = 50; mate.y = 0; foe.x = 0; foe.y = 400; mate.mass = 10; mate.hp = statsFor(10).maxHp;
  const hp0 = mate.hp;
  p.input.aim = 0; p.input.swing = true;
  for (let i = 0; i < 40; i++) { stepWorld(w); p.input.swing = false; }
  assert.equal(mate.hp, hp0);
  // a red knockout scores for Blue
  foe.hp = 1; foe.x = 50; foe.y = 0; mate.x = 0; mate.y = 400; p.input.swing = true;
  for (let i = 0; i < 60; i++) { stepWorld(w); p.input.swing = false; }
  assert.equal(w.team.score[0], 1);
  assert.equal(w.team.target, TEAM.target.normal);
});

test('Easy Moat: a stumble off the lip is caught, a hard knock is not', async () => {
  const run = (kick) => {
    const w = createWorld({ layout: 'moat', diff: 'easy', seed: 4 });
    const p = w.player, m = w.moat, off = m.bridges[0] + Math.PI / 4;
    w.fighters = [p]; w.spikes = []; p.grace = 0;
    p.x = Math.cos(off) * (m.r0 - 20); p.y = Math.sin(off) * (m.r0 - 20);
    p.input.mx = Math.cos(off); p.input.my = Math.sin(off); p.kx = Math.cos(off) * kick; p.ky = Math.sin(off) * kick;
    let fell = false;
    for (let i = 0; i < 90; i++) { stepWorld(w); if (w.events.some((e) => e.type === 'fall')) fell = true; w.events.length = 0; p.input.mx = p.input.my = 0; }
    return fell;
  };
  assert.equal(run(0), false);
  assert.equal(run(900), true);
});

test('outside Team Brawl nobody has a team (no rings, no ally rules)', () => {
  for (const mode of ['brawl', 'koth']) {
    const w = createWorld({ seed: 2, mode });
    assert.ok(w.fighters.every((f) => f.team === -1), mode);
  }
});

test('Spear: longer reach, narrower arc; up close only the shaft lands', () => {
  const B = statsFor(100, 'blade'), S = statsFor(100, 'spear');
  assert.ok(S.reach > B.reach * 1.2 && S.arc < B.arc / 2);
  assert.equal(statsFor(100).reach, B.reach); // no class = blade (old saves)
  const hitAt = (dist) => {
    const w = createWorld({ seed: 3, cls: 'spear' });
    const p = w.player, t = w.fighters[1];
    w.fighters = [p, t]; w.spikes = []; p.grace = t.grace = 0; p.mass = t.mass = 100;
    p.hp = t.hp = statsFor(100).maxHp; p.x = 0; p.y = 0; t.x = dist; t.y = 0; t.brain = null;
    p.input.aim = 0; p.face = 0; p.input.swing = true;
    let amt = 0;
    for (let i = 0; i < 60 && !amt; i++) { stepWorld(w); p.input.swing = false; for (const e of w.events) if (e.type === 'hit') amt = e.amt; w.events.length = 0; }
    return amt;
  };
  const tip = hitAt(S.reach + S.r - 10), shaft = hitAt(S.r * 2 + 4);
  assert.ok(tip > 0 && shaft > 0);
  assert.ok(Math.abs(shaft - tip * CLASSES.spear.shaft) < 0.01, `${shaft} vs ${tip}`);
});

test('some bots carry spears, and the arena per seed is unchanged by it', () => {
  const a = createWorld({ seed: 9, diff: 'hard' }), b = createWorld({ seed: 9, diff: 'hard', spearShare: 0, maulShare: 0 });
  const n = a.fighters.filter((f) => f.cls === 'spear').length;
  assert.ok(n >= 5 && n <= 20, `${n} spears`);
  assert.ok(b.fighters.every((f) => f.cls === 'blade'));
  assert.deepEqual(a.fighters.map((f) => f.mass), b.fighters.map((f) => f.mass));
  assert.equal(a.player.cls, 'blade');
});

test('Gale Peak: calm, warning, gust; a gust pushes small fighters more', () => {
  const w = createWorld({ layout: 'gale', seed: 6 });
  const seen = new Set();
  for (let i = 0; i < 60 * 30; i++) { stepWorld(w); seen.add(w.gale.state); w.events.length = 0; }
  assert.deepEqual([...seen].sort(), ['blow', 'calm', 'warn']);
  assert.ok(galePush(10) > galePush(800) * 2);
});

test('the 2026-12-18 daily kept its arena when Gale Peak was added', () => {
  const d = dailySpec(new Date(2026, 11, 18));
  assert.equal(d.layout, 'classic'); assert.equal(d.twist, 'feast');
});

test('Gale Peak: wind alone never blows an idle fighter off the edge', () => {
  const w = createWorld({ layout: 'gale', seed: 8 });
  const p = w.player; w.fighters = [p]; w.spikes = []; p.grace = 0;
  w.collapseT = 1e9; // keep the edge solid for this check
  w.gale.dir = 0; w.gale.state = 'blow'; w.gale.t = 30;
  p.x = 1300; p.y = 0;
  let fell = false;
  for (let i = 0; i < 60 * 10; i++) { stepWorld(w); if (w.events.some((e) => e.type === 'fall')) fell = true; w.events.length = 0; }
  assert.equal(fell, false);
  assert.ok(p.x > 1450, `pushed toward the edge: ${p.x}`);
});

test('Warlord mode: a Warlord rises on time, damage scores points, the felling blow pays, the board leaves it out', () => {
  const w = createWorld({ mode: 'war', diff: 'normal', seed: 4242, noPlayer: true });
  while (w.t < WAR.first + 0.1) { stepWorld(w); w.events.length = 0; }
  const boss = w.fighters.find((f) => f.boss);
  assert.ok(boss && boss.alive && w.war.wave === 1 && w.war.boss === boss.id);
  assert.equal(boss.mass, WAR.mass);
  assert.ok(Math.hypot(boss.x, boss.y) <= WAR.r + 1);
  const S = statsFor(boss.mass, boss.cls), B = statsFor(boss.mass, 'blade');
  assert.ok(Math.abs(S.maxHp - (140 + 10 * Math.sqrt(boss.mass)) * WARLORD.hp) < 1e-9 && S.speed < B.speed && S.arc > B.arc);
  assert.ok(!leaderboard(w, 99).includes(boss));
  // a lethal blow from one fighter: damage points plus the felling bonus
  const a = w.fighters.find((f) => !f.boss && f.alive);
  a.x = boss.x - 60; a.y = boss.y; a.face = 0; boss.grace = 0; boss.hp = 5; boss.state = 'idle';
  const before = a.wp;
  for (let i = 0; i < 120 && boss.alive; i++) { a.input.swing = true; a.input.aim = Math.atan2(boss.y - a.y, boss.x - a.x); a.brain = null; stepWorld(w); }
  assert.ok(!boss.alive, 'the Warlord fell');
  assert.ok(a.wp - before >= WAR.fell, 'felling bonus paid');
  assert.equal(w.war.felled, 1);
  for (let i = 0; i < 120; i++) stepWorld(w);
  assert.ok(!w.fighters.includes(boss), 'a fallen Warlord leaves the field');
  while (!w.war.boss) stepWorld(w);
  assert.equal(w.war.wave, 2);
  assert.equal(w.fighters.find((f) => f.boss).mass, WAR.mass + WAR.step);
});

test('Warlord mode ends at the bell; other modes have no Warlord', () => {
  const w = createWorld({ mode: 'war', diff: 'easy', seed: 9, noPlayer: true });
  let ended = 0;
  while (w.t < WAR.dur + 0.5) { stepWorld(w); for (const e of w.events) if (e.type === 'warEnd') ended++; w.events.length = 0; }
  assert.equal(ended, 1);
  assert.ok(w.war.over && w.war.wave >= 1);
  const b = createWorld({ diff: 'easy', seed: 9, noPlayer: true });
  for (let i = 0; i < 60 * 20; i++) stepWorld(b);
  assert.ok(!b.war && !b.fighters.some((f) => f.boss));
});

test('Warlord mode: a knockout costs 15% of your points; other modes keep them', () => {
  for (const mode of ['war', 'koth']) {
    const w = createWorld({ mode, diff: 'normal', seed: 21 });
    const p = w.player; p.wp = 40; p.hill = 40; p.grace = 0; p.hp = 0.5;
    const e = w.fighters.find((f) => !f.isPlayer && f.alive);
    e.x = p.x + 50; e.y = p.y; e.grace = 0; e.state = 'idle'; e.brain = null; e.input = { mx: 0, my: 0, aim: Math.PI, swing: true, parry: false, roll: false };
    let ko = null;
    for (let i = 0; i < 90 && p.alive; i++) { p.input.mx = p.input.my = 0; stepWorld(w); for (const ev of w.events) if (ev.type === 'ko' && ev.f === p) ko = ev; w.events.length = 0; }
    assert.ok(!p.alive && ko);
    if (mode === 'war') { assert.ok(Math.abs(p.wp - 34) < 1e-9); assert.ok(Math.abs(ko.lost - 6) < 1e-9); }
    else { assert.equal(p.hill, 40); assert.equal(ko.lost, 0); }
  }
});

test('Frozen Lake: you slide after letting go, knockback carries farther, and earlier dailies keep their arenas', () => {
  const slide = (layout) => {
    const w = createWorld({ layout, diff: 'normal', seed: 5 });
    w.fighters = [w.player];
    const p = w.player; p.x = 0; p.y = 0; p.grace = 0;
    for (let i = 0; i < 60; i++) { p.input.mx = 1; p.input.my = 0; stepWorld(w); }
    const x0 = p.x;
    for (let i = 0; i < 60; i++) { p.input.mx = 0; stepWorld(w); }
    return p.x - x0;
  };
  assert.ok(slide('classic') < 1);
  assert.ok(slide('ice') > 40, 'momentum carries you on after you let go');
  const knock = (layout) => {
    const w = createWorld({ layout, diff: 'normal', seed: 5 });
    w.fighters = [w.player];
    const p = w.player; p.x = 0; p.y = 0; p.grace = 0; p.kx = 500;
    for (let i = 0; i < 120; i++) { p.input.mx = 0; stepWorld(w); }
    return p.x;
  };
  assert.ok(knock('ice') > knock('classic') * 1.1);
  assert.equal(dailySpec(new Date(2026, 11, 18)).layout, 'classic');
  // 2026-12-19 draws from the five-arena pool it was announced with; Frozen Lake joins from 12-20
  assert.notEqual(dailySpec(new Date(2026, 11, 19)).layout, 'ice');
  const seen = new Set(); for (let d = 20; d <= 31; d++) seen.add(dailySpec(new Date(2026, 11, d)).layout);
  assert.ok(seen.size >= 3);
});

test('Maul: shorter reach, slower, harder hit and knockback; some bots carry one; spear picks per seed unchanged', () => {
  const B = statsFor(100, 'blade'), M = statsFor(100, 'maul');
  assert.ok(M.reach < B.reach && M.windup > B.windup && M.dmg > B.dmg && M.kb > B.kb);
  const a = createWorld({ seed: 9, diff: 'hard' }), b = createWorld({ seed: 9, diff: 'hard', maulShare: 0 });
  const n = a.fighters.filter((f) => f.cls === 'maul').length;
  assert.ok(n >= 2 && n <= 12, `${n} mauls`);
  assert.deepEqual(a.fighters.map((f) => f.cls === 'spear'), b.fighters.map((f) => f.cls === 'spear'));
  assert.equal(createWorld({ seed: 4, cls: 'maul' }).player.cls, 'maul');
});

for (const cls of ['maul']) test(`${cls} blows deal extra damage to a Warlord only`, () => {
  const w = createWorld({ mode: 'war', seed: 5 });
  const p = w.player; p.cls = cls;
  const boss = addFighter(w, { name: 'W', cls: 'warlord', mass: 900 });
  const bot = w.fighters.find((f) => !f.isPlayer && !f.boss);
  p.swingMult = 1; const hit = (t) => { const h0 = t.hp; resolveHit(w, p, t, fstats(p)); return h0 - t.hp; };
  bot.mass = p.mass; bot.hp = fstats(bot).maxHp; // even sizes: no size-gap bonus
  for (const t of [boss, bot]) { t.state = 'idle'; t.grace = 0; t.x = p.x + 50; t.y = p.y; }
  const dB = hit(boss), dF = hit(bot);
  const legacy = (18 + 0.9 * Math.sqrt(p.mass)) * CLASSES[cls].dmg; // Warlords take the original damage curve
  assert.ok(CLASSES[cls].vsBoss > 1 && Math.abs(dB - legacy * CLASSES[cls].vsBoss) < 1e-6 && dF > 0, `${dB} vs ${dF}`);
});

test('in Warlord mode the spear shaft lands harder (WAR.shaft) than elsewhere', () => {
  const close = (mode) => {
    const w = createWorld({ mode, seed: 5 });
    const p = w.player; p.cls = 'spear'; p.swingMult = 1;
    const t = w.fighters.find((f) => !f.isPlayer && !f.boss);
    t.state = 'idle'; t.grace = 0; t.mass = p.mass; t.hp = fstats(t).maxHp;
    t.x = p.x + fstats(p).r * 2 + 2; t.y = p.y;
    const h0 = t.hp; resolveHit(w, p, t, fstats(p)); return h0 - t.hp;
  };
  const war = close('war'), brawl = close('brawl');
  assert.ok(Math.abs(brawl / war - CLASSES.spear.shaft / WAR.shaft) < 1e-6, `${brawl} vs ${war}`);
});

test('growth has no ceiling: bodies keep growing, reach grows slower than the body, giants one-shot fresh spawns', () => {
  const a = statsFor(2000), b = statsFor(6000);
  assert.ok(b.r > a.r * 1.5 && b.windup > a.windup && b.maxHp > a.maxHp);
  assert.ok((b.reach - b.r) / b.r < (a.reach - a.r) / a.r, 'weapon shrinks relative to the body');
  const hit = (am, tm) => {
    const w = createWorld({ seed: 5 }); const p = w.player; p.swingMult = 1; p.mass = am;
    const t = w.fighters.find((f) => !f.isPlayer); t.mass = tm; t.hp = fstats(t).maxHp; t.state = 'idle'; t.grace = 0; t.x = p.x + 80; t.y = p.y;
    const h0 = t.hp; resolveHit(w, p, t, fstats(p)); return { d: h0 - t.hp, ko: !t.alive };
  };
  assert.ok(hit(900, 10).ko, 'a 900-might hit one-shots a fresh spawn');
  assert.ok(Math.abs(hit(300, 300).d - statsFor(300).dmg) < 1e-6, 'even fights keep the base damage');
  const under = hit(10, 900).d / statsFor(10).dmg;
  assert.ok(under > 1.5 && under <= GROW.underMax + 1e-9, `small hitting a giant lands harder: ${under}`);
});

test('Warlords keep their original curve', () => {
  const S = statsFor(2400, 'warlord');
  assert.equal(S.r, 90);
  assert.ok(Math.abs(S.dmg - (18 + 0.9 * Math.sqrt(2400))) < 1e-9);
});

test('knockback: small fighters fly, medium and large ones resist', () => {
  const kb = (am, tm) => {
    const w = createWorld({ seed: 5 }); const p = w.player; p.swingMult = 1; p.mass = am;
    const t = w.fighters.find((f) => !f.isPlayer); t.mass = tm; t.hp = 1e6; t.state = 'idle'; t.grace = 0; t.kx = t.ky = 0; t.x = p.x + 80; t.y = p.y;
    resolveHit(w, p, t, fstats(p)); return Math.hypot(t.kx, t.ky);
  };
  assert.ok(kb(2000, 20) > kb(2000, 400) * 1.4, 'a small fighter flies much farther than a medium one');
  assert.ok(kb(300, 300) < kb(20, 20), 'evenly matched medium fighters knock each other less than tiny ones do');
});
