import { createWorld, stepWorld, respawnPlayer, statsFor, fstats, leaderboard, DT, TAU, angDiff, DIFFS, LAYOUTS, LAYOUT_IDS, TWISTS, dailySpec, HILL, TEAM, WAR, ally, CLASSES, rollReady, parryReady, ROLL_CD, PARRY_CD } from './game.js';
const MATCH_MODES = ['koth', 'team', 'war'];
const roman = (n) => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][n - 1] || String(n);
import { render, drawMinimap, fx, spawnParts, floatText, updateFx, cam, drawFighterPublic } from './render.js';
import { WEAPONS, OUTFITS, ACHIEVEMENTS } from './data.js';
import { initAudio, setMuted, sfx, audio } from './audio.js';

const ID = 'sword-brawl';
const KEY = ID + '.save';
const $ = (id) => document.getElementById(id);

// ---------- save ----------
const DEFAULT_SAVE = { v: 1, name: '', diff: 'normal', arena: 'classic', shake: true, muted: false, weapon: 'sword', outfit: 'recruit', ach: {}, totals: { lives: 0, orbs: 0, kos: 0, ringouts: 0, parries: 0 }, best: {}, records: [], arenaBest: {}, daily: {}, seenHelp: false, playMode: 'brawl', koth: {}, team: {}, seenMoat: false, cls: 'blade', seenGale: false, war: {}, seenIce: false };
function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') return { ...DEFAULT_SAVE, ...raw, totals: { ...DEFAULT_SAVE.totals, ...(raw.totals || {}) }, ach: { ...(raw.ach || {}) }, best: { ...(raw.best || {}) }, records: Array.isArray(raw.records) ? raw.records : [], arenaBest: { ...(raw.arenaBest || {}) }, daily: { ...(raw.daily || {}) }, koth: { ...(raw.koth || {}) }, team: { ...(raw.team || {}) }, war: { ...(raw.war || {}) } };
  } catch (e) { /* ignore */ }
  return structuredClone(DEFAULT_SAVE);
}
const save = loadSave();
function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
if (!WEAPONS[save.weapon]) save.weapon = 'sword';
if (!OUTFITS[save.outfit]) save.outfit = 'recruit';
if (!CLASSES[save.cls]) save.cls = 'blade';
const unlocked = (item) => !item.ach || !!save.ach[item.ach];
setMuted(save.muted);

// ---------- canvas ----------
const canvas = $('game'), ctx = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
window.addEventListener('resize', resize); resize();
const mm = $('minimap'), mctx = mm.getContext('2d');

// ---------- state ----------
const COSMETICS = { weapons: Object.keys(WEAPONS), outfits: Object.keys(OUTFITS) };
// ?daily=YYYY-MM-DD previews another day's daily arena (for testing); otherwise today.
function dailyDate() {
  const m = /[?&]daily=(\d{4})-(\d{2})-(\d{2})/.exec(location.search);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
}
const pickLayout = () => (save.arena === 'random' || !LAYOUTS[save.arena] ? LAYOUT_IDS[Math.floor(Math.random() * LAYOUT_IDS.length)] : save.arena);
let world = createWorld({ layout: pickLayout(), diff: save.diff, seed: (Math.random() * 1e9) | 0, noPlayer: true, cosmetics: COSMETICS });
let mode = 'menu'; // menu | play | pause | dead
let hitstop = 0, acc = 0, lastT = performance.now();
let spectate = null, achTimer = 0, newFeats = [], respawnT = 0;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
window.__sb = { get world() { return world; }, get mode() { return mode; }, save, fx, cam };

function startGame(fresh, daily) {
  initAudio();
  save.name = ($('nameIn').value || '').trim().slice(0, 14);
  persist();
  respawnT = 0; $('banner').classList.add('hidden');
  if (!daily && MATCH_MODES.includes(save.playMode)) {
    world = createWorld({ layout: pickLayout(), diff: save.diff, seed: (Math.random() * 1e9) | 0, playerName: save.name || 'You', weapon: save.weapon, outfit: save.outfit, cls: save.cls, cosmetics: COSMETICS, mode: save.playMode });
    setTimeout(() => toast(world.koth ? '⛰ Stand in the gold circle to score. Alone = triple points.' : world.war ? '⚔ Warlords rise in waves. Hurt one for points; the felling blow is worth 30.' : `🔵 You are Blue. First team to ${world.team.target} knockouts wins.`), 300);
  } else if (daily) {
    const d = dailySpec(dailyDate());
    world = createWorld({ layout: d.layout, twist: d.twist, diff: d.diff, seed: d.seed, playerName: save.name || 'You', weapon: save.weapon, outfit: save.outfit, cls: save.cls, cosmetics: COSMETICS });
    world.dailyKey = d.key;
    setTimeout(() => toast(`★ Daily: ${TWISTS[d.twist].name} — ${TWISTS[d.twist].desc}`), 300);
  } else if (fresh || !world.player || (!world.dailyKey && world.diff !== save.diff)) {
    world = createWorld({ layout: pickLayout(), diff: save.diff, seed: (Math.random() * 1e9) | 0, playerName: save.name || 'You', weapon: save.weapon, outfit: save.outfit, cls: save.cls, cosmetics: COSMETICS });
  } else {
    world.player.weapon = save.weapon; world.player.outfit = save.outfit; world.player.cls = save.cls; world.player.name = save.name || 'You';
    respawnPlayer(world);
  }
  cam.x = world.player.x; cam.y = world.player.y;
  $('tag').classList.toggle('hidden', !world.dailyKey && !inMatch());
  $('tag').classList.toggle('hill', inMatch());
  if (world.gale && !save.seenGale) { save.seenGale = true; persist(); setTimeout(() => toast('🌬 Gusts push you the way the chevrons point. Lean into the wind.'), inMatch() || world.dailyKey ? 3600 : 300); }
  if (world.ice && !save.seenIce) { save.seenIce = true; persist(); setTimeout(() => toast('❄ Slick ice: you slide, and hits fly farther. Near the edge a ring shows where you will stop: red means over.'), inMatch() || world.dailyKey ? 3600 : 300); }
  if (world.moat && !save.seenMoat) { save.seenMoat = true; persist(); setTimeout(() => toast('🌉 Cross the chasm on the four lit bridges'), inMatch() || world.dailyKey ? 3600 : 300); }
  if (world.dailyKey) $('tag').textContent = `★ Daily · ${TWISTS[world.twist].name}`;
  newFeats = [];
  mode = 'play';
  showScreen(null);
  $('hud').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !isTouch);
  showHint();
}

function showScreen(id) {
  for (const s of ['menu', 'armory', 'feats', 'help', 'pause', 'dead', 'records']) $(s).classList.toggle('hidden', s !== id);
}

// ---------- first-minute hint ----------
let hintT = 0, hintStage = 0;
function showHint() {
  const h = $('hint');
  if (save.totals.lives >= 3) { h.classList.add('hidden'); return; }
  hintStage = 0; hintT = 0;
  h.innerHTML = isTouch
    ? '<b>Drag</b> to move · <b>SWING</b> hits the nearest foe'
    : '<b>WASD</b> move · <b>Click</b> swing · <b>Right-click</b> parry · <b>Space</b> roll';
  h.classList.remove('hidden'); h.style.opacity = 1;
}
function tickHint(dt) {
  const h = $('hint');
  if (h.classList.contains('hidden')) return;
  // a gust warning outranks the tutorial line: fade it and hold its timer
  if (world.gale && world.gale.state !== 'calm') { h.style.opacity = 0.12; return; }
  if (hintStage < 2 || hintT <= 7) h.style.opacity = 1;
  hintT += dt;
  if (hintStage === 0 && hintT > 7) { hintStage = 1; hintT = 0; h.innerHTML = isTouch ? '<span style="color:#ff6b6b">Red wedge</span>? <b>PARRY</b> or <b>ROLL</b>' : 'A <span style="color:#ff6b6b">red wedge</span> is a foe winding up. Parry it for a <b style="color:#ffd45a">riposte</b>, or roll through.'; }
  else if (hintStage === 1 && hintT > 7) { hintStage = 2; hintT = 0; h.innerHTML = world.war ? (isTouch ? 'Hit the <span style="color:#ff8a66">Warlord</span> for points · strike after its swing' : 'Hit the <span style="color:#ff8a66">Warlord</span> for points. Strike just after its big swing, or parry it for a <b style="color:#ffd45a">riposte</b>.') : isTouch ? 'Orbs grow you · <span style="color:#ff9a5c">glowing edges</span> fall' : 'Grab orbs to grow. <span style="color:#ff9a5c">Glowing edges</span> are about to fall: knock foes off them!'; }
  else if (hintStage === 2 && hintT > 7) { h.style.opacity = 0; if (hintT > 7.6) h.classList.add('hidden'); }
}

// ---------- input ----------
const keys = new Set();
const mouse = { x: 0, y: 0, down: false, has: false };
const tin = { mx: 0, my: 0, swing: false, parry: false, roll: false, stickId: null, sx: 0, sy: 0 };
let pressSwing = false, pressParry = false, pressRoll = false;

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') { if (e.key === 'Enter') { e.preventDefault(); startGame(false); } return; }
  const k = e.key.toLowerCase();
  if (mode === 'dead' && (k === 'enter' || k === ' ')) { e.preventDefault(); if (!$('dead').classList.contains('hidden')) startGame(false); return; }
  if (mode === 'menu' && k === 'enter') { startGame(false); return; }
  if (k === 'escape' && mode === 'menu') {
    // Esc closes Help, Feats, Armory and Records
    if (['help', 'feats', 'armory', 'records'].some((id) => !$(id).classList.contains('hidden'))) { showScreen('menu'); refreshMenu(); }
    return;
  }
  if (k === 'p' || k === 'escape') { togglePause(); return; }
  if (k === 'm') { toggleMute(); return; }
  if (mode !== 'play') return;
  if (k === ' ') e.preventDefault();
  if (!keys.has(k)) {
    if (k === 'j') pressSwing = true;
    if (k === 'k' || k === 'shift') pressParry = true;
    if (k === ' ' || k === 'l') pressRoll = true;
  }
  keys.add(k);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => { keys.clear(); mouse.down = false; });
canvas.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.has = true; });
canvas.addEventListener('mousedown', (e) => {
  if (mode !== 'play') return;
  initAudio();
  if (e.button === 0) { mouse.down = true; pressSwing = true; }
  if (e.button === 2) pressParry = true;
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// touch: left side is a floating stick; buttons on the right
const stick = $('stick'), knob = $('knob');
canvas.addEventListener('touchstart', (e) => {
  initAudio();
  for (const t of e.changedTouches) {
    if (tin.stickId === null && t.clientX < W * 0.6) {
      tin.stickId = t.identifier; tin.sx = t.clientX; tin.sy = t.clientY;
      stick.style.display = 'block';
      stick.style.left = (t.clientX - 60) + 'px'; stick.style.top = (t.clientY - 60) + 'px'; stick.style.bottom = 'auto';
      knob.style.transform = 'translate(0,0)';
    }
  }
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier !== tin.stickId) continue;
    let dx = t.clientX - tin.sx, dy = t.clientY - tin.sy;
    const l = Math.hypot(dx, dy), max = 50;
    if (l > max) { dx *= max / l; dy *= max / l; }
    tin.mx = dx / max; tin.my = dy / max;
    if (l < 6) tin.mx = tin.my = 0;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  }
  e.preventDefault();
}, { passive: false });
const endStick = (e) => {
  for (const t of e.changedTouches) if (t.identifier === tin.stickId) { tin.stickId = null; tin.mx = tin.my = 0; stick.style.display = 'none'; }
};
canvas.addEventListener('touchend', endStick); canvas.addEventListener('touchcancel', endStick);
function bindBtn(id, fn) {
  const b = $(id);
  b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); initAudio(); b.classList.add('press'); fn(true); }, { passive: false });
  b.addEventListener('touchend', (e) => { e.preventDefault(); b.classList.remove('press'); fn(false); }, { passive: false });
  b.addEventListener('touchcancel', () => { b.classList.remove('press'); fn(false); });
  b.addEventListener('mousedown', (e) => { e.preventDefault(); fn(true); });
  b.addEventListener('mouseup', () => fn(false));
}
bindBtn('tSwing', (d) => { tin.swing = d; if (d) pressSwing = true; });
bindBtn('tParry', (d) => { if (d) pressParry = true; });
bindBtn('tRoll', (d) => { if (d) pressRoll = true; });

function touchAim(p, mx, my) {
  const S = fstats(p);
  const moving = Math.hypot(mx, my) > 0.2;
  const md = moving ? Math.atan2(my, mx) : p.face;
  let best = null, bs = 1e9;
  for (const f of world.fighters) {
    if (f === p || !f.alive || f.state === 'fall' || ally(f, p)) continue;
    const d = Math.hypot(f.x - p.x, f.y - p.y) - fstats(f).r;
    if (d > S.reach + 140) continue;
    const a = Math.atan2(f.y - p.y, f.x - p.x);
    const sc = d + Math.abs(angDiff(md, a)) * 60 + (f.state === 'windup' ? -30 : 0);
    if (sc < bs) { bs = sc; best = a; }
  }
  return best ?? md;
}

function gatherInput() {
  const p = world.player; if (!p) return;
  const inp = p.input;
  let mx = 0, my = 0;
  if (keys.has('w') || keys.has('arrowup')) my -= 1;
  if (keys.has('s') || keys.has('arrowdown')) my += 1;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  mx += tin.mx; my += tin.my;
  inp.mx = mx; inp.my = my;
  if (mouse.has && !isTouchActive()) {
    const wx = (mouse.x - W / 2) / cam.z + cam.x, wy = (mouse.y - H / 2) / cam.z + cam.y;
    inp.aim = Math.atan2(wy - p.y, wx - p.x);
  } else {
    inp.aim = touchAim(p, mx, my);
  }
  inp.swing = pressSwing || mouse.down || keys.has('j') || tin.swing;
  inp.parry = pressParry; inp.roll = pressRoll;
  pressSwing = pressParry = pressRoll = false;
}
let lastTouch = 0;
window.addEventListener('touchstart', () => { lastTouch = performance.now(); mouse.has = false; }, { capture: true, passive: true });
const isTouchActive = () => performance.now() - lastTouch < 4000;

// ---------- pause / mute ----------
function togglePause() {
  if (mode === 'play') { mode = 'pause'; showScreen('pause'); syncChecks(); }
  else if (mode === 'pause') { mode = 'play'; showScreen(null); lastT = performance.now(); }
}
function toggleMute() { save.muted = !save.muted; setMuted(save.muted); persist(); syncChecks(); }
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') togglePause(); });
$('pauseBtn').onclick = togglePause;
$('muteBtn').onclick = () => { initAudio(); toggleMute(); };
$('resumeBtn').onclick = togglePause;
$('quitBtn').onclick = () => { toMenu(); };
function syncChecks() {
  for (const id of ['shakeChk', 'shakeChk2']) $(id).checked = save.shake;
  for (const id of ['soundChk', 'soundChk2']) $(id).checked = !save.muted;
  $('muteBtn').textContent = save.muted ? '🔇' : '🔊';
}
for (const id of ['shakeChk', 'shakeChk2']) $(id).onchange = (e) => { save.shake = e.target.checked; persist(); syncChecks(); };
for (const id of ['soundChk', 'soundChk2']) $(id).onchange = (e) => { initAudio(); save.muted = !e.target.checked; setMuted(save.muted); persist(); syncChecks(); };

// ---------- menu ----------
function toMenu() {
  if (mode === 'play' || mode === 'pause') {
    if (world.player && world.player.alive) endLife(null, 'quit');
  }
  mode = 'menu';
  $('hud').classList.add('hidden');
  world = createWorld({ layout: pickLayout(), diff: save.diff, seed: (Math.random() * 1e9) | 0, noPlayer: true, cosmetics: COSMETICS });
  refreshMenu();
  showScreen('menu');
}
function refreshMenu() {
  $('nameIn').value = save.name;
  for (const b of $('diffSeg').children) b.classList.toggle('on', b.dataset.d === save.diff);
  if (!MATCH_MODES.includes(save.playMode)) save.playMode = 'brawl';
  for (const b of $('modeSeg').children) b.classList.toggle('on', b.dataset.m === save.playMode);
  for (const b of $('clsSeg').children) b.classList.toggle('on', b.dataset.c === save.cls);
  $('playBtn').textContent = save.playMode === 'koth' ? 'FIGHT FOR THE HILL' : save.playMode === 'team' ? 'JOIN BLUE TEAM' : save.playMode === 'war' ? 'FACE THE WARLORDS' : 'FIGHT';
  if (save.arena !== 'random' && !LAYOUTS[save.arena]) save.arena = 'classic';
  for (const b of $('arenaSeg').children) b.classList.toggle('on', b.dataset.l === save.arena);
  $('arenaDesc').textContent = save.arena === 'random' ? 'A different arena each fresh match.' : LAYOUTS[save.arena].desc;
  const n = ACHIEVEMENTS.filter((a) => save.ach[a.id]).length;
  $('featCount').textContent = `${n}/${ACHIEVEMENTS.length}`;
  const b = save.best;
  const parts = ['easy', 'normal', 'hard'].filter((d) => b[d]).map((d) => `${DIFFS[d].name} ${b[d]}`);
  const dsp = dailySpec(dailyDate());
  const db = save.daily[dsp.key];
  $('dailyBtn').innerHTML = `★ Daily: ${LAYOUTS[dsp.layout].name} · ${TWISTS[dsp.twist].name}<small>${db ? 'Today\'s best ' + db : TWISTS[dsp.twist].desc}</small>`;
  $('bestLine').textContent = parts.length ? 'Best might — ' + parts.join(' · ') : 'Tip: parry a swing to earn a double-damage riposte.';
  syncChecks();
}
for (const b of $('modeSeg').children) b.onclick = () => { save.playMode = b.dataset.m; persist(); refreshMenu(); sfx('ui'); };
for (const b of $('clsSeg').children) b.onclick = () => { save.cls = b.dataset.c; persist(); refreshMenu(); sfx('ui'); };
for (const b of $('diffSeg').children) b.onclick = () => { save.diff = b.dataset.d; persist(); refreshMenu(); sfx('ui'); };
for (const b of $('arenaSeg').children) b.onclick = () => {
  save.arena = b.dataset.l; persist(); refreshMenu(); sfx('ui');
  if (save.arena !== 'random' && world.layout !== save.arena) world = createWorld({ layout: save.arena, diff: save.diff, seed: (Math.random() * 1e9) | 0, noPlayer: true, cosmetics: COSMETICS });
};
$('playBtn').onclick = () => startGame(true);
$('dailyBtn').onclick = () => startGame(true, true);
$('recordsBtn').onclick = () => { showScreen('records'); renderRecords(); };
function renderRecords() {
  const rows = save.records.map((r, i) => `<tr><td>${i + 1}</td><td><b>${r.m}</b></td><td>${r.k}</td><td>${r.r}</td><td style="white-space:normal">${r.dl ? "★ " : ""}${r.c === 'spear' ? '🔱 ' : r.c === 'maul' ? '🔨 ' : ''}${LAYOUTS[r.l] ? LAYOUTS[r.l].name : r.l}${r.tw && r.tw !== 'none' ? ' · ' + TWISTS[r.tw].name : ''}</td><td>${DIFFS[r.d] ? DIFFS[r.d].name : r.d}</td><td>${r.at.slice(5)}</td></tr>`).join('');
  $('recTop').innerHTML = rows ? `<table><tr><th>#</th><th>Might</th><th>KO</th><th>Ring</th><th>Arena</th><th>Diff</th><th>Date</th></tr>${rows}</table>` : '<p class="muted">No lives recorded yet.</p>';
  const ab = [];
  for (const d of ['easy', 'normal', 'hard']) for (const l of LAYOUT_IDS) ab.push(`<div><b>${save.arenaBest[d + ':' + l] || '-'}</b>${LAYOUTS[l].name} · ${DIFFS[d].name}</div>`);
  $('recArena').innerHTML = ab.join('');
  const days = Object.keys(save.daily).sort().reverse().slice(0, 7);
  $('recDaily').innerHTML = days.length ? days.map((k) => `<span>${k.slice(5)}: <b>${save.daily[k]}</b></span>`).join(' · ') : '<span class="muted">Play the daily arena to start a streak of bests.</span>';
  const hl = ['easy', 'normal', 'hard'].filter((d) => save.koth[d]).map((d) => { const k = save.koth[d]; return `${DIFFS[d].name}: best <b>${k.best}</b> pts · ${k.wins} win${k.wins === 1 ? '' : 's'} in ${k.played}`; });
  const tl = ['easy', 'normal', 'hard'].filter((d) => save.team[d]).map((d) => { const k = save.team[d]; return `${DIFFS[d].name}: ${k.wins} win${k.wins === 1 ? '' : 's'} in ${k.played} · best ${k.kos} KOs in a match`; });
  $('recTeam').innerHTML = tl.length ? tl.join('<br>') : '<span class="muted">Play a Team Brawl to start a tally.</span>';
  const wl = ['easy', 'normal', 'hard'].filter((d) => save.war[d]).map((d) => { const k = save.war[d]; return `${DIFFS[d].name}: best <b>${k.best}</b> pts · ${k.wins} win${k.wins === 1 ? '' : 's'} in ${k.played} · ${k.fells || 0} felled`; });
  $('recWar').innerHTML = wl.length ? wl.join('<br>') : '<span class="muted">Play a Warlord match to set a score.</span>';
  $('recHill').innerHTML = hl.length ? hl.join('<br>') : '<span class="muted">Play a King of the Hill match to set a score.</span>';
  const t = save.totals;
  $('recTotals').textContent = `${t.lives} lives · ${t.kos} knockouts · ${t.ringouts} ring-outs · ${t.parries} parries · ${t.orbs} orbs`;
}
$('againBtn').onclick = () => startGame(false);
$('menuBtn').onclick = () => toMenu();
$('armoryBtn').onclick = () => { showScreen('armory'); renderArmory(); };
$('featsBtn').onclick = () => { showScreen('feats'); renderFeats(); };
$('helpBtn').onclick = () => showScreen('help');
for (const b of document.querySelectorAll('.back')) b.onclick = () => { showScreen('menu'); refreshMenu(); };

let armTab = 'weapons';
for (const b of $('armTabs').children) b.onclick = () => { armTab = b.dataset.t; for (const c of $('armTabs').children) c.classList.toggle('on', c === b); renderArmory(); };
const achName = (id) => (ACHIEVEMENTS.find((a) => a.id === id) || {}).name || id;
function renderArmory() {
  const g = $('armGrid'); g.innerHTML = '';
  const src = armTab === 'weapons' ? WEAPONS : OUTFITS;
  for (const [id, it] of Object.entries(src)) {
    const d = document.createElement('button');
    const ok = unlocked(it);
    const sel = (armTab === 'weapons' ? save.weapon : save.outfit) === id;
    d.className = 'item' + (sel ? ' sel' : '') + (ok ? '' : ' locked');
    const col = armTab === 'weapons' ? it.blade : it.body;
    d.innerHTML = `<b><span class="sw" style="background:${col}"></span>${it.name}</b><small>${ok ? (sel ? 'Equipped' : 'Tap to equip') : '🔒 ' + achName(it.ach)}</small>`;
    d.onclick = () => { if (!ok) return; if (armTab === 'weapons') save.weapon = id; else save.outfit = id; persist(); sfx('ui'); renderArmory(); };
    g.appendChild(d);
  }
  drawPreview();
}
function drawPreview() {
  const c = $('preview').getContext('2d');
  const f = { x: 0, y: 0, mass: 120, alive: true, state: 'idle', st: 0, face: -0.5, swingDir: 1, weapon: save.weapon, outfit: save.outfit, cls: save.cls, name: '', grace: 0, riposte: 0, isPlayer: true, hp: 1, sweep: 0 };
  const z = 200 / (fstats(f).reach * 2.4);
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 200, 200);
  c.fillStyle = '#2a2530'; c.beginPath(); c.arc(100, 100, 98, 0, TAU); c.fill();
  c.setTransform(z, 0, 0, z, 100, 100);
  drawFighterPublic(c, { t: 0 }, f);
  c.setTransform(1, 0, 0, 1, 0, 0);
}
function renderFeats() {
  const l = $('featList'); l.innerHTML = '';
  const rewards = {};
  for (const [id, it] of Object.entries(WEAPONS)) if (it.ach) rewards[it.ach] = it.name;
  for (const [id, it] of Object.entries(OUTFITS)) if (it.ach) rewards[it.ach] = it.name;
  for (const a of ACHIEVEMENTS) {
    const got = !!save.ach[a.id];
    const d = document.createElement('div');
    d.className = 'feat' + (got ? '' : ' no');
    d.innerHTML = `<span class="ic">${got ? '🏆' : '🔒'}</span><div><b>${a.name}</b><small>${a.desc}${rewards[a.id] ? ' — unlocks ' + rewards[a.id] : ''}</small></div>`;
    l.appendChild(d);
  }
}

// ---------- achievements ----------
function checkFeats() {
  const p = world.player; if (!p) return;
  const ctxA = { diff: world.diff, totals: save.totals, daily: !!world.dailyKey, hillWin: !!world.hillWin, teamWin: !!world.teamWin, warWin: !!world.warWin };
  for (const a of ACHIEVEMENTS) {
    if (save.ach[a.id]) continue;
    if (a.check(p.rs, ctxA)) {
      save.ach[a.id] = Date.now();
      newFeats.push(a);
      toast('🏆 ' + a.name);
      sfx('ach');
      persist();
    }
  }
}
function toast(text) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
  $('toasts').appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

// ---------- death ----------
function endLife(ev, cause) {
  const p = world.player;
  checkFeats();
  const rs = p.rs;
  save.totals.lives++; save.totals.orbs += rs.orbs; save.totals.kos += rs.kos; save.totals.ringouts += rs.ringouts; save.totals.parries += rs.parries;
  const best = Math.floor(rs.maxMass);
  if (inMatch()) { checkFeats(); persist(); return; } // hill lives count toward totals and feats only
  save.best[world.diff] = Math.max(save.best[world.diff] || 0, best);
  const ak = `${world.diff}:${world.layout}`;
  const arenaRecord = best > (save.arenaBest[ak] || 0) && rs.time > 5;
  if (rs.time > 5) save.arenaBest[ak] = Math.max(save.arenaBest[ak] || 0, best);
  let dailyNote = '';
  if (world.dailyKey) {
    const prev = save.daily[world.dailyKey] || 0;
    if (best > prev) save.daily[world.dailyKey] = best;
    dailyNote = best > prev ? `★ New daily best: ${best}` : `★ Daily best today: ${prev}`;
    const keys = Object.keys(save.daily).sort();
    while (keys.length > 14) delete save.daily[keys.shift()];
  }
  const entry = { m: best, k: rs.kos, r: rs.ringouts, p: rs.parries, t: Math.round(rs.time), d: world.diff, l: world.layout, tw: world.twist, dl: !!world.dailyKey, c: world.player.cls, at: new Date().toISOString().slice(0, 10) };
  let topRank = 0;
  if (rs.time > 5) {
    save.records.push(entry);
    save.records.sort((a, b) => b.m - a.m);
    save.records = save.records.slice(0, 10);
    topRank = save.records.indexOf(entry) + 1;
  }
  checkFeats(); // totals-based feats
  persist();
  if (cause === 'quit') return;
  $('hint').classList.add('hidden'); // the tutorial line shouldn't sit behind the death card
  const killer = ev && ev.by;
  $('deadTitle').textContent = ev.cause === 'fall' ? 'You fell!' : 'Knocked out';
  $('deadBy').textContent = killer ? (ev.cause === 'fall' ? `Ring-out by ${killer.name}` : ev.cause === 'spike' ? `Pinned on spikes by ${killer.name}` : ev.cause === 'slam' ? `Slammed into a pillar by ${killer.name}` : `By ${killer.name} (${Math.floor(killer.mass)} might)`) : ev.cause === 'spike' ? 'The spikes got you.' : ev.cause === 'slam' ? 'Slammed into a pillar.' : world.pit && Math.hypot(ev.x, ev.y) < world.pit + 60 ? 'You fell into the pit.' : world.moat && Math.hypot(ev.x, ev.y) < world.moat.r1 + 40 && Math.hypot(ev.x, ev.y) > world.moat.r0 - 40 ? 'You fell into the moat.' : 'The edge gave way.';
  const mins = Math.floor(rs.time / 60), secs = Math.floor(rs.time % 60);
  $('deadStats').innerHTML = [
    ['Best might', best], ['Knockouts', rs.kos], ['Best rank', rs.bestRank > 90 ? '-' : '#' + rs.bestRank],
    ['Parries', rs.parries], ['Ring-outs', rs.ringouts], ['Time', `${mins}:${String(secs).padStart(2, '0')}`],
  ].map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('');
  const notes = [dailyNote, topRank === 1 && save.records.length > 1 ? '🏅 New all-time record!' : topRank ? `🏅 Records: #${topRank}` : '', !topRank && arenaRecord ? `Best on ${LAYOUTS[world.layout].name} (${DIFFS[world.diff].name})` : ''].filter(Boolean);
  $('deadFeats').innerHTML = notes.map((n) => `<div class="newrec">${n}</div>`).join('') + newFeats.map((a) => `<div class="newfeat">🏆 <b>${a.name}</b> — ${a.desc}</div>`).join('');
  spectate = killer && killer.alive ? killer : null;
  $('againBtn').innerHTML = 'FIGHT AGAIN <small>(Enter)</small>';
  setTimeout(() => { if (mode === 'dead') showScreen('dead'); }, 900);
  mode = 'dead';
}

// ---------- King of the Hill match end ----------
function finishMatch() {
  if (mode !== 'play' && mode !== 'pause') return;
  const p = world.player;
  const order = leaderboard(world, 999); // same order as the in-match board
  const rank = order.indexOf(p) + 1;
  world.hillWin = rank === 1 && world.diff !== 'easy';
  if (p.alive) endLife(null, 'koth');
  else checkFeats();
  const k = save.koth[world.diff] || { best: 0, wins: 0, played: 0 };
  const pts = Math.floor(p.hill);
  const rec = pts > k.best;
  k.best = Math.max(k.best, pts); k.played++; if (rank === 1) k.wins++;
  save.koth[world.diff] = k; persist();
  respawnT = 0; $('banner').classList.add('hidden');
  $('deadTitle').textContent = rank === 1 ? '👑 King of the Hill!' : 'Match over';
  $('deadBy').textContent = rank === 1 ? `You won with ${pts} points.` : `You placed #${rank} of ${order.length}. ${order[0].name} won with ${Math.floor(order[0].hill)}.`;
  const t = Math.round(p.hillT), kt = Math.round(p.kingT);
  $('deadStats').innerHTML = [['Points', pts], ['Place', '#' + rank], ['Knockouts', p.mKos], ['In the hill', t + 's'], ['Alone on it', kt + 's'], ['Knocked out', p.mDeaths]].map(([a, b]) => `<div><b>${b}</b>${a}</div>`).join('');
  const notes = [rec && k.played > 1 ? `New best on ${DIFFS[world.diff].name}: ${pts}` : ''].filter(Boolean);
  $('deadFeats').innerHTML = notes.map((n) => `<div class="newrec">${n}</div>`).join('') + newFeats.map((a) => `<div class="newfeat">🏆 <b>${a.name}</b> — ${a.desc}</div>`).join('');
  $('againBtn').innerHTML = 'NEW MATCH <small>(Enter)</small>';
  spectate = order[0].alive ? order[0] : null;
  mode = 'dead';
  setTimeout(() => { if (mode === 'dead') showScreen('dead'); }, 1200);
}

function finishWar() {
  if (mode !== 'play' && mode !== 'pause') return;
  const p = world.player;
  const order = leaderboard(world, 999);
  const rank = order.indexOf(p) + 1;
  world.warWin = rank === 1 && p.wp >= 1 && world.diff !== 'easy';
  if (p.alive) endLife(null, 'koth'); else checkFeats();
  const k = save.war[world.diff] || { best: 0, wins: 0, played: 0, fells: 0 };
  const pts = Math.floor(p.wp);
  const rec = pts > k.best;
  k.best = Math.max(k.best, pts); k.played++; if (rank === 1 && pts > 0) k.wins++; k.fells = (k.fells || 0) + (world.myFells || 0);
  save.war[world.diff] = k; persist();
  respawnT = 0; $('banner').classList.add('hidden');
  $('deadTitle').textContent = rank === 1 && pts > 0 ? '⚔ Warbreaker!' : 'Match over';
  $('deadBy').textContent = (rank === 1 && pts > 0 ? `You won with ${pts} points.` : Math.floor(order[0].wp) <= 0 ? 'No one scored.' : `You placed #${rank} of ${order.length}. ${order[0].name} won with ${Math.floor(order[0].wp)}.`) + ` ${world.war.felled} of ${world.war.wave} Warlords fell.`;
  $('deadStats').innerHTML = [['Points', pts], ['Place', '#' + rank], ['Felling blows', world.myFells || 0], ['Warlord damage', Math.round(world.myWarDmg || 0)], ['Knockouts', p.mKos], ['Knocked out', p.mDeaths]].map(([a, b]) => `<div><b>${b}</b>${a}</div>`).join('');
  const notes = [rec && k.played > 1 ? `New best on ${DIFFS[world.diff].name}: ${pts}` : ''].filter(Boolean);
  $('deadFeats').innerHTML = notes.map((n) => `<div class="newrec">${n}</div>`).join('') + newFeats.map((a) => `<div class="newfeat">🏆 <b>${a.name}</b> — ${a.desc}</div>`).join('');
  $('againBtn').innerHTML = 'NEW MATCH <small>(Enter)</small>';
  spectate = null;
  mode = 'dead';
  setTimeout(() => { if (mode === 'dead') showScreen('dead'); }, 1200);
}

function finishTeam() {
  if (mode !== 'play' && mode !== 'pause') return;
  const p = world.player, T = world.team, won = T.winner === p.team;
  world.teamWin = won && world.diff !== 'easy';
  if (p.alive) endLife(null, 'koth'); else checkFeats();
  const k = save.team[world.diff] || { wins: 0, played: 0, kos: 0 };
  k.played++; if (won) k.wins++; k.kos = Math.max(k.kos, p.mKos);
  save.team[world.diff] = k; persist();
  respawnT = 0; $('banner').classList.add('hidden');
  const [b, r] = T.score;
  $('deadTitle').textContent = T.winner < 0 ? 'Draw!' : won ? '🔵 Blue wins!' : '🔴 Red wins';
  $('deadBy').textContent = `Blue ${b} – ${r} Red${T.winner >= 0 && Math.max(b, r) >= T.target ? '' : ' at the bell'}.`;
  const mates = world.fighters.filter((f) => f.team === p.team).sort((a, c) => c.mKos - a.mKos);
  $('deadStats').innerHTML = [['Your KOs', p.mKos], ['Team rank', '#' + (mates.indexOf(p) + 1)], ['Knocked out', p.mDeaths], ['Best might', Math.floor(Math.max(p.rs.maxMass, p.mass))], ['Blue', b], ['Red', r]].map(([a, v]) => `<div><b>${v}</b>${a}</div>`).join('');
  $('deadFeats').innerHTML = newFeats.map((a) => `<div class="newfeat">🏆 <b>${a.name}</b> — ${a.desc}</div>`).join('');
  $('againBtn').innerHTML = 'NEW MATCH <small>(Enter)</small>';
  spectate = null;
  mode = 'dead';
  setTimeout(() => { if (mode === 'dead') showScreen('dead'); }, 1200);
}

// ---------- events → juice ----------
const NOBODY = {}; // the menu world has no player: a knockout with no killer must not count as "by you"
function handleEvents() {
  const p = world.player || NOBODY;
  const near = (x, y) => { const d = Math.hypot(x - cam.x, y - cam.y); return Math.max(0, 1 - d / (900 / cam.z * 0.9)); };
  for (const e of world.events) {
    const mine = p && (e.f === p || e.by === p);
    switch (e.type) {
      case 'swing': sfx('swing', near(e.f.x, e.f.y) * (e.f === p ? 1 : 0.5)); break;
      case 'hit': {
        const v = near(e.x, e.y);
        sfx(e.rip || e.ko ? 'bighit' : 'hit', mine ? 1 : v * 0.6);
        spawnParts(e.x, e.y, e.rip ? 22 : 12, e.rip ? '#ffd45a' : '#ffe2d0', e.rip ? 420 : 300);
        spawnParts(e.x, e.y, 6, '#c0392b', 200, 0.6, 4);
        if (v > 0.1) floatText(e.x, e.y - 20, String(Math.round(e.amt)), e.rip ? '#ffd45a' : e.f === p ? '#ff6b6b' : '#fff', e.rip ? 24 : 16);
        if (mine) {
          hitstop = Math.max(hitstop, e.rip || e.ko ? 0.1 : 0.055);
          fx.shake = Math.max(fx.shake, e.f === p ? 14 : e.rip ? 12 : 7);
          if (e.f === p) fx.flash = 1;
        }
        if (e.armored && v > 0.1) floatText(e.f.x, e.f.y - fstats(e.f).r - 30, 'ARMOR', '#9fb4c8', 13);
        if (e.f.boss && e.by === p) world.myWarDmg = (world.myWarDmg || 0) + e.amt;
        if (e.shaft && e.by === p) floatText(e.f.x, e.f.y - fstats(e.f).r - 30, 'SHAFT — step back to the tip', '#e0cfa8', 16);
        break;
      }
      case 'parry': {
        sfx('parry', mine ? 1 : near(e.x, e.y) * 0.7);
        spawnParts(e.x, e.y, 18, '#9fe3ff', 380, 0.4, 3);
        if (near(e.x, e.y) > 0.1) floatText(e.x, e.y - 30, 'PARRY!', '#9fe3ff', mine ? 26 : 16);
        if (mine) { hitstop = Math.max(hitstop, 0.1); fx.shake = Math.max(fx.shake, 9); }
        break;
      }
      case 'parryUp': if (e.f === p) sfx('parryUp'); break;
      case 'dodge': if (mine || near(e.f.x, e.f.y) > 0.3) { floatText(e.f.x, e.f.y - 30, 'DODGE', '#c9f7d0', mine ? 18 : 13); if (mine) sfx('dodge'); } break;
      case 'roll': sfx('roll', e.f === p ? 0.8 : near(e.f.x, e.f.y) * 0.3); spawnParts(e.f.x, e.f.y, 6, '#6a5f74', 120, 0.4, 5); break;
      case 'orb': sfx('orb', 0.7); break;
      case 'spike': sfx('spike', e.f === p ? 1 : near(e.x, e.y) * 0.5); spawnParts(e.x, e.y, 10, '#ff5a3c', 260); if (e.f === p) { fx.shake = Math.max(fx.shake, 12); fx.flash = 1; } break;
      case 'fall': sfx('fall', e.f === p ? 1 : near(e.f.x, e.f.y) * 0.6); if (near(e.f.x, e.f.y) > 0.1) floatText(e.f.x, e.f.y - 30, 'RING OUT!', '#ff9a5c', 22); break;
      case 'slam': {
        const v = near(e.x, e.y);
        sfx('bighit', e.f === p ? 1 : v * 0.6); spawnParts(e.x, e.y, 16, '#b8aec4', 300, 0.5, 5);
        if (v > 0.1) floatText(e.f.x, e.f.y - 30, 'SLAM!', '#d8c8ff', e.f === p ? 24 : 18);
        if (e.f === p || (e.f.lastHitBy === (p && p.id))) { fx.shake = Math.max(fx.shake, 12); hitstop = Math.max(hitstop, 0.08); }
        if (e.f === p) fx.flash = 1;
        break;
      }
      case 'crack': sfx('crack', 0.4); break;
      case 'collapse': sfx('collapse', 0.5); fx.shake = Math.max(fx.shake, 5); break;
      case 'galeWarn': sfx('crack', 0.25); break;
      case 'gale': sfx('collapse', 0.3); break;
      case 'ko': {
        const v = near(e.x, e.y);
        if (e.cause !== 'fall') { spawnParts(e.x, e.y, 30, '#ffcf40', 420, 0.7, 4); sfx('ko', e.f === p || e.by === p ? 1 : v * 0.5); }
        if (e.by === p) {
          const gain = Math.floor(10 + e.mass * (e.cause === 'fall' ? 0.35 : 0.2));
          floatText(p.x, p.y - fstats(p).r - 40, `KO +${gain}`, '#ffd45a', 26, 1.3);
          fx.shake = Math.max(fx.shake, 10);
        }
        if (e.f === p) {
          if (e.lost >= 0.5) floatText(e.x, e.y - e.r - 30, `-${Math.round(e.lost)} pts`, '#ff6b6b', 24, 1.6);
          if (inMatch()) {
            endLife(e, 'koth');
            respawnT = 3; spectate = e.by && e.by.alive ? e.by : null;
            const how = e.by ? (e.cause === 'fall' ? `Ring-out by ${e.by.name}` : `By ${e.by.name}`) : e.cause === 'fall' ? 'You fell' : 'Knocked out';
            $('banner').innerHTML = `${how}${world.war && e.lost >= 0.5 ? ` · −${Math.round(e.lost)} pts` : ''}<small id="bannerT"></small>`; $('banner').classList.remove('hidden');
          } else endLife(e);
        }
        break;
      }
      case 'hillWarn': toast('⛰ The hill moves soon: follow the dashed ring'); break;
      case 'hillMove': sfx('crack', 0.6); break;
      case 'king': if (e.f === p) { sfx('ach', 0.6); floatText(p.x, p.y - fstats(p).r - 40, 'KING! ×3', '#5bd4ff', 24, 1.2); } break;
      case 'hillEnd': finishMatch(); break;
      case 'teamEnd': finishTeam(); break;
      case 'warWarn': toast(`⚔ Warlord ${roman(e.wave)} rises in 3 seconds`); sfx('crack', 0.5); break;
      case 'warRise': {
        sfx('collapse', 0.8); fx.shake = Math.max(fx.shake, 8 * near(e.f.x, e.f.y) + 3);
        spawnParts(e.f.x, e.f.y, 40, '#ff5a3a', 520, 0.9, 5);
        break;
      }
      case 'warDown': {
        if (e.by === p) { world.myFells = (world.myFells || 0) + 1; floatText(p.x, p.y - fstats(p).r - 70, `WARLORD FELLED +${WAR.fell}`, '#ff8a66', 26, 1.6); sfx('ach', 0.8); }
        toast(e.by ? `⚔ ${e.by === p ? 'You' : e.by.name} felled ${e.f.name}` : `⚔ ${e.f.name} fell`);
        break;
      }
      case 'warEnd': finishWar(); break;
    }
  }
  world.events.length = 0;
}

// ---------- HUD ----------
let hudT = 0;
function updateHud(dt) {
  hudT -= dt;
  const p = world.player;
  const lb = leaderboard(world, 8);
  const crown = lb[0] ? lb[0].id : 0;
  drawMinimap(mctx, world, mm.width, p, crown);
  if (hudT > 0) return crown;
  hudT = 0.2;
  if (!p) return crown;
  let html = '';
  let mine = false;
  const K = !!world.koth, WR = !!world.war, val = (f) => Math.floor(K ? f.hill : WR ? f.wp : f.mass);
  const tc = (f) => (f.team === 0 ? ' blue' : f.team === 1 ? ' red' : '');
  lb.forEach((f, i) => { if (f === p) mine = true; html += `<li class="${f === p ? 'me' : ''}${tc(f)}"><span class="n">${i + 1}. ${esc(f.name)}</span><span>${val(f)}</span></li>`; });
  let rank = 1;
  if (K) { for (const f of world.fighters) if (f !== p && (f.hill > p.hill || (f.hill === p.hill && f.mass > p.mass))) rank++; }
  else if (WR) { for (const f of world.fighters) if (f !== p && !f.boss && (f.wp > p.wp || (f.wp === p.wp && f.mass > p.mass))) rank++; }
  else for (const f of world.fighters) if (f.alive && f !== p && f.mass > p.mass) rank++;
  if (!mine && (p.alive || K || WR)) html += `<li class="me sep"><span class="n">${rank}. ${esc(p.name)}</span><span>${val(p)}</span></li>`;
  if (world.team) {
    const T = world.team, left = Math.max(0, TEAM.dur - world.t);
    $('tag').innerHTML = `<span class="tb">Blue ${T.score[0]}</span> – <span class="tr">${T.score[1]} Red</span> · <b>${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</b> · first to ${T.target}`;
  }
  if (K) {
    const k = world.koth, left = Math.max(0, HILL.dur - world.t);
    const inHill = p.alive && Math.hypot(p.x - k.hill.x, p.y - k.hill.y) < k.hill.r;
    const st = k.over ? 'Match over' : inHill ? (k.king === p.id ? '<span class="me">KING +3/s</span>' : 'Contested +1/s') : k.king ? `${esc((world.fighters.find((f) => f.id === k.king) || {}).name || '')} holds it` : k.count ? 'Hill contested' : 'Hill is empty';
    $('tag').innerHTML = `⛰ <b>${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</b> · ${Math.floor(p.hill)} pts · ${st}`;
  }
  if (WR) {
    const k = world.war, left = Math.max(0, WAR.dur - world.t);
    const b = k.boss ? world.fighters.find((f) => f.id === k.boss) : null;
    const st = k.over ? 'Match over' : b ? `${esc(b.name)} <b>${Math.max(1, Math.ceil(b.hp / fstats(b).maxHp * 100))}%</b>` : `Next Warlord in ${Math.max(0, Math.ceil(k.nextT))}s`;
    $('tag').innerHTML = `⚔ <b>${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</b> · ${Math.floor(p.wp)} pts · ${st}`;
  }
  $('board').innerHTML = html;
  const S = fstats(p);
  $('hpfill').style.width = Math.max(0, p.hp / S.maxHp * 100) + '%';
  const mx = Math.round(S.maxHp);
  $('hptext').textContent = `${Math.min(mx, Math.max(0, Math.ceil(p.hp)))} / ${mx}`;
  $('might').textContent = Math.floor(p.mass);
  $('kos').textContent = p.rs.kos;
  $('rank').textContent = p.alive || inMatch() ? rank : '-';
  // chips are lit only when the move would actually happen now; the fill shows the cooldown coming back
  $('cdParry').classList.toggle('off', !parryReady(p)); $('cdParry').style.setProperty('--f', p.state === 'parry' ? 0 : 1 - p.parryCd / PARRY_CD);
  $('cdRoll').classList.toggle('off', !rollReady(p)); $('cdRoll').style.setProperty('--f', p.state === 'roll' ? 0 : 1 - p.rollCd / ROLL_CD);
  $('tParry').classList.toggle('off', !parryReady(p));
  $('tRoll').classList.toggle('off', !rollReady(p));
  $('ripo').classList.toggle('hidden', !(p.riposte > 0));
  return crown;
}
const inMatch = () => !!(world.koth || world.team || world.war);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- loop ----------
let crownId = 0, frames = 0, fpsT = 0;
window.__sb.perf = { fps: 0 };
function frame(now) {
  // keep the loop alive whatever happens in one frame: an error used to freeze the game until a reload
  requestAnimationFrame(frame);
  try { tick(now); } catch (err) { console.error(err); }
}
function tick(now) {
  let dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  frames++; fpsT += dt; if (fpsT >= 1) { window.__sb.perf.fps = frames / fpsT; frames = 0; fpsT = 0; }
  const running = mode === 'play' || mode === 'dead' || mode === 'menu';
  if (running) {
    if (mode === 'play') gatherInput();
    if (hitstop > 0) { hitstop -= dt; }
    else {
      acc += dt;
      let n = 0;
      while (acc >= DT && n < 5) {
        stepWorld(world, DT); n++; acc -= DT;
        handleEvents();
        if (mode === 'play' && world.player) { world.player.input.swing = mouse.down || keys.has('j') || tin.swing; world.player.input.parry = world.player.input.roll = false; }
        if (hitstop > 0) { acc = 0; break; }
      }
      if (n === 5) acc = 0;
    }
    updateFx(dt);
    if (mode === 'play' && inMatch() && world.player && !world.player.alive && respawnT > 0) {
      respawnT -= dt;
      const bt = $('bannerT'); if (bt) bt.textContent = `Back in ${Math.max(1, Math.ceil(respawnT))}… ${world.war ? 'a knockout costs 15% of your points' : 'your points are kept'}`;
      if (respawnT <= 0) { respawnPlayer(world); $('banner').classList.add('hidden'); spectate = null; cam.x = world.player.x; cam.y = world.player.y; }
    }
    if (mode === 'play') {
      achTimer -= dt; if (achTimer <= 0) { achTimer = 0.5; checkFeats(); }
      tickHint(dt);
    }
  }
  // camera focus
  let focus = null;
  if (mode === 'play' || mode === 'pause') focus = world.player.alive || !spectate || !spectate.alive ? world.player : spectate;
  else if (mode === 'dead') focus = spectate && spectate.alive ? spectate : null;
  else { const lb = leaderboard(world, 1); focus = lb[0] || null; }
  if (focus || mode !== 'dead') render(ctx, world, W, H, dpr, { focus, shake: save.shake, crown: crownId });
  else render(ctx, world, W, H, dpr, { focus: null, shake: save.shake, crown: crownId });
  if (mode !== 'menu') crownId = updateHud(dt);
  else crownId = (leaderboard(world, 1)[0] || {}).id || 0;
}

refreshMenu();
showScreen('menu');
if (!save.seenHelp) { save.seenHelp = true; persist(); }
requestAnimationFrame(frame);
