import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, statsFor, respawnPlayer, DIFFS, PARRY_ACTIVE, ROLL_IFRAME } from '../src/game.js';
import { ACHIEVEMENTS, WEAPONS, OUTFITS } from '../src/data.js';

const lone = (diff = 'normal') => {
  const w = createWorld({ diff, seed: 3 });
  // keep only player + one bot, park them in the middle
  w.fighters = w.fighters.slice(0, 2);
  const [p, b] = w.fighters;
  p.x = 0; p.y = 0; b.x = 60; b.y = 0; p.grace = b.grace = 0; b.mass = p.mass = 10; b.hp = p.hp = statsFor(10).maxHp;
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
  const { dailySpec, TWISTS } = await import('../src/game.js');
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
