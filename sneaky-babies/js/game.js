// game.js: Sneaky Babies. Crawl from room to room, make a mess, and don't get spotted.
// The rooms are in rooms.js, the babies are in babies.js, the buttons are in controls.js.
// The first thing this file does is install the switch-bounce filter, BEFORE any other key listener exists.
import { installDebounce } from './debounce.js';
import { initInput, held, clearHeld, labelFor, colorFor, toggleFullscreen, currentDevice } from './controls.js';
import { sfx, unlockAudio, setMusic, isMusicOn, duckMusic } from './audio.js';
import * as A from './art.js';
import { skyBG, titleHouse, nursery, bubbleTitle } from './scenes.js';
import { buildBG, FLOOR_Y } from './levels.js';
import { GAME_ROOMS, basketEyes, DUCTS, MESS, TABLE_TOP, tallGate, coverBack, coverFront, squeezeFront, pouf, gate, bottle } from './rooms.js';
import { save, persist, eraseSave, hasProgress } from './save.js';

installDebounce(window);

const VW = 960, VH = 540;
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const DPR = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
cv.width = VW * DPR; cv.height = VH * DPR;

const { INK, rr, ell, txt, line, poly, star, heart, BABIES } = A;
// ---------- numbers to play with ----------
const CRAWL = 190, TURBO = 330, TUMMY = 105;             // speeds, in pixels per second
const HOP = 570, GRAV = 2000;                            // babies can only do little hops
const SPACING = 60, BOX_W = 96, BOX_H = 62, POUF_H = 48;
const GUARD = {   // range: how far they see. rate: how fast they notice you (1 = one second)
  mom:    { speed: 70, range: 290, rate: 0.95, pauseT: 1.7 },
  dad:    { speed: 62, range: 270, rate: 0.9, pauseT: 2 },
  sis:    { speed: 96, range: 220, rate: 0.85, pauseT: 1.3 },   // big sister: quick, but she can't see as far
  gran:   { speed: 0, range: 420, rate: 6, pauseT: 0 },         // never blinks, never looks away. You can NOT get past her
  dog:    { speed: 115, range: 0, rate: 0, pauseT: 0.8 },       // asleep until a noise. He won't tell on you, but he LICKS
  roomba: { speed: 90, range: 0, rate: 0, pauseT: 0.5 },        // can't see at all: hop over it
};
const PEOPLE = ['mom', 'dad', 'sis', 'gran'];
const LOOK = { mom: {}, dad: { hair: '#5b4034', shirt: '#ec7180', dad: true, noBun: true, noMug: true }, sis: { hair: '#c9793f', robe: '#a9dcc6', noMug: true, scrunch: '#ec7180' } };
const SIZE = { mom: .8, dad: .86, sis: .58, gran: .9 };
const CAUGHT = { gran: 'Oh no you don\'t, sweetie pie!', mom: 'Gotcha, little one! Back you go!', dad: 'Whoa there, speedy! Back you go!', sis: 'MOOOM! The babies are out!' };
const KEYS = Object.keys(BABIES);
const clock = () => performance.now() / 1000;

let S = null;          // game state
let mode = 'title';    // title | howto | card | play | trans | caught | paused | duct | home | win
let menuIdx = 0, pauseFrom = 'play', toastMsg = null, lastT = performance.now();
let fontsReady = false;

const jobs = F => F.things.filter(t => t.type === 'job');
const jobsLeft = F => jobs(F).filter(t => !t.done);
const bonusTotal = () => S.rooms.reduce((n, F) => n + F.things.filter(t => t.type === 'bonus').length, 0);

function saveGame() { const s = S.stats; save.at = { ri: S.ri, stats: { ...s, done: [...s.done] } }; persist(); }   // so leaving never loses your place
function newGame(resume = false) {
  const rooms = GAME_ROOMS();
  for (const F of rooms) F.things = F.things.filter(t => t.type !== 'rescue' || !save.crew.includes(t.baby));   // friends you already let out stay with you
  S = {
    rooms, ri: 0, F: null, camX: 0, parts: [], trail: [], crew: save.crew.map(k => BABIES[k]),
    L: { x: 0, y: FLOOR_Y, vx: 0, vy: 0, dir: 1, onGround: true, crouch: false, coyote: 0, buf: 0, ph: 0, sq: 0, stun: 0, safe: 0 },
    stats: { caught: 0, time: 0, bonus: 0, rescued: 0, jobs: 0, bottles: 0, rattles: 0, done: [] },
    dark: 0, duct: null,
    caughtBy: null, timer: 0, trans: null, homeT: 0, banner: 0, snug: 0,
  };
  rooms.forEach(setupRoom);
  const at = resume && save.at;
  if (at && rooms[at.ri]) {
    S.stats = { ...S.stats, ...at.stats, done: [...at.stats.done] };
    // the laundry basket always starts right side up and full, even after a reload
    const folded = S.stats.done.filter(id => !id.startsWith('laundry')); S.stats.jobs -= S.stats.done.length - folded.length; S.stats.done = folded;
    for (const F of rooms) { for (const t of F.things) t.done = S.stats.done.includes(t.id + F.name); F.done = !jobsLeft(F).length; }
    enterRoom(at.ri);
    if (at.ri > 0) toast(`Welcome back! Picking up in room ${at.ri + 1}.`, 3);
  } else enterRoom(0);
}
function setupRoom(F) {
  F.platforms = []; F.hides = []; F.done = false;
  for (const p of F.poufs) F.platforms.push({ x: p.x, w: p.w, y: FLOOR_Y - POUF_H, kind: 'none' });
  for (const b of F.boxes) {
    F.platforms.push({ x: b.x - BOX_W / 2, w: BOX_W, y: FLOOR_Y - BOX_H, kind: 'none' });
    F.hides.push({ x0: b.x - BOX_W / 2 - 14, x1: b.x + BOX_W / 2 + 14, what: b.kind === 'basket' ? 'in the basket' : 'in the box', box: b });
  }
  for (const t of F.things) Object.assign(t, { done: false, n: 0, wob: 0, doneAt: 0 });
  F.bottles.forEach(b => { b.got = false; });
}
function enterRoom(i) {
  S.ri = i; const F = S.F = S.rooms[i];
  if (!F.bg) F.bg = buildBG(F, DPR);
  F.guardsLive = F.guards.map(g => ({ ...GUARD[g.type], ...g, state: g.type === 'dog' ? 'sleep' : g.type === 'gran' ? 'sit' : 'patrol', sus: 0, t: 0, tx: 0, ph: 0, flip: 0, awake: 0 }));
  if (F.done) for (const g of F.guardsLive) g.rate *= 0.6;
  for (const t of F.things) if (!t.done) t.n = 0;
  S.dark = 0;
  Object.assign(S.L, { x: F.entry, y: FLOOR_Y, vx: 0, vy: 0, dir: 1, onGround: true, crouch: false, buf: 0, stun: 0, safe: 0, tuck: null });
  S.trail = [{ x: S.L.x, y: S.L.y, dir: 1, crouch: false, air: false, cum: 0 }];
  S.camX = clamp(S.L.x - VW / 2, 0, F.W - VW); S.parts = []; S.banner = 4.2; S.nag = 0;
  saveGame();
}

// ---------- input ----------
initInput({
  onPress: a => { unlockAudio(); press(a); },
  onFocusLost: () => { if (['play', 'trans', 'duct'].includes(mode)) pause(); },
});

function pause() { if (mode === 'paused') return; pauseFrom = mode; mode = 'paused'; menuIdx = 0; clearHeld(); duckMusic(true); }
function resume() { mode = pauseFrom; duckMusic(false); lastT = performance.now(); }

async function fullscreen() { const ok = await toggleFullscreen(); if (!ok) toast('Full screen is not allowed here. Open the game in its own tab.', 3); }
// Escape / COIN on the title screen: tell the Williams Arcade page (if we are inside it) to close the game
function exitToArcade() { window.parent.postMessage({ type: 'williams-arcade:exit' }, '*'); }
function music() { setMusic(!isMusicOn()); toast(isMusicOn() ? 'Music on' : 'Music off', 1.2); }

function menuMove(a, n) { if (a === 'up') { menuIdx = (menuIdx + n - 1) % n; sfx.move(); } if (a === 'down') { menuIdx = (menuIdx + 1) % n; sfx.move(); } }

let eraseAsk = false;
const TITLE_ITEMS = () => [save.at ? 'Keep playing' : 'Play', 'How to play', 'Full screen', ...(hasProgress() ? [eraseAsk ? 'Really erase it all?' : 'Start over'] : [])];
const PAUSE_ITEMS = () => ['Keep playing', 'Restart this room', document.fullscreenElement ? 'Leave full screen' : 'Full screen', isMusicOn() ? 'Music: on' : 'Music: off', 'Quit to title'];
function toTitle() { mode = 'title'; menuIdx = 0; eraseAsk = false; duckMusic(false); }
function restartRoom() {
  const F = S.F, back = F.things.filter(t => t.done && t.type !== 'rescue');
  S.stats.done = S.stats.done.filter(id => !back.some(t => t.id + F.name === id));
  S.stats.jobs -= back.filter(t => t.type === 'job').length; S.stats.bonus -= back.filter(t => t.type === 'bonus').length;
  for (const t of back) Object.assign(t, { done: false, n: 0, doneAt: 0 });
  S.stats.bottles -= F.bottles.filter(b => b.got).length; F.bottles.forEach(b => { b.got = false; }); F.done = false;
  enterRoom(S.ri); mode = 'play'; duckMusic(false);
}

function press(a) {
  if (a === 'fullscreen') { fullscreen(); return; }
  if (a === 'music') { music(); return; }
  switch (mode) {
    case 'title':
      menuMove(a, TITLE_ITEMS().length); if (a === 'up' || a === 'down') eraseAsk = false;
      if (a === 'main' || a === 'start') {
        sfx.choose();
        const it = a === 'start' ? 'Play' : TITLE_ITEMS()[menuIdx];
        if (it === 'Start over') { eraseAsk = true; break; }
        if (/^Really/.test(it)) { eraseSave(); S = null; menuIdx = 0; }
        eraseAsk = false;
        if (/lay(ing)?$/.test(it) && it !== 'How to play') { newGame(true); if (save.seen.sight) mode = 'play'; else { save.seen.sight = true; persist(); mode = 'card'; } }
        if (it === 'How to play') mode = 'howto';
        if (it === 'Full screen') fullscreen();
      }
      if (a === 'coin') exitToArcade();
      break;
    case 'howto': if (['second', 'coin', 'main', 'start'].includes(a)) { sfx.choose(); mode = 'title'; } break;
    case 'card':
      if (a === 'main' || a === 'start') { sfx.choose(); mode = 'play'; }
      if (a === 'second' || a === 'coin') toTitle();
      break;
    case 'play': playPress(a); break;
    case 'duct': if (a === 'start' || a === 'coin') pause(); if (a === 'second') poof(); if (a === 'giggle') { sfx.giggle(); toast('hee hee hee... (it echoes)', 1.4); } break;
    case 'trans': case 'caught': if (a === 'start' || a === 'coin') pause(); break;
    case 'home':
      if (a === 'start' || a === 'coin') pause();
      if (a === 'main') mode = 'win';
      break;
    case 'paused': {
      const items = PAUSE_ITEMS();
      menuMove(a, items.length);
      if (a === 'second' || a === 'coin' || a === 'start') { resume(); break; }
      if (a === 'main') {
        sfx.choose();
        const it = items[menuIdx];
        if (it === 'Keep playing') resume();
        else if (it === 'Restart this room') { if (pauseFrom === 'home') resume(); else if (pauseFrom === 'trans') resume(); else restartRoom(); }
        else if (/full screen/i.test(it)) fullscreen();
        else if (/^Music/.test(it)) music();
        else toTitle();
      }
      break;
    }
    case 'win':
      if (a === 'main' || a === 'start' || a === 'coin') { sfx.choose(); toTitle(); }
      if (a === 'second') { sfx.choose(); newGame(); mode = 'play'; }
      break;
  }
}
function playPress(a) {
  const L = S.L;
  if (a === 'start' || a === 'coin') { pause(); return; }
  if (L.stun > 0) return;
  if (L.tuck) {   // under the basket: S climbs out (and S gets back in)
    if (clock() - Math.max(L.tuck.doneAt, L.tuck.flipAt || 0) > .6) {
      if (a === 'second') { L.tuck.wob = .3; L.tuck = null; sfx.pop(); return; }
      if (['left', 'right', 'main', 'up'].includes(a)) { L.tuck.wob = .25; sfx.swat(); }   // it just wiggles
    }
    if (a === 'giggle') { sfx.giggle(); word(L.x, L.y - 80, 'hee hee!'); makeNoise(L.x, 300); }
    return;
  }
  if (a === 'down' || a === 'second') { const t = basketNear(); if (t) { tuckUnder(t); return; } }
  if (a === 'main') L.buf = 0.12;
  if (a === 'second') interact();
  if (a === 'giggle') { sfx.giggle(); word(L.x + L.dir * 30, L.y - 64, 'hee hee!'); makeNoise(L.x, 300); }
}

// ---------- mouse / trackpad: click any menu item or button ----------
let hits = [];
function addHit(x, y, w, h, fn, i) { hits.push({ x, y, w, h, fn, i }); }
function hitAt(e) {
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * VW, y = (e.clientY - r.top) / r.height * VH;
  for (let k = hits.length - 1; k >= 0; k--) { const h = hits[k]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; }
  return null;
}
cv.addEventListener('pointermove', e => {
  const h = hitAt(e);
  cv.style.cursor = h || ['card', 'howto', 'home'].includes(mode) ? 'pointer' : 'default';
  if (h && h.i !== undefined && h.i !== menuIdx) { menuIdx = h.i; sfx.move(); }
});
cv.addEventListener('pointerdown', e => {
  unlockAudio();
  const h = hitAt(e);
  if (h) { if (h.i !== undefined) menuIdx = h.i; h.fn(); return; }
  if (['card', 'howto', 'home'].includes(mode)) press('main');
});

// ---------- helpers ----------
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function toast(text, t = 2) { toastMsg = { text, t }; }
function word(x, y, text, big) { S.parts.push({ x, y, vy: -40, t: 0, life: 1.4, text, big }); }
function puff(x, y, n = 8) { for (let i = 0; i < n; i++) S.parts.push({ x, y, vx: (Math.random() - .5) * 220, vy: -Math.random() * 220, t: 0, life: .9, star: Math.random() < .5 }); }

function dust(x, y, n) { for (let i = 0; i < n; i++) S.parts.push({ x: x + (Math.random() - .5) * 20, y: y - 4, vx: (Math.random() - .5) * 120, vy: -Math.random() * 90, t: 0, life: .45, dust: true }); }
const under = x => S.F.covers.find(t => x > t.x + 4 && x < t.x + t.w - 4);                 // under a table?
const squeezeAt = x => S.F.squeezes.find(q => x > q.x - 8 && x < q.x + q.w + 8);          // in a tummy-only spot?
const hideAt = x => S.F.hides.find(h => x > h.x0 && x < h.x1);                             // next to a basket or box?
const basketNear = () => { const L = S.L, t = S.F.things.find(t => t.art === 'laundry' && t.done && Math.abs(t.x - L.x) < 110), o = t && nearThing(); return t && L.onGround && L.y === FLOOR_Y && !(o && Math.abs(o.x - L.x) < Math.abs(t.x - L.x)) ? t : null; };
function tuckUnder(t) {   // flip the laundry basket over the whole crew. They stay hidden until you move
  const L = S.L; L.tuck = t; L.vx = 0; L.buf = 0; t.dir = Math.sign(t.x - L.x) || L.dir;
  if (clock() - t.doneAt > .1) { t.flipAt = clock(); sfx.jump(); setTimeout(() => sfx.land(), 450); }
}
const safeHere = L => !!(L.tuck || under(L.x) || squeezeAt(L.x) || (L.crouch && L.onGround && hideAt(L.x)));

function trailPoint(d) {
  const T = S.trail, target = T[T.length - 1].cum - d;
  for (let i = T.length - 1; i >= 0; i--) if (T[i].cum <= target) return T[i];
  return T[0];
}
function crewMembers() {   // the leader, then everybody crawling along behind in a line
  const L = S.L, list = [{ x: L.x, y: L.y, dir: L.dir, crouch: L.crouch, air: !L.onGround, col: S.crew[0], ph: L.ph }];
  for (let i = 1; i < S.crew.length; i++) { const p = trailPoint(i * SPACING); list.push({ x: p.x, y: p.y, dir: p.dir, crouch: p.crouch, air: p.air, col: S.crew[i], ph: L.ph + i }); }
  const lead = safeHere(L);
  for (let i = 1; i < list.length; i++) { const m = list[i]; m.x += (L.x + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 14 - m.x) * S.snug; if (S.snug > 0.5) { m.y = L.y; m.crouch = true; m.air = false; } }
  for (const m of list) m.hidden = lead || !!under(m.x) || !!squeezeAt(m.x);
  return list;
}

function nearThing() {
  const L = S.L; let best = null, bd = 1e9;
  for (const t of S.F.things) { const fun = ['toy', 'secret'].includes(t.type), dx = Math.abs(t.x - L.x), far = dx + (fun ? 25 : 0); if (!t.done && dx < (fun ? 56 : 82) && far < bd) { best = t; bd = far; } }
  return best;
}
function interact() {
  const t = nearThing(), L = S.L;
  if (!t) { sfx.swat(); return; }
  if (t.type === 'toy') { playToy(t); return; }
  if (t.type === 'secret') { pokeSecret(t); return; }
  if (t.zoom) { t.wob = .35; sfx.swat(); toast(`Too sturdy! Back up, hold ${labelFor('zoom')} and zoom right through it!`, 2.6); return; }
  t.n++; t.wob = .35; t.dir = Math.sign(t.x - L.x) || L.dir;
  if (t.n < t.taps) { sfx[t.tapSound || 'swat'](); word(t.x + (Math.random() - .5) * 40, t.y - t.h, t.tapWord || 'bop!'); if (t.tapNoise) makeNoise(t.x, t.tapNoise); return; }
  finishThing(t);
}
// toys: no points, just fun. But a clever baby can use them to trick a grown-up...
function playToy(t) {
  const L = S.L; t.n++; t.wob = .4;
  if (t.art === 'lamp') { sfx.pop(); S.dark = S.dark > 0 ? 0 : 9; word(t.x, t.y - 215, 'click!'); if (S.dark) toast('Lights out! Grown-ups can\'t see as far in the dark.', 2.6); }
  if (t.art === 'bunny') { sfx.squeak(); word(t.x, t.y - 80, 'squeaky!'); makeNoise(t.x, 260); }
  if (t.art === 'piano') { sfx.note(t.n); word(t.x + (Math.random() - .5) * 40, t.y - 60, '\u266a', true); makeNoise(t.x, 320); }
  if (t.art === 'jack') { t.pop = 1.6; sfx.boing(); word(t.x, t.y - 150, 'BOING!', true); makeNoise(t.x, 480); }
  if (t.art === 'ball') { sfx.jump(); t.vx = (Math.sign(t.x - L.x) || L.dir) * 420; t.rolling = true; }
}
function stepToys(dt) {
  const F = S.F; S.dark = Math.max(0, S.dark - dt);
  for (const t of F.things) {
    if (t.pop > 0) t.pop -= dt; if (t.vent && t.vent.wob > 0) t.vent.wob -= dt / 2;
    if (!t.rolling) continue;
    const stops = [30, F.exit.x - 80, ...(F.walls || []).flatMap(w => [w - 62, w + 62])], nx = t.x + t.vx * dt;
    const hit = stops.some(s => (t.x - s) * (nx - s) < 0); if (hit) { t.vx *= -.6; sfx.land(); } else { t.x = nx; t.roll = (t.roll || 0) + t.vx * dt; }
    t.vx -= Math.sign(t.vx) * 190 * dt; if (Math.abs(t.vx) < 12) { t.rolling = false; word(t.x, t.y - 50, 'bump!'); makeNoise(t.x, 340); }
  }
}
// ---------- the secret vents ----------
function pokeSecret(t) {
  const v = t.vent;
  if (!t.stage) { t.stage = 1; t.fellAt = clock(); sfx.crash(); word(t.x, t.y - 110, 'FLOMP!', true); puff(t.x, t.y - 40, 9); makeNoise(t.x, 260); setTimeout(() => { sfx.gate(); toast('Whoa. What is THAT?', 2.4); }, 600); return; }
  if (!v.open) { v.pops++; v.wob = .3; sfx.clatter(); word(t.x + (Math.random() - .5) * 40, t.y - 74, ['clink!', 'clank!', 'rattle!'][v.pops % 3]); if (v.pops >= 4) { v.open = true; sfx.pop(); word(t.x, t.y - 100, 'POP!', true); puff(t.x, t.y - 30, 8); } return; }
  // crawl in!
  const map = DUCTS[v.map], find = ch => { for (let r = 0; r < map.length; r++) { const c = map[r].indexOf(ch); if (c >= 0) return [c, r]; } };
  const out = t.x === v.to, at = find(out ? 'E' : 'S');
  v.cells = v.cells || map.map(r => [...r]);          // dust bunnies you poofed stay poofed
  S.duct = { v, c: at[0], r: at[1], fc: at[0], fr: at[1], k: 1, dir: out ? -1 : 1, ph: 0, path: [at], nag: 0, find };
  S.parts = []; S.banner = 0; sfx.climb(); mode = 'duct'; if (!save.seen.duct) { save.seen.duct = true; toast('A secret vent! Find the way out the other side.', 3.4); }
}
const ductOpen = (D, c, r) => { const row = D.v.cells[r]; return !!row && row[c] !== undefined && row[c] !== '#'; };
function poof() {   // blow away a dust bunny next to you
  const D = S.duct; let any = false;
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (ductOpen(D, D.c + a, D.r + b) && D.v.cells[D.r + b][D.c + a] === 'd') { D.v.cells[D.r + b][D.c + a] = '.'; any = true; const [x, y] = ductXY(D.c + a, D.r + b); word(x, y - 20, 'ACHOO!', true); puff(x, y, 8); }
  if (any) sfx.achoo(); else sfx.swat();
}
function stepDuct(dt) {
  const D = S.duct; S.stats.time += dt; stepParts(dt); D.nag -= dt;
  const want = held('left') ? [-1, 0] : held('right') ? [1, 0] : held('up') ? [0, -1] : held('down') ? [0, 1] : null;
  if (D.k < 1) { D.k = Math.min(1, D.k + dt * (held('zoom') ? 7.5 : 5)); D.ph += dt * 13; if (D.k < 1) return; arrive(D); if (mode !== 'duct') return; }
  if (!want) return;
  const pick = [want, ...(held('up') ? [[0, -1]] : []), ...(held('down') ? [[0, 1]] : [])].find(([a, b]) => ductOpen(D, D.c + a, D.r + b)); if (!pick) return;
  if (D.v.cells[D.r + pick[1]][D.c + pick[0]] === 'd') { if (D.nag <= 0) { D.nag = 2.6; sfx.nope(); toast(`A dust bunny! Press ${labelFor('second')} to blow it away.`, 2.4); } return; }
  D.fc = D.c; D.fr = D.r; D.c += pick[0]; D.r += pick[1]; D.k = 0; if (pick[0]) D.dir = pick[0];
  D.path.push([D.c, D.r]); if (D.path.length > 12) D.path.shift();
}
function arrive(D) {
  const ch = D.v.cells[D.r][D.c], [x, y] = ductXY(D.c, D.r);
  if (ch === 'b') { D.v.cells[D.r][D.c] = '.'; S.stats.bottles++; sfx.treat(); word(x, y - 24, '+1'); }
  if (ch === 'r') { D.v.cells[D.r][D.c] = '.'; S.stats.rattles++; sfx.rescue(); word(x, y - 30, 'GOLDEN RATTLE!', true); puff(x, y, 14); }
  if (ch === 'S' || ch === 'E') {
    const L = S.L; L.x = ch === 'S' ? D.v.x : D.v.to; Object.assign(L, { y: FLOOR_Y, vx: 0, vy: 0, onGround: true, crouch: true, safe: 1.2 });
    S.trail = [{ x: L.x, y: L.y, dir: L.dir, crouch: true, air: false, cum: 0 }]; S.camX = clamp(L.x - VW / 2, 0, S.F.W - VW); S.parts = []; S.duct = null; S.grace = 1.2; D.v.open = true; mode = 'play'; sfx.pop();
  }
}
function finishThing(t) {
  const F = S.F; t.done = true; t.doneAt = clock(); S.stats.done.push(t.id + F.name);
  if (t.type === 'rescue') {
    if (S.crew.length < 4) { S.crew.push(BABIES[t.baby]); save.crew = S.crew.map(c => KEYS.find(k => BABIES[k] === c)); }
    S.stats.rescued++; sfx.rescue(); puff(t.x, t.y - 40, 14); toast('A new baby joined your crew!', 2.4); saveGame(); return;
  }
  sfx[t.sound](); word(t.x, t.y - t.h, t.word, true); puff(t.x, t.y - 40, 9); if (t.noise) makeNoise(t.x + (t.art === 'laundry' ? 100 : 0), t.noise);   // Mom stops beside the basket, so you can see the eyes
  if (t.type === 'job') {
    S.stats.jobs++; F.done = !jobsLeft(F).length;
    if (F.done) setTimeout(() => { sfx.gate(); toast(F.last ? 'Mess complete! Hurry back to your crib!' : 'The baby gate is open!', 2.8); }, 700);
  } else S.stats.bonus++;
  if (t.art === 'laundry') tuckUnder(t);   // it lands right on top of you!
  saveGame();
}
function leaveRoom() {
  sfx.climb();
  if (S.F.last) { save.beaten = true; save.best = Math.max(save.best, score().total); save.at = null; persist(); S.trans = { t: 0, to: 'home', swapped: false }; }
  else S.trans = { t: 0, to: S.ri + 1, swapped: false };
  mode = 'trans';
}
function makeNoise(x, r) {   // grown-ups come to look. Hide before they get there!
  for (const g of S.F.guardsLive) {
    if (g.type === 'roomba' || Math.abs(g.x - x) > r) continue;
    if (g.type === 'dog') { if (g.state === 'sleep') { g.state = 'wake'; g.t = 0.9; g.awake = 7; g.tx = clamp(x, g.a, g.b); sfx.wake(); } continue; }
    if (g.type === 'gran') continue;   // Grandma is not falling for that
    const W = S.F.walls || [], lo = Math.max(80, ...W.filter(w => w < g.x).map(w => w + 80)), hi = Math.min(S.F.W - 160, ...W.filter(w => w > g.x).map(w => w - 80));
    if (x < lo - 80 || x > hi + 80) continue;   // locked gates stop grown-ups too
    g.state = 'investigate'; g.tx = clamp(x, lo, hi);
  }
}
function caught(g) {
  if (mode !== 'play') return;
  mode = 'caught'; S.caughtBy = g; S.timer = 2.6; S.stats.caught++;
  sfx.alert(); setTimeout(() => sfx.caught(), 350); duckMusic(true);
}

// ---------- update ----------
function update(dt) {
  if (toastMsg) { toastMsg.t -= dt; if (toastMsg.t <= 0) toastMsg = null; }
  if (mode === 'play') { if (S.banner > 0) S.banner -= dt; S.stats.time += dt; stepLeader(dt); if (mode === 'play') stepWorld(dt); }
  else if (mode === 'duct') stepDuct(dt);
  else if (mode === 'caught') { stepParts(dt); S.timer -= dt; if (S.timer <= 0) { enterRoom(S.ri); S.banner = 0; mode = 'play'; duckMusic(false); toast('Back to the door. Your mess is still there!', 2.6); } }
  else if (mode === 'trans') {
    const N = S.trans; N.t += dt;
    if (N.t > 0.5 && !N.swapped) { N.swapped = true; if (N.to === 'home') S.homeT = 0; else enterRoom(N.to); }
    if (N.t > 1.1) { mode = N.to === 'home' ? 'home' : 'play'; if (mode === 'home') sfx.win(); }
  } else if (mode === 'home') { S.homeT += dt; if (S.homeT > 11) mode = 'win'; }
}
function stepLeader(dt) {
  const L = S.L, F = S.F;
  if (L.tuck) {   // slide to the middle of the basket and stay put
    const k = Math.min(1, dt * 9); L.x += (L.tuck.x - L.x) * k; L.y = FLOOR_Y; L.vx = L.vy = 0; L.crouch = L.onGround = true; S.snug += (1 - S.snug) * k;
    const e = S.trail[S.trail.length - 1]; S.trail.push({ x: L.x, y: L.y, dir: L.dir, crouch: true, air: false, cum: e.cum + Math.abs(L.x - e.x) }); if (S.trail.length > 800) S.trail.shift();
    S.camX += (clamp(L.x - VW * 0.45 + L.dir * 70, 0, F.W - VW) - S.camX) * Math.min(1, dt * 4); return;
  }
  L.stun = Math.max(0, L.stun - dt); L.safe = Math.max(0, L.safe - dt); L.sq -= dt; S.nag -= dt;
  const stunned = L.stun > 0, down = !stunned && held('down'), inSq = squeezeAt(L.x);
  const mv = stunned ? 0 : (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
  L.crouch = L.onGround && (down || !!inSq);          // inside a tunnel you stay on your tummy
  const zoom = held('zoom') && !L.crouch && !stunned;
  L.vx += (mv * (L.crouch ? TUMMY : zoom ? TURBO : CRAWL) - L.vx) * Math.min(1, dt * (L.onGround ? 18 : 8));
  if (mv) L.dir = mv;
  L.coyote = L.onGround ? 0.09 : L.coyote - dt; L.buf -= dt;
  if (L.buf > 0 && L.coyote > 0 && !inSq) { L.buf = 0; L.coyote = 0; L.vy = -HOP; L.onGround = false; L.crouch = false; sfx.jump(); dust(L.x, L.y, 4); }
  if (L.vy < 0 && !held('main')) L.vy += GRAV * 1.2 * dt;
  L.vy = Math.min(L.vy + GRAV * dt, 1100);
  // low spots: only a baby on their tummy fits
  let nx = clamp(L.x + L.vx * dt, 24, F.W - 24);
  if (!inSq && !L.crouch) { const q = squeezeAt(nx); if (q) { nx = L.x; L.vx = 0; if (S.nag <= 0) { S.nag = 2.5; toast(`Hold ${labelFor('down')} to wriggle through on your tummy!`, 2.4); } } }
  for (const w of F.walls || []) if (Math.abs(nx - w) < 62) { nx = L.x < w ? w - 62 : w + 62; L.vx = 0; if (S.nag <= 0) { S.nag = 4; sfx.nope(); toast('Locked tight! There has to be another way... do you feel a breeze?', 3.4); } }
  const gran = F.guardsLive.find(g => g.type === 'gran'); if (gran && !S.metGran && gran.x - nx < 480 && nx < gran.x) { S.metGran = true; toast('Uh-oh. Grandma sees EVERYTHING. Find another way around!', 3.6); }
  L.x = nx;
  const prev = L.y; L.y += L.vy * dt;
  if (L.vy < 0 && under(L.x) && L.y - 58 < TABLE_TOP + 20) { L.y = Math.max(L.y, TABLE_TOP + 78); L.vy = 60; if (S.nag <= 0) { S.nag = 1; word(L.x, L.y - 60, 'bonk!'); sfx.swat(); } }   // gentle bump on the table
  const was = L.onGround; L.onGround = false;
  const land = () => { if (!was && L.vy > 400) { sfx.land(); dust(L.x, L.y, 5); } L.vy = 0; L.onGround = true; };
  if (L.vy >= 0) {
    if (L.y >= FLOOR_Y) { L.y = FLOOR_Y; land(); }
    else for (const p of F.platforms) if (L.x > p.x - 6 && L.x < p.x + p.w + 6 && prev <= p.y + 1 && L.y >= p.y) {
      if (down && hideAt(L.x)) continue;              // slide down into the basket
      L.y = p.y; land(); break;
    }
  }
  if (L.onGround && Math.abs(L.vx) > 20) L.ph += dt * Math.abs(L.vx) * 0.075;
  if (L.onGround && L.y === FLOOR_Y && !L.crouch && Math.abs(L.vx) > 60 && L.sq <= 0 && F.squeaks.some(s => L.x > s.x0 && L.x < s.x1)) { L.sq = 0.6; sfx.squeak(); word(L.x, L.y - 64, 'squeak!'); makeNoise(L.x, 330); }
  // turbo is fast but noisy, and it's the best way to smash a tower
  L.pat = (L.pat || 0) - dt;
  if (zoom && L.onGround && Math.abs(L.vx) > CRAWL + 40) {
    if (L.pat <= 0) { L.pat = 0.45; sfx.land(); word(L.x - L.dir * 20, L.y - 56, 'pat pat'); makeNoise(L.x, 170); dust(L.x - L.dir * 14, L.y, 2); }
    const t = F.things.find(t => t.ram && !t.done && Math.abs(t.x - L.x) < 44); if (t) { t.dir = L.dir; finishThing(t); }
  }
  for (const b of F.bottles) if (!b.got && Math.abs(b.x - L.x) < 32 && Math.abs(b.y - (L.y - 26)) < 42) { b.got = true; S.stats.bottles++; sfx.treat(); S.parts.push({ x: b.x, y: b.y, vy: -60, t: 0, life: .7, text: '+1' }); }
  S.snug += ((L.crouch && hideAt(L.x) ? 1 : 0) - S.snug) * Math.min(1, dt * 10);
  const T = S.trail, last = T[T.length - 1], d = Math.hypot(L.x - last.x, L.y - last.y);
  if (d >= 3) { T.push({ x: L.x, y: L.y, dir: L.dir, crouch: L.crouch, air: !L.onGround, cum: last.cum + d }); if (T.length > 800) T.splice(0, T.length - 800); }
  else { last.crouch = L.crouch; last.dir = L.dir; last.air = !L.onGround; }
  S.camX += (clamp(L.x - VW * 0.45 + L.dir * 70, 0, F.W - VW) - S.camX) * Math.min(1, dt * 4);
  // the way out: just crawl through the doorway
  if (L.x > F.exit.x - (F.done ? 10 : 66)) {
    if (F.done) leaveRoom();
    else { L.x = F.exit.x - 66; L.vx = 0; if (S.nag <= 0) { S.nag = 2.6; sfx.nope(); toast('Mischief first: ' + jobsLeft(F)[0].label, 2.4); } }
  }
}
function stepWorld(dt) {
  const F = S.F, L = S.L; stepToys(dt); S.grace = Math.max(0, (S.grace || 0) - dt);
  for (const t of F.things) t.wob = Math.max(0, t.wob - dt);
  for (const g of F.guardsLive) { updGuard(g, dt); if (mode !== 'play') return; }
  for (const g of F.guardsLive) if (L.stun <= 0 && L.safe <= 0 && !safeHere(L) && L.y > FLOOR_Y - 26 && Math.abs(L.x - g.x) < 42) {
    if (g.type === 'roomba') { L.stun = .9; L.safe = 2.4; L.vx = Math.sign(L.x - g.x || 1) * 240; L.vy = -240; L.onGround = false; sfx.beep(); word(L.x, L.y - 70, 'boop!', true); toast('Boop! Hop over the robot vacuum.', 2.2); }
    if (g.type === 'dog' && !['sleep', 'wake'].includes(g.state)) { L.stun = 1.3; L.safe = 4; L.vx = 0; sfx.lick(); sfx.giggle(); word(L.x, L.y - 70, 'SLUUURP! Hee hee!', true); makeNoise(L.x, 420); g.state = 'home'; }
  }
  stepParts(dt);
}
function stepParts(dt) {
  for (const p of S.parts) { p.t += dt; if (p.vx !== undefined) { p.vy += 500 * dt; p.x += p.vx * dt; } p.y += p.vy * dt; }
  S.parts = S.parts.filter(p => p.t < p.life);
}
function updGuard(g, dt) {
  const person = PEOPLE.includes(g.type);
  if (g.type === 'dog') {
    if (g.state === 'sleep') return;
    if (g.state === 'wake') { g.t -= dt; if (g.t <= 0) g.state = 'investigate'; return; }
    g.awake -= dt; if (g.awake <= 0) g.state = 'home';
  }
  if (person) {   // they only see what is in front of them, and never what is under a table
    const sees = !(S.grace > 0) && crewMembers().some(m => !m.hidden && Math.abs(m.x - g.x) < g.range * (S.dark > 0 && g.type !== 'gran' ? .5 : 1) && (m.x - g.x) * g.dir > -10);
    if (sees) { if (g.sus === 0) sfx.huh(); g.sus += dt * g.rate; } else g.sus = Math.max(0, g.sus - dt * 0.7);
    if (g.sus >= 1) { g.sus = 1; caught(g); return; }
    if (g.sus > 0.02 && sees) return;   // stops to stare
  }
  let target = null, spd = g.speed;
  if (g.state === 'patrol') target = g.dir > 0 ? g.b : g.a;
  else if (g.state === 'pause') { g.t -= dt; if (g.t <= 0) { g.state = 'patrol'; g.dir = g.x >= (g.a + g.b) / 2 ? -1 : 1; } }
  else if (g.state === 'investigate') { target = g.tx; spd *= 1.6; }
  else if (g.state === 'look') { g.t -= dt; g.flip -= dt; if (g.flip <= 0) { g.dir *= -1; g.flip = 0.9; } if (g.t <= 0) { g.state = 'patrol'; g.dir = g.x >= (g.a + g.b) / 2 ? -1 : 1; } }
  else if (g.state === 'home') target = g.bed;
  if (target === null) return;
  const d = target - g.x;
  if (Math.abs(d) <= spd * dt + 1) {
    g.x = target;
    if (g.state === 'patrol') { g.state = 'pause'; g.t = g.pauseT; }
    else if (g.state === 'investigate') { g.state = 'look'; g.t = 2.6; g.flip = 0.9; }
    else if (g.state === 'home') g.state = 'sleep';
  } else { g.dir = Math.sign(d); g.x += g.dir * spd * dt; g.ph += dt * 9; }
}

// ---------- drawing ----------
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
  hits = [];
  if (!fontsReady) { ctx.fillStyle = '#cdbfe0'; ctx.fillRect(0, 0, VW, VH); return; }
  if (mode === 'title') drawTitle();
  else if (mode === 'howto') drawHowto();
  else if (mode === 'card') drawCard();
  else if (mode === 'win') drawWin();
  else if (mode === 'home' || (mode === 'trans' && S.trans.to === 'home' && S.trans.swapped) || (mode === 'paused' && pauseFrom === 'home')) drawHome();
  else if (mode === 'duct' || (mode === 'paused' && pauseFrom === 'duct')) drawDuct();
  else drawPlay();
  if (mode === 'trans') { const t = S.trans.t; ctx.fillStyle = `rgba(42,33,64,${t < .5 ? t / .5 : Math.max(0, 1 - (t - .5) / .6)})`; ctx.fillRect(0, 0, VW, VH); }
  if (mode === 'paused') drawPause();
  if (['play', 'caught', 'trans', 'duct'].includes(mode)) { drawBanner(); drawToast(); }
}
function drawToast() {
  if (!toastMsg) return;
  ctx.font = '700 20px Fredoka, sans-serif'; const w = ctx.measureText(toastMsg.text).width + 48, ty = mode === 'duct' ? 454 : S.banner > 0 ? 306 : 128;
  ctx.globalAlpha = Math.min(1, toastMsg.t * 3);
  rr(ctx, VW / 2 - w / 2, ty, w, 44, 22, '#fffaf0', 4.5); txt(ctx, toastMsg.text, VW / 2, ty + 23, 20, INK, 'center', 700);
  ctx.globalAlpha = 1;
}
function drawBanner() {   // the room's mischief, big, the moment you arrive
  if (S.banner <= 0 || (mode === 'trans' && !S.trans.swapped)) return;
  const F = S.F, J = jobs(F), h = 104 + J.length * 38;
  ctx.globalAlpha = clamp(Math.min(S.banner * 2.5, (4.2 - S.banner) * 5 + .2), 0, 1);
  rr(ctx, VW / 2 - 290, 84, 580, h, 34, '#fffaf0', 6);
  txt(ctx, F.name, VW / 2, 110, 19, '#6d5560', 'center', 700); 
  J.forEach((t, i) => { star(ctx, VW / 2 - 250, 146 + i * 38, 13, '#fbd97c', 4); txt(ctx, t.label, VW / 2 - 224, 148 + i * 38, 28, INK, 'left', 700); });
  txt(ctx, F.tip, VW / 2, 84 + h - 26, 17, '#e8697d', 'center', 700);
  ctx.globalAlpha = 1;
}

function drawPlay() {
  const F = S.F, cam = Math.round(S.camX), now = clock();
  ctx.drawImage(F.bg, cam * DPR, 0, VW * DPR, VH * DPR, 0, 0, VW, VH);
  ctx.save(); ctx.translate(-cam, 0);
  if (!F.done) gate(ctx, F.exit.x); else star(ctx, F.exit.x, 210 + Math.sin(now * 4) * 6, 14, '#fbd97c', 4);
  txt(ctx, F.last ? 'CRIB' : 'NEXT', F.exit.x, 288, 17, INK, 'center', 700);
  for (const w of F.walls || []) tallGate(ctx, w);
  for (const t of F.covers) coverBack(ctx, t);
  for (const p of F.poufs) pouf(ctx, p);
  for (const t of F.things) {
    t.draw(ctx, t, now);
    if (!t.done && (t.type === 'job' || t.type === 'bonus')) star(ctx, t.x, t.y - t.h - 14 + Math.sin(now * 4 + t.x) * 4, t.type === 'job' ? 12 : 9, t.type === 'job' ? '#fbd97c' : '#fff', 3);
  }
  for (const b of F.boxes) A.hideBox(ctx, b.x, FLOOR_Y, BOX_W, BOX_H, b.kind);
  for (const b of F.bottles) if (!b.got) bottle(ctx, b.x, b.y + Math.sin(now * 4 + b.x * .05) * 3, 1);
  for (const g of F.guardsLive) if (g.type === 'roomba') A.roomba(ctx, g.x, FLOOR_Y + 4, .6);
  drawCrew(now);
  for (const t of F.covers) coverFront(ctx, t);
  for (const q of F.squeezes) squeezeFront(ctx, q);
  if (S.dark > 0) { ctx.globalAlpha = Math.min(1, S.dark * 2); ctx.fillStyle = 'rgba(34,24,78,.42)'; ctx.fillRect(cam, 0, VW, VH); ctx.globalAlpha = 1; }
  for (const g of F.guardsLive) if (g.type !== 'roomba') drawGuard(g, now);   // grown-ups walk in front of everything
  const L = S.L;
  if (safeHere(L)) { const y = L.tuck || (hideAt(L.x) && L.crouch) ? FLOOR_Y - 108 : squeezeAt(L.x) ? FLOOR_Y - 140 : TABLE_TOP - 40; ctx.font = '700 17px Fredoka, sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.textAlign = 'center'; ctx.strokeText('hidden!', L.x, y); txt(ctx, 'hidden!', L.x, y, 17, '#6d5560', 'center', 700); }
  if (mode === 'caught') speech(S.caughtBy);
  drawParts();
  ctx.restore();
  drawHUD();
}
function drawCrew(now) {
  const crew = crewMembers(), L = S.L, h = L.crouch && L.onGround && hideAt(L.x);
  const tuck = L.tuck, landed = tuck && now - Math.max(tuck.doneAt, tuck.flipAt || 0) > .5;
  if (landed) {   // under the laundry basket: nothing shows but two eyes, and they watch the closest grown-up
    const t = tuck, near = S.F.guardsLive.filter(g => PEOPLE.includes(g.type)).sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0];
    basketEyes(ctx, t.x, FLOOR_Y, near ? clamp((near.x - t.x) / 120, -1, 1) : 0, now);
    return;
  }
  if (h) {
    const b = h.box, n = Math.min(3, crew.length), bob = Math.sin(now * 2) * 1.5;
    crew.slice(0, n).forEach((m, i) => A.babyPeek(ctx, b.x + (i - (n - 1) / 2) * 28, FLOOR_Y - BOX_H - 7 + bob, m.col));
    A.hideBox(ctx, b.x, FLOOR_Y, BOX_W, BOX_H, b.kind);
    return;
  }
  const moving = Math.abs(L.vx) > 20;
  for (let i = crew.length - 1; i >= 0; i--) {   // back of the line first
    const m = crew[i];
    A.babyCrawl(ctx, m.x, m.y, i === 0 ? .82 : .74, m.col, m.dir, m.air ? 'jump' : m.crouch ? 'crouch' : moving ? 'walk' : 'stand', m.ph * 1.6);
  }
  if (tuck) tuck.draw(ctx, tuck, now);   // the basket comes down over them
  if (L.stun > 0) for (let k = 0; k < 3; k++) { const a = now * 5 + k * 2.1; heart(ctx, L.x + Math.cos(a) * 26, L.y - 70 + Math.sin(a) * 7, 6, '#f6a9ba', 2.5); }
}
function drawParts() {
  // particles
  for (const p of S.parts) {
    const a = 1 - p.t / p.life; ctx.globalAlpha = Math.max(0, a);
    if (p.text) { ctx.font = `700 ${p.big ? 30 : 18}px Fredoka, sans-serif`; ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.textAlign = 'center'; ctx.strokeText(p.text, p.x, p.y); txt(ctx, p.text, p.x, p.y, p.big ? 30 : 18, INK, 'center', 700); }
    else if (p.dust) ell(ctx, p.x, p.y, 6 * a + 2, 5 * a + 2, '#f4ecf8', 2);
    else if (p.star) star(ctx, p.x, p.y, 7, '#fbd97c', 2.5); else heart(ctx, p.x, p.y, 6, '#f6a9ba', 2);
    ctx.globalAlpha = 1;
  }
}

function drawGuard(g, now) {
  const y = FLOOR_Y;
  if (g.type === 'dog') {
    if (g.state === 'sleep') { A.dog(ctx, g.x, y - 4, .5, true); return; }
    A.dogSide(ctx, g.x, y, .8, g.dir, ['investigate', 'home'].includes(g.state) ? g.ph : 0); return;
  }
  // where they are looking: a soft glow on the floor ahead
  const range = g.range * (S.dark > 0 && g.type !== 'gran' ? .5 : 1), cx = g.x + g.dir * range * 0.5, r = range * 0.55, gg = ctx.createRadialGradient(cx, y, 4, cx, y, r);
  gg.addColorStop(0, g.sus > 0 ? 'rgba(255,170,110,.65)' : 'rgba(255,236,150,.6)'); gg.addColorStop(1, 'rgba(255,236,150,0)');
  ctx.save(); ctx.translate(cx, y); ctx.scale(1, .14); ctx.translate(-cx, -y); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(cx, y, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  const walking = ['patrol', 'investigate'].includes(g.state) && g.sus <= 0.02, s = SIZE[g.type];
  if (g.type === 'gran') A.grandma(ctx, g.x, y, .8, g.dir, false, g.sus >= 1 ? 'shout' : 'smile', Math.sin(now * 1.6) * .03);
  else A.chibi(ctx, g.x, y - (walking ? Math.abs(Math.sin(g.ph)) * 4 : 0), s, g.dir, g.sus >= 1 ? 'shout' : 'smile', LOOK[g.type]);
  const hy = y - 190 * s - 8;
  if (g.sus > 0 || g.state === 'pause') A.meterBubble(ctx, g.x + 24, hy, g.sus, g.sus <= 0);
  else if (['investigate', 'look'].includes(g.state)) A.bubble(ctx, g.x + 24, hy, '?', .8);
}
// inside the vents
const CELL = 68, ductXY = (c, r) => [38 + c * CELL + CELL / 2, 112 + r * CELL + CELL / 2];
function drawDuct() {
  const D = S.duct, now = clock(), g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#3a2f57'); g.addColorStop(1, '#2a2140'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  const cells = D.v.cells, each = f => cells.forEach((row, r) => row.forEach((ch, c) => { if (ch !== '#') f(ch, c, r, ...ductXY(c, r)); }));
  for (const [grow, col] of [[7, INK], [3, '#8d93b8'], [-3, '#b9bfdc']]) { ctx.fillStyle = col; each((ch, c, r, x, y) => { const h = CELL / 2 - 6 + grow; ctx.fillRect(x - h, y - h, h * 2, h * 2); if (ductOpen(D, c + 1, r)) ctx.fillRect(x, y - h, CELL, h * 2); if (ductOpen(D, c, r + 1)) { ctx.fillRect(x - h, y, h * 2, CELL); if (ductOpen(D, c + 1, r) && ductOpen(D, c + 1, r + 1)) ctx.fillRect(x, y, CELL, CELL); } }); }
  each((ch, c, r, x, y) => {
    for (const [a, b] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) ell(ctx, x + a, y + b, 1.8, 1.8, '#8d93b8', 0);
    if ((c * 3 + r * 5) % 7 === 0 && ch === '.') { ctx.fillStyle = 'rgba(255,236,150,.55)'; for (let i = -12; i <= 12; i += 8) ctx.fillRect(x + i - 2, y + 12, 4, 12); }   // light from the room below
    if (ch === 'b') bottle(ctx, x, y + Math.sin(now * 4 + c) * 3, 1);
    if (ch === 'r') { A.glow(ctx, x, y, 34, 'rgba(255,240,160,.9)'); line(ctx, [[x, y], [x, y + 20]], 7, '#f2b655'); ell(ctx, x, y - 6, 12, 12, '#fbd97c', 4.4); star(ctx, x, y - 6, 6, '#fff', 0); }
    if (ch === 'd') { const q = Math.sin(now * 3 + c) * 2; for (const [a, b, s] of [[-10, 6, 12], [10, 6, 12], [0, -4, 15], [-6, -18, 5], [6, -18, 5]]) ell(ctx, x + a, y + b + q, s, s, '#d9d4e8', 4); for (const m of [-5, 5]) ell(ctx, x + m, y - 4 + q, 2, 2.6, INK, 0); }
    if (ch === 'S' || ch === 'E') { rr(ctx, x - 25, y - 25, 50, 50, 8, '#ffe9b0', 4.6); txt(ctx, ch === 'S' ? 'IN' : 'OUT', x, y + 1, 18, INK, 'center', 700); }
  });
  const at = i => { const P = D.path, j = P.length - 1 - i, b = P[Math.max(0, j)], a = P[Math.max(0, j - 1)]; return ductXY(a[0] + (b[0] - a[0]) * D.k, a[1] + (b[1] - a[1]) * D.k); };
  for (let i = S.crew.length - 1; i >= 0; i--) { const [x, y] = at(i), [bx] = at(i + 1); A.babyCrawl(ctx, x, y + 22, .62, S.crew[i], i === 0 || bx === x ? D.dir : Math.sign(x - bx), D.k < 1 ? 'walk' : 'stand', D.ph + i); }
  drawParts();
  txt(ctx, 'The Secret Vent', VW / 2, 52, 38, '#fffaf0', 'center', 700);
  txt(ctx, `${moveName()}: crawl any way   \u00b7   ${labelFor('second')}: blow away dust bunnies   \u00b7   Golden rattles: ${S.stats.rattles} of ${DUCTS.length}`, VW / 2, 518, 16, '#dcd2ef', 'center', 700);
}

function speech(g) {
  const s = CAUGHT[g.type];
  ctx.font = '700 20px Fredoka, sans-serif';
  const w = ctx.measureText(s).width + 40, x = clamp(g.x, S.camX + w / 2 + 10, S.camX + VW - w / 2 - 10), y = 218;
  rr(ctx, x - w / 2, y - 26, w, 52, 26, '#fff', 4.5); txt(ctx, s, x, y + 1, 20, INK, 'center', 700);
}
function headIcon(x, y, col) { ctx.save(); ctx.beginPath(); ctx.arc(x, y, 21, 0, Math.PI * 2); ctx.clip(); A.babySit(ctx, x, y + 28, .44, col); ctx.restore(); }

function drawHUD() {
  const F = S.F;
  rr(ctx, 14, 14, 186, 52, 26, '#fffaf0', 4.5);
  for (let i = 0; i < 4; i++) { const x = 44 + i * 42; if (S.crew[i]) headIcon(x, 41, S.crew[i]); else ell(ctx, x, 40, 14, 14, null, 3); }
  rr(ctx, 208, 20, 104, 36, 18, '#fffaf0', 4); bottle(ctx, 234, 41, .9); txt(ctx, `x ${S.stats.bottles}`, 256, 39, 18, INK, 'left', 700);
  rr(ctx, 320, 20, 60, 36, 18, '#fffaf0', 4); rr(ctx, 339, 29, 7, 18, 2, INK, 0); rr(ctx, 352, 29, 7, 18, 2, INK, 0);
  if (mode === 'play') addHit(320, 20, 60, 36, () => pause());
  rr(ctx, 388, 18, 132, 40, 20, '#fffaf0', 4.5); txt(ctx, `Room ${S.ri + 1} of ${S.rooms.length}`, 454, 39, 17, INK, 'center', 700);
  // mischief list
  const J = jobs(F), bonus = F.things.filter(t => t.type === 'bonus');
  ctx.font = '700 16px Fredoka, sans-serif'; const all = [...J, ...bonus], jw = Math.max(...all.map(t => ctx.measureText(t.label).width)) + 66;
  rr(ctx, VW - 14 - jw, 14, jw, 18 + all.length * 23, 18, '#fffaf0', 4.5);
  all.forEach((t, i) => {
    const y = 35 + i * 23, x = VW - jw; rr(ctx, x, y - 9, 17, 17, 4, '#fff', 3); if (t.done) line(ctx, [[x + 3, y], [x + 8, y + 5], [x + 17, y - 7]], 3.8, '#ff5a5f');
    star(ctx, x + 31, y, 6, t.type === 'job' ? '#fbd97c' : '#fff', 2.6); txt(ctx, t.label, x + 43, y + 1, 16, t.done ? '#a8949a' : INK, 'left', t.type === 'job' ? 700 : 600);
  });
  if (mode !== 'play') return;
  const t = nearThing(), L = S.L, h = hideAt(L.x);
  const say = t && t.type === 'secret' && t.stage ? (t.vent.open ? 'crawl into the vent' : 'pull on the vent cover') : t && t.verb;
  const bk = !L.tuck && basketNear();
  if (L.tuck) A.prompt(ctx, VW / 2, 446, colorFor('second'), labelFor('second'), 'climb out');
  else if (bk) A.prompt(ctx, VW / 2, 446, colorFor('second'), labelFor('second'), 'hide under the basket');
  else if (t && t.zoom) A.prompt(ctx, VW / 2, 446, colorFor('zoom'), 'Hold ' + labelFor('zoom'), 'and zoom through it!');
  else if (t) A.prompt(ctx, VW / 2, 446, colorFor('second'), labelFor('second'), say + (t.taps > 1 ? `  (${t.taps - t.n} to go)` : ''));
  else if (h && !L.crouch) A.prompt(ctx, VW / 2, 446, '#d9d4e8', 'Hold ' + labelFor('down'), 'to hide ' + h.what);
  drawControlsBar();
}

// always-on reminder of what every button does, in the names of whatever you're playing with
function moveName() { const d = currentDevice(); return d === 'keys' ? 'Arrows' : d === 'stick' ? 'Stick' : 'Stick / arrows'; }
function drawControlsBar() {
  const items = [
    [null, moveName(), 'crawl'], [colorFor('main'), labelFor('main'), 'hop'], [colorFor('second'), labelFor('second'), 'mischief'],
    [colorFor('zoom'), 'Hold ' + labelFor('zoom'), 'turbo'], [colorFor('giggle'), labelFor('giggle'), 'giggle'],
    [null, 'Down', 'tummy / hide'], ['#fff', labelFor('start'), 'pause'],
  ];
  ctx.font = '700 13px Fredoka, sans-serif';
  const parts = items.map(([c, k, f]) => ({ c, k, f, w: (c ? 16 : 0) + ctx.measureText(k + ' ' + f).width + 18 }));
  const total = parts.reduce((a, p) => a + p.w, 0) + 20;
  const sc = Math.min(1, (VW - 20) / total);
  ctx.save(); ctx.translate(VW / 2, 0); ctx.scale(sc, 1); ctx.translate(-total / 2, 0);
  rr(ctx, 0, 500, total, 30, 15, 'rgba(255,250,240,.92)', 3.5);
  let x = 12;
  for (const p of parts) {
    if (p.c) { ell(ctx, x + 7, 515, 6.5, 6.5, p.c, 2.5); x += 16; }
    txt(ctx, p.k, x, 516, 13, INK, 'left', 700); const kw = ctx.measureText(p.k + ' ').width;
    txt(ctx, p.f, x + kw, 516, 13, '#7a6670', 'left', 600); x += p.w - (p.c ? 16 : 0);
  }
  ctx.restore();
}

function menu(items, x, y, w = 300, gap = 58) {
  items.forEach((it, i) => {
    const sel = i === menuIdx, yy = y + i * gap;
    rr(ctx, x - w / 2, yy, w, 46, 23, sel ? '#f6a9ba' : '#fffaf0', sel ? 5 : 3.5);
    if (sel) { A.babyCrawl(ctx, x - w / 2 - 34, yy + 38, .5, BABIES.leader, 1, 'stand'); }
    txt(ctx, it, x, yy + 24, 21, INK, 'center', sel ? 700 : 600);
    addHit(x - w / 2, yy, w, 46, () => press('main'), i);
  });
}

function drawTitle() {
  skyBG(ctx, VW, VH); titleHouse(ctx, VW, VH);
  bubbleTitle(ctx, 'Sneaky', 50, 92, 92); bubbleTitle(ctx, 'Babies', 50, 178, 92, '#ffd9df');
  A.babyCrawl(ctx, 516, 486, 1.15, BABIES.leader, 1, 'stand'); A.babyCrawl(ctx, 416, 488, 1.02, BABIES.follower, 1, 'stand');
  menu(TITLE_ITEMS(), 230, 240, 280);
  txt(ctx, `${labelFor('main')} to choose   \u00b7   ${labelFor('start')} to start   \u00b7   or click`, 30, 512, 16, INK, 'left', 700);
}
function stickButton(x, y, col, label, fn) { ell(ctx, x, y, 22, 22, col, 4.5); ell(ctx, x - 6, y - 7, 6, 4, 'rgba(255,255,255,.5)', 0); if (fn) txt(ctx, fn, x, y + 38, 14, INK, 'center', 700); }
function drawHowto() {
  ctx.fillStyle = '#cdbfe0'; ctx.fillRect(0, 0, VW, VH); A.sparkles(ctx, VW, VH, 16);
  txt(ctx, 'How to play', VW / 2, 44, 36, INK, 'center', 700);
  rr(ctx, 30, 80, 900, 300, 26, '#c9cbd6', 5);
  ell(ctx, 150, 250, 40, 40, '#333', 0); ell(ctx, 150, 214, 32, 32, '#ff5a5f', 5); ell(ctx, 140, 202, 9, 6, 'rgba(255,255,255,.6)', 0);
  txt(ctx, 'Stick: crawl', 150, 318, 15, INK, 'center', 700); txt(ctx, 'down: tummy & hide', 150, 338, 14, INK, 'center', 600); 
  stickButton(260, 130, '#fff', 'Player', 'Pause'); stickButton(340, 120, '#fff', 'COIN', 'Pause / back');
  txt(ctx, 'COIN', 340, 121, 11, INK, 'center', 700); ell(ctx, 260, 130, 6, 10, INK, 0);
  const top = [['#ff5a5f', 'Music'], ['#5b8def', ''], ['#3fcfb4', ''], ['#ffd23f', 'Full screen']];
  const bot = [['#ff5a5f', 'Hop'], ['#5b8def', 'Mischief'], ['#3fcfb4', 'Giggle'], ['#ffd23f', 'Turbo (hold)']];
  top.forEach(([c, f], i) => stickButton(470 + i * 100, 170 - i * 12, c, '', f));
  bot.forEach(([c, f], i) => stickButton(440 + i * 100, 270 - i * 12, c, '', f));
  txt(ctx, 'Top row', 880, 175, 13, '#5a4a52', 'right', 700); txt(ctx, 'Bottom row', 880, 275, 13, '#5a4a52', 'right', 700);
  rr(ctx, 60, 388, 840, 34, 17, '#fffaf0', 3.5);
  txt(ctx, 'On a keyboard:  Arrows crawl  ·  A hop  ·  S mischief  ·  D giggle  ·  hold F turbo  ·  Enter pause', VW / 2, 406, 16, INK, 'center', 700);
  const lines = ['Do the gold-star mischief in each room. That opens the baby gate to the next room.', 'Grown-ups only see what is in front of them. Under a table, nobody can see you!', 'Noise brings them over. Giggle to trick them, then hide. Turbo right into towers to smash them.'];
  lines.forEach((l, i) => txt(ctx, l, VW / 2, 444 + i * 24, 16, INK, 'center', 600));
  txt(ctx, `${labelFor('second')} or click: back`, VW / 2, 522, 15, '#6d5560', 'center', 700);
}

function drawCard() {
  ctx.fillStyle = '#cdbfe0'; ctx.fillRect(0, 0, VW, VH);
  ctx.save(); ctx.translate(0, 20); A.drawG(ctx); ctx.restore();
  A.prompt(ctx, VW / 2, 474, colorFor('main'), labelFor('main'), "let's sneak!");
}

// the ending: everybody crawls back into the crib and looks very, very innocent
function crib(back) {
  const x = 420, w = 360, y = 250;
  if (back) { rr(ctx, x, y - 10, w, 150, 10, '#fff3d2', 5); for (let bx = x + 20; bx < x + w - 10; bx += 28) rr(ctx, bx, y - 6, 8, 120, 4, '#fffdf8', 3.4); return; }
  rr(ctx, x + 6, y + 122, w - 12, 34, 8, '#fbd97c', 4.6); for (let bx = x + 20; bx < x + w - 10; bx += 28) rr(ctx, bx, y + 74, 9, 90, 4, '#fffdf8', 3.6);
  rr(ctx, x - 4, y + 66, w + 8, 16, 8, '#f6a9ba', 5); rr(ctx, x, y + 156, w, 16, 7, '#fffdf8', 4.8);
  for (const l of [-10, w - 10]) { rr(ctx, x + l, y - 24, 20, 236, 8, '#fffdf8', 5); ell(ctx, x + l + 10, y - 28, 11, 11, '#ec7180', 4.4); }
}
function drawHome() {
  const t = S.homeT, n = S.crew.length, now = clock(); nursery(ctx, VW, VH); crib(true);
  const inBed = i => t > 2.2 + i * .45;
  S.crew.forEach((k, i) => { if (inBed(i)) A.babySit(ctx, 600 - (n - 1) * 40 + i * 80, 346, .84, k, t > 4.6 ? 'sleep' : 'happy'); });
  crib(false);
  S.crew.forEach((k, i) => { if (!inBed(i)) A.babyCrawl(ctx, Math.min(396, -40 - i * 90 + t * 210), 470, .95, k, 1, 'walk', t * 13 + i); });
  if (t > 5) for (let i = 0; i < 3; i++) txt(ctx, 'z', 700 + i * 22, 270 - i * 24 + Math.sin(now * 2 + i) * 4, 20 + i * 5, INK, 'center', 700);
  if (t > 6) { A.chibi(ctx, 190 - Math.max(0, 6.7 - t) * 320, 462, 1.05, 1, 'smile'); if (t > 7) { rr(ctx, 70, 176, 330, 52, 26, '#fff', 4.5); txt(ctx, 'Aww. They slept the whole time!', 235, 203, 20, INK, 'center', 700); } }
  txt(ctx, t < 4.6 ? 'Quick! Back in the crib!' : 'Shhh... act natural.', VW / 2 + 120, 120, 36, INK, 'center', 700);
  txt(ctx, `${labelFor('main')}: next`, VW - 20, 524, 14, '#6d5560', 'right', 700);
}

function score() {
  const s = S.stats, timeBonus = Math.max(0, Math.round(900 - s.time));
  return { total: Math.max(0, s.bottles * 10 + s.jobs * 100 + s.bonus * 75 + s.rescued * 150 + (s.rattles || 0) * 150 - s.caught * 50 + timeBonus), timeBonus };
}
function drawWin() {
  ctx.fillStyle = '#fde4ec'; ctx.fillRect(0, 0, VW, VH); A.sparkles(ctx, VW, VH, 20);
  A.chibi(ctx, 150, 470, 1.35, 0, 'shout', {});
  ctx.font = '700 58px Fredoka, sans-serif'; ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.strokeText('WHO DID THIS?!', 560, 76); txt(ctx, 'WHO DID THIS?!', 560, 76, 58, '#fbd97c', 'center', 700);
  const s = S.stats, all = [...new Set(s.done.map(id => MESS[id.match(/^[a-z]+/)[0]]).filter(Boolean))];
  const lines = all.length > 5 ? [...all.slice(0, 4), `...and ${all.length - 4} more messes!`] : all;
  if (s.rescued) lines.push('And why are there MORE babies in this crib now?!');
  rr(ctx, 300, 108, 600, Math.max(64, lines.length * 26 + 22), 20, '#fffaf0', 4.5);
  lines.forEach((l, i) => txt(ctx, '• ' + l, 322, 132 + i * 26, 17, INK, 'left', 600));
  const sc = score(), y0 = 136 + Math.max(64, lines.length * 26 + 22);
  const rows = [['Milk bottles', s.bottles * 10], ['Mischief jobs', s.jobs * 100], [`Bonus mischief (${s.bonus} of ${bonusTotal()})`, s.bonus * 75], ['Friends let out', s.rescued * 150], [`Golden rattles (${s.rattles || 0} of ${DUCTS.length})`, (s.rattles || 0) * 150], [`Times caught (${s.caught})`, -s.caught * 50], ['Speed bonus', sc.timeBonus]];
  rows.forEach(([k, v], i) => { txt(ctx, k, 360, y0 + i * 21, 16, '#6d5560', 'left', 600); txt(ctx, (v >= 0 ? '+' : '') + v, 700, y0 + i * 21, 16, INK, 'right', 700); });
  const rating = sc.total >= 2300 ? 'Legendary Sneaky Babies' : sc.total >= 1500 ? 'Certified Menaces' : 'Tiny Troublemakers';
  txt(ctx, `Score ${sc.total}: ${rating}`, 560, y0 + rows.length * 21 + 10, 24, INK, 'center', 700);
  S.crew.forEach((c, i) => A.babySit(ctx, 815 + i * 50 - (S.crew.length - 1) * 25, 424, .58, c, 'happy'));
  const b1 = `${labelFor('main')}: title screen`, b2 = `${labelFor('second')}: play again`;
  ctx.font = '700 16px Fredoka, sans-serif'; const w1 = ctx.measureText(b1).width + 36, w2 = ctx.measureText(b2).width + 36;
  rr(ctx, 560 - w1 - 8, 504, w1, 32, 16, '#f6a9ba', 4); txt(ctx, b1, 560 - 8 - w1 / 2, 520, 16, INK, 'center', 700);
  rr(ctx, 568, 504, w2, 32, 16, '#fffaf0', 4); txt(ctx, b2, 568 + w2 / 2, 520, 16, INK, 'center', 700);
  addHit(560 - w1 - 8, 504, w1, 32, () => press('main')); addHit(568, 504, w2, 32, () => press('second'));
}

function drawPause() {
  ctx.fillStyle = 'rgba(42,33,64,.55)'; ctx.fillRect(0, 0, VW, VH);
  rr(ctx, VW / 2 - 200, 70, 400, 400, 28, '#fffaf0', 5);
  txt(ctx, 'Paused', VW / 2, 112, 32, INK, 'center', 700);
  menu(PAUSE_ITEMS(), VW / 2, 140, 300, 51);
  txt(ctx, `${labelFor('second')}, ${labelFor('start')} or ${labelFor('coin')}: keep playing`, VW / 2, 457, 14, '#6d5560', 'center', 700);
}

// ---------- loop ----------
let acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (mode !== 'paused') { acc += dt; while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; } }
  draw();
  requestAnimationFrame(frame);
}
Promise.race([document.fonts.load('700 20px Fredoka').then(() => document.fonts.load('600 20px Fredoka')), new Promise(r => setTimeout(r, 2500))])
  .finally(() => { fontsReady = true; });
requestAnimationFrame(frame);

// for automated testing
window.__sneaky = { get mode() { return mode; }, set mode(m) { mode = m; }, get S() { return S; }, press, save, DUCTS, newGame, enterRoom, update };
