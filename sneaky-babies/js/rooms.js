// rooms.js: every room in the house. This is the file to edit to change a room or build a new one.
// x goes left to right in pixels. The floor is at G. One screen is 960 wide.
//   covers:   tables you can crawl under. Grown-ups can't see you there.
//   squeezes: low spots (couch, play tunnel). Hold Down to wriggle through on your tummy.
//   things:   mischief. type 'job' must be done to open the door, 'bonus' is extra, 'rescue' is a baby to bring along.
//             taps = how many button presses it takes. ram = a turbo crawl right into it works too.
//   guards:   who is walking around. They walk between a and b.
import * as A from './art.js';
import { FLOOR_Y as G, decor as D, windowAt } from './levels.js';
const { INK, C, V, R, E, SVG, rr, ell, line, heart, star, flower, txt } = A;

const bottles = (...pts) => pts.map(([x, y = G - 44]) => ({ x, y }));
const picture = (c, x, y, w, h, bg, f) => { A.frame(c, x, y, w, h, bg); f(x + w / 2, y + h / 2); };

/* ---------- things that fall apart ---------- */
// pieces: [x, y, draw]. Each piece flies off, falls and lies down. since = seconds since it was knocked over.
function tumble(c, t, now, pieces) {
  const since = !t.done ? -1 : t.doneAt ? now - t.doneAt : 99;
  pieces.forEach(([px, py, size, draw], i) => {
    let x = px, y = py, r = 0;
    if (since >= 0) {
      const dir = t.dir || 1, vx = dir * (20 + (i * 71) % 190) * (i % 4 === 0 ? -.5 : 1), vy = -90 - (i * 53) % 130, h = -size / 2 - py;   // h = how far to the floor
      const land = (-vy + Math.sqrt(vy * vy + 2 * 1500 * Math.max(0, h))) / 1500, q = Math.min(since, land);
      x += vx * q; y = Math.min(-size / 2, py + vy * q + 750 * q * q); r = (i % 2 ? 1 : -1) * (q / land) * (Math.PI / 2) * (1 + i % 3);
    } else if (t.wob > 0) x += Math.sin(now * 40) * t.wob * 8 * (-py / 100);
    c.save(); c.translate(t.x + x, t.y + y); c.rotate(r); draw(c); c.restore();
  });
}
const tile = (col, tri) => c => {   // see-through magnet tile
  const p = tri ? SVG('M0 -14L15 13L-15 13Z', 20) : R(-14, -14, 28, 28, 4);
  c.save(); c.globalAlpha *= .82; V(c, p, col, 0); c.restore(); V(c, p, null, 4.6);
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2; c.stroke(tri ? new Path2D('M0 -6L8 8L-8 8Z') : new Path2D('M-8 -8h16v16h-16Z'));
};
const TILES = []; { const k = ['#ff7d86', '#ffc94d', '#58c7b4', '#6aa8f0', '#b58be8'];
  for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) TILES.push([(col - 1) * 29, -15 - row * 29, 28, tile(k[(row * 2 + col) % 5])]);
  TILES.push([-29, -131, 28, tile(k[4], 1)], [29, -131, 28, tile(k[0], 1)], [0, -131, 28, tile(k[1])], [0, -160, 28, tile(k[2], 1)]); }
const brick = (w, col) => c => { for (let i = 0; i < w; i++) V(c, R(-w * 9 + i * 18 + 4, -15, 10, 7, 2), col, 3.8); V(c, R(-w * 9, -9, w * 18, 18, 3), col, 4.4); };
const BRICKS = []; { const k = [C.coral, C.butter, C.blue, C.leaf];
  [[[-45, 4], [27, 4]], [[-54, 2], [-9, 3], [45, 3]], [[-36, 4], [36, 4]], [[-54, 2], [54, 2]], [[-54, 2], [0, 3], [54, 2]], [[-54, 1], [0, 2], [54, 1]]].forEach((row, j) => row.forEach(([x, w], i) => BRICKS.push([x, -9 - j * 18, 18, brick(w, k[(i + j) % 4])]))); }
const block = (col, s) => c => { V(c, R(-14, -14, 28, 28, 5), col, 4.6); txt(c, s, 0, 1, 17, INK, 'center', 700); };
const BLOCKS = [[-30, -14, 'A', C.pink], [0, -14, 'B', C.mint], [30, -14, 'C', C.butter], [-15, -42, 'H', C.sky], [15, -42, 'I', C.lilac], [0, -70, '\u2665', C.blush]].map(([x, y, s, k]) => [x, y, 28, block(k, s)]);
const RINGS = [[0, -9, 46, C.coral], [0, -25, 38, C.butter], [0, -40, 30, C.leaf], [0, -53, 22, C.blue]].map(([x, y, w, k]) => [x, y, 16, c => V(c, R(-w / 2, -8, w, 16, 8), k, 4.6)]);

/* ---------- how each mischief looks (t.n = presses so far) ---------- */
const ART = {
  sock(c, t, now) { const chew = t.wob > 0 ? Math.sin(now * 30) * 4 : 0; c.save(); c.translate(t.x + chew, t.y); c.rotate(-.12 + chew * .02); A.sock(c, 0, -2, 1.15); c.restore(); if (t.n || t.done) for (let i = 0; i < (t.done ? 5 : t.n); i++) V(c, SVG(`M${t.x - 22 + i * 12} ${t.y - 8 - (i % 2) * 26}q5 8 0 11q-5 -3 0 -11Z`, 8), '#9fd6f5', 2.6); if (t.done) txt(c, 'soggy!', t.x + 4, t.y - 62, 16, '#6d5560', 'center', 700); },
  rings(c, t, now) { if (!t.done) V(c, R(t.x - 4, t.y - 72, 8, 72, 4), C.cream, 4); else V(c, R(t.x - 36, t.y - 9, 72, 8, 4), C.cream, 4); tumble(c, t, now, RINGS); },
  tiles(c, t, now) { tumble(c, t, now, TILES); },
  bricks(c, t, now) { tumble(c, t, now, BRICKS); },
  blocks(c, t, now) { tumble(c, t, now, BLOCKS); },
  books(c, t) {
    const k = [C.coral, C.butter, C.teal, C.lilac], out = t.done ? 4 : t.n;
    V(c, R(t.x - 62, t.y - 70, 124, 70, 6), C.terra, 5); V(c, R(t.x - 53, t.y - 61, 106, 52, 4), '#b8715a', 4, { matte: 1 });
    for (let i = out; i < 4; i++) { V(c, R(t.x - 48 + i * 25, t.y - 55, 20, 46, 3), k[i], 4); line(c, [[t.x - 44 + i * 25, t.y - 44], [t.x - 32 + i * 25, t.y - 44]], 2.6, '#fff'); }
    for (let i = 0; i < out; i++) { c.save(); c.translate(t.x - 72 + i * 46, t.y + 4 + (i % 2) * 7); c.rotate([-.1, .16, -.2, .08][i]); V(c, R(-23, -9, 46, 11, 3), k[i], 4); V(c, R(-20, -5, 40, 5, 1), '#fff', 0); c.restore(); }
  },
  tissues(c, t, now) {
    const n = t.done ? 6 : t.n;
    for (let i = 0; i < n; i++) V(c, SVG(`M${t.x - 100 + i * 38} ${t.y + 5}q4 -20 14 -10q8 -16 16 -1q12 -4 8 11Z`, 16), C.white, 4);
    V(c, R(t.x - 30, t.y - 32, 60, 32, 6), C.sky, 5); flower(c, t.x, t.y - 14, 9, C.white, C.gold, 3);
    if (!t.done) V(c, SVG(`M${t.x - 13} ${t.y - 32}q-6 -${22 + Math.sin(now * 4) * 2} 6 -18q6 -12 10 0q14 -4 9 18Z`, 16), C.white, 4.2);
  },
  pots(c, t, now) {
    const b = t.wob > 0 ? Math.abs(Math.sin(now * 30)) * 6 : 0;
    const pot = (x, y, w, h, k, lid) => { for (const m of [-1, 1]) V(c, R(x + m * (w / 2 + 5) - 7, y - h + 7, 14, 8, 4), k, 4); V(c, R(x - w / 2, y - h, w, h, [3, 3, 13, 13]), k, 5); if (lid) { V(c, SVG(`M${x - w / 2 - 3} ${y - h - b}Q${x} ${y - h - 24 - b} ${x + w / 2 + 3} ${y - h - b}Z`, 14), k, 4.6); ell(c, x, y - h - 16 - b, 5, 5, C.butter, 3.6); } };
    if (t.done) { pot(t.x - 52, t.y, 56, 36, C.coral); pot(t.x + 40, t.y, 44, 28, C.teal); c.save(); c.translate(t.x - 4, t.y - 6); c.rotate(.2); V(c, E(0, 0, 26, 6), C.coral, 4.4); c.restore(); }
    else { pot(t.x - 26, t.y, 56, 36, C.coral, 1); pot(t.x + 38, t.y, 44, 28, C.teal, 1); }
    c.save(); c.translate(t.x + 74, t.y - 4); c.rotate(-.12 - b * .06); V(c, R(-26, -3, 38, 6, 3), C.wood, 3.8); V(c, E(18, 0, 11, 7), C.wood, 3.8); c.restore();
  },
  roll(c, t) {   // a big roll of paper: every tap unrolls it more
    const n = t.done ? 3 : t.n, x1 = t.x + 14 + n * 74;
    if (n) { V(c, SVG(`M${t.x} ${t.y + 1}L${x1} ${t.y + 1}Q${x1 + 14} ${t.y + 1} ${x1 + 12} ${t.y - 9}L${x1 + 4} ${t.y - 5}L${t.x} ${t.y - 6}Z`, 12), C.white, 4); for (let x = t.x + 34; x < x1; x += 30) line(c, [[x, t.y - 5], [x, t.y]], 2.4, '#cbb9c6'); }
    const r = 24 - n * 4; V(c, E(t.x, t.y - r, r, r), C.white, 5); V(c, E(t.x, t.y - r, 8, 8), '#d9b38c', 4); if (n < 3) heart(c, t.x - r * .55, t.y - r * 1.4, 3, C.pink, 0);
  },
  banana(c, t) { if (t.done) { V(c, SVG(`M${t.x - 34} ${t.y + 3}q-6 -9 8 -9q4 -10 16 -4q12 -8 18 2q16 -3 13 5q14 0 8 6Z`, 14), '#ffe28a', 4.4); return; } const s = 1 - (t.n || 0) * .22; c.save(); c.translate(t.x, t.y); c.scale(1 + (t.n || 0) * .15, s); V(c, SVG('M-28 -22Q-20 6 14 0Q28 -4 30 -14Q8 -8 -4 -16Q-14 -22 -18 -30Q-28 -34 -28 -22Z', 16), C.butter, 5); V(c, R(-29, -36, 9, 9, 2), '#a8734f', 3.4); c.restore(); },
  laundry(c, t) {
    const pile = (x, y) => [[-34, 0, C.coral], [-8, -6, C.sky], [20, -2, C.butter], [42, 0, C.lilac]].forEach(([a, b, k], i) => V(c, SVG(`M${x + a - 24} ${y + b + 2}q-4 -22 14 -18q10 -12 20 0q18 0 14 18Z`, 20), k, 4.4));
    if (!t.done) { pile(t.x - 2, t.y - 52); c.save(); c.translate(t.x, t.y); c.rotate(t.wob > 0 ? .12 : 0); A.basket(c, 0, 0, 1); c.restore(); }
    else { c.save(); c.translate(t.x - 40, t.y - 4); c.rotate(-1.45); A.basket(c, 0, 26, 1); c.restore(); pile(t.x + 54, t.y + 2); D.socks(c, t.x + 120, t.y); }
  },
  paint(c, t) {   // washable paint and a big sheet of paper taped to the wall
    V(c, R(t.x - 64, t.y - 96, 128, 84, 4), C.white, 4.8, { matte: 1 }); for (const [a, b] of [[-64, -96], [52, -96]]) V(c, R(t.x + a - 4, t.y + b - 4, 20, 9, 2), C.butter, 3);
    const n = t.done ? 4 : t.n; [[-38, -58, C.coral], [0, -44, C.blue], [36, -62, C.leaf], [4, -76, C.lilac]].slice(0, n).forEach(([a, b, k]) => { ell(c, t.x + a, t.y + b, 9, 8, k, 0); for (let i = 0; i < 5; i++) { const g = -2.6 + i * .55; ell(c, t.x + a + Math.cos(g) * 13, t.y + b + Math.sin(g) * 13, 3.4, 3.4, k, 0); } });
    [C.coral, C.blue, C.leaf].forEach((k, i) => { V(c, R(t.x - 32 + i * 24, t.y - 14, 18, 14, 3), C.cream, 3.8); ell(c, t.x - 23 + i * 24, t.y - 14, 9, 3, k, 3); });
  },
  playpen(c, t) {   // another baby who wants to come along
    if (!t.done) { A.babySit(c, t.x, t.y - 2, .66, A.BABIES[t.baby], 'sad'); A.bubble(c, t.x + 50, t.y - 100, '!', .7); }
    V(c, R(t.x - 58, t.y - 44, 116, 10, 5), C.white, 4.4); for (let i = -52; i <= 46; i += t.done && i > -10 && i < 20 ? 60 : 14) V(c, R(t.x + i, t.y - 38, 6, 38, 3), C.white, 3.2);
    for (const m of [-60, 50]) V(c, R(t.x + m, t.y - 50, 11, 50, 5), C.pink, 4.4);
  },
};
const T = (art, type, x, label, verb, o = {}) => ({ id: art + x, art, type, x, y: G, label, verb, taps: 1, noise: 300, word: 'hee hee!', sound: 'yoink', h: 70, ...o, draw: ART[art] });
const LEGO = { taps: 1, ram: true, noise: 1300, word: 'CRASH!', sound: 'clatter', h: 130 };
const TOWER = { taps: 2, ram: true, noise: 1300, word: 'CLICK CLACK CRASH!', sound: 'clatter', tapWord: 'wobble...', h: 188 };
const friend = (x, baby) => ({ ...T('playpen', 'rescue', x, '', 'let your friend out', { h: 60 }), baby });

export const GAME_ROOMS = () => [
  {
    name: 'Room 1: The Nursery', W: 1750, tip: 'Crawl under the crib when Mom looks your way!',
    entry: 90, exit: { x: 1640 },
    rooms: [{ x0: 0, x1: 1750, pat: 'stars' }], vines: [[14, 330, 7], [1300, 1730, 0]],
    covers: [{ x: 690, w: 240, kind: 'crib' }], squeezes: [], boxes: [{ x: 1130, kind: 'basket' }], poufs: [{ x: 540, w: 96 }],
    squeaks: [], glows: [[400, 170, 240], [1200, 200, 260]],
    bottles: bottles([230], [588, G - 92], [760], [860], [1130, G - 108], [1500]),
    things: [
      T('sock', 'job', 380, 'Chew on a sock', 'chew the sock', { taps: 4, noise: 0, tapWord: 'nom nom', tapSound: 'nom', word: 'SOGGY!', sound: 'lick' }),
      T('books', 'job', 1330, 'Empty the bookshelf', 'pull out a book', { taps: 4, noise: 260, tapNoise: 0, tapWord: 'flop!', tapSound: 'fwip', word: 'flop flop flop!', sound: 'fwip', h: 86 }),
      T('rings', 'bonus', 1010, 'Topple the ring stacker', 'topple the rings', { ram: true, noise: 420, word: 'clonk clonk!', sound: 'clatter', h: 88 }),
    ],
    guards: [{ type: 'mom', x: 1250, dir: 1, a: 620, b: 1480 }],
    decorate(c) { windowAt(c, 180, 112, 130, 114); A.bunting(c, 420, 640, 90); picture(c, 1010, 130, 90, 84, C.butter, (x, y) => star(c, x, y, 20, '#fff', 4)); D.mirror(c, 1210, 150); windowAt(c, 1320, 112, 120, 110); D.rug(c, 380, 460, 150, C.pink, C.blush); D.bunny(c, 1450, G, .95); D.rug(c, 1130, 460, 150, C.gold, C.butter); A.clock(c, 90, 180); },
  },
  {
    name: 'Room 2: The Living Room', W: 2350, tip: 'Hold Down to wriggle under the couch on your tummy.',
    entry: 90, exit: { x: 2240 },
    rooms: [{ x0: 0, x1: 1230, pat: 'hearts' }, { x0: 1230, x1: 2350, pat: 'stripes' }],
    covers: [{ x: 420, w: 270, kind: 'table' }, { x: 1530, w: 230, kind: 'table' }], squeezes: [{ x: 850, w: 230, kind: 'couch' }],
    boxes: [], poufs: [{ x: 1420, w: 90 }], squeaks: [{ x0: 720, x1: 810 }], glows: [[600, 170, 240], [1650, 200, 260]],
    bottles: bottles([260], [500], [610], [920, G - 14], [1010, G - 14], [1465, G - 92], [1645], [2060]),
    things: [
      T('tiles', 'job', 1330, 'Destroy the magnet tile tower', 'push the tower', TOWER),
      T('tissues', 'job', 1880, 'Pull out all the tissues', 'pull a tissue', { taps: 6, noise: 0, tapWord: 'fwip!', tapSound: 'fwip', word: 'ALL GONE!', sound: 'fwip' }),
      T('blocks', 'bonus', 310, 'Knock down the ABC blocks', 'bonk the blocks', { ram: true, noise: 500, word: 'BONK!', sound: 'clatter', h: 104 }),
      friend(2050, 'stuck'),
    ],
    guards: [{ type: 'mom', x: 700, dir: 1, a: 470, b: 1290 }, { type: 'dad', x: 1980, dir: -1, a: 1500, b: 2120 }],
    decorate(c) { windowAt(c, 480, 112, 140, 116); A.lamp(c, 790, G); picture(c, 880, 130, 96, 100, C.mint, (x, y) => heart(c, x, y, 20, C.coral, 4)); picture(c, 1000, 146, 66, 76, C.butter, (x, y) => star(c, x, y, 16, '#fff', 4)); A.clock(c, 200, 180); windowAt(c, 1640, 112, 130, 110); D.pennants(c, 1320, 1580, 76); A.plant(c, 1160, G, .95); D.rug(c, 550, 460, 190, C.coral, C.pink); D.rug(c, 1640, 460, 180, C.teal, '#8fcfcf'); D.mirror(c, 1920, 150); D.slippers(c, 2130, G); },
  },
  {
    name: 'Room 3: The Playroom', W: 2450, tip: 'Turbo crawl right into the Legos. CRASH!',
    entry: 90, exit: { x: 2340 },
    rooms: [{ x0: 0, x1: 1050, pat: 'dots' }, { x0: 1050, x1: 2450, pat: 'stars', style: ['#fbdcc4', '#ffffff', '#a9dcc6', '#7fc0a8'] }],
    covers: [{ x: 1125, w: 260, kind: 'table' }, { x: 1995, w: 210, kind: 'table' }], squeezes: [{ x: 330, w: 280, kind: 'tunnel' }, { x: 1640, w: 200, kind: 'tunnel' }],
    boxes: [{ x: 720, kind: 'box' }], poufs: [{ x: 1410, w: 80 }], squeaks: [], glows: [[600, 200, 240], [1800, 200, 260]],
    bottles: bottles([400, G - 14], [540, G - 14], [720, G - 108], [1255], [1450, G - 92], [1740, G - 14], [2100]),
    things: [
      T('bricks', 'job', 930, 'Crash the Lego castle', 'crash the Legos', LEGO),
      T('paint', 'job', 1915, 'Paint with your hands', 'splat a handprint', { taps: 4, noise: 0, tapWord: 'splat!', tapSound: 'lick', word: 'MASTERPIECE!', sound: 'yoink', h: 110 }),
      T('blocks', 'bonus', 1565, 'Knock down the ABC blocks', 'bonk the blocks', { ram: true, noise: 500, word: 'BONK!', sound: 'clatter', h: 104 }),
      friend(220, 'midnight'),
    ],
    guards: [{ type: 'sis', x: 1100, dir: 1, a: 700, b: 1500 }, { type: 'dad', x: 2200, dir: -1, a: 1660, b: 2240 }],
    decorate(c) { windowAt(c, 130, 112, 130, 110); D.pennants(c, 330, 640, 80); picture(c, 700, 132, 86, 90, C.blush, (x, y) => star(c, x, y, 18, C.butter, 4)); windowAt(c, 860, 112, 120, 110); windowAt(c, 1640, 112, 130, 110); A.bunting(c, 1330, 1600, 80); picture(c, 1850, 130, 90, 84, C.sky, (x, y) => flower(c, x, y, 18, C.white, C.gold, 3)); D.rug(c, 930, 460, 170, C.blue, C.sky); D.rug(c, 2050, 460, 170, C.lilac, '#e4d8f3'); D.bunny(c, 2230, G, .9); D.yarn(c, 660, G, C.teal); },
  },
  {
    name: 'Room 4: The Kitchen', W: 2450, tip: 'Big noises bring grown-ups. Make a noise, then hide!',
    entry: 90, exit: { x: 2340 },
    rooms: [{ x0: 0, x1: 2450, pat: 'stripes' }], vines: [[14, 300, 7], [1000, 1300, 0], [2100, 2430, 0]],
    covers: [{ x: 420, w: 420, kind: 'dining' }, { x: 1340, w: 230, kind: 'table' }, { x: 1900, w: 210, kind: 'table' }], squeezes: [],
    boxes: [{ x: 240, kind: 'basket' }], poufs: [], squeaks: [{ x0: 890, x1: 980 }], glows: [[630, 170, 260], [1700, 200, 260]],
    bottles: bottles([240, G - 108], [480], [630], [780], [1455], [1760], [2005], [2200]),
    things: [
      T('pots', 'job', 1130, 'Bang the pots', 'BANG!', { taps: 4, noise: 1500, tapNoise: 300, tapWord: 'BANG!', tapSound: 'bang', word: 'CLANG BANG BONG!', sound: 'bang', h: 74 }),
      T('roll', 'job', 1660, 'Unroll the paper towels', 'unroll it', { taps: 3, noise: 0, tapWord: 'fwip!', tapSound: 'fwip', word: 'WHEEE!', sound: 'fwip' }),
      T('banana', 'bonus', 700, 'Squish the banana', 'squish it', { taps: 3, noise: 0, tapWord: 'squish', tapSound: 'lick', word: 'SPLAT!', sound: 'lick' }),
    ],
    guards: [{ type: 'dad', x: 1000, dir: 1, a: 360, b: 1260 }, { type: 'dog', x: 2210, bed: 2210, dir: -1, a: 1300, b: 2210 }, { type: 'roomba', x: 1700, dir: 1, a: 1590, b: 1880 }],
    decorate(c) { windowAt(c, 560, 112, 150, 116); V(c, R(900, 196, 150, 11, 5), C.terra, 4.6); D.jar(c, 922, 196, C.coral); D.mug(c, 958, 196, C.mint); D.mug(c, 986, 196, C.butter); D.jar(c, 1024, 196, C.teal); D.hook(c, 330, 170); A.clock(c, 1400, 160); windowAt(c, 1600, 112, 130, 110); D.pennants(c, 1800, 2060, 76); picture(c, 120, 140, 90, 80, C.sky, (x, y) => D.fishbowl(c, x, y + 22, .8)); D.rug(c, 630, 460, 270, C.gold, C.butter); A.dogBed(c, 2210, G, .72); },
  },
  {
    name: 'Room 5: Laundry and Big Hall', W: 2650, tip: 'Last room! Two grown-ups. Then back to your crib!',
    entry: 90, exit: { x: 2530 }, last: true,
    rooms: [{ x0: 0, x1: 1130, pat: 'dots', style: ['#cdeae0', '#ffffff', '#e8f5fb', '#a9d3e6'] }, { x0: 1130, x1: 2650, pat: 'hearts', style: ['#fdeeb4', '#f8d987', '#cfe8b8', '#9fcb8c'] }],
    covers: [{ x: 260, w: 220, kind: 'table' }, { x: 900, w: 210, kind: 'table' }, { x: 1950, w: 250, kind: 'table' }], squeezes: [{ x: 1270, w: 230, kind: 'couch' }],
    boxes: [{ x: 1840, kind: 'box' }], poufs: [], squeaks: [{ x0: 1150, x1: 1230 }], glows: [[600, 200, 260], [1900, 200, 260]],
    bottles: bottles([370], [530], [1005], [1330, G - 14], [1430, G - 14], [1840, G - 108], [2075], [2360]),
    things: [
      T('laundry', 'job', 650, 'Tip over the clean laundry', 'tip the basket', { taps: 3, ram: true, noise: 500, tapWord: 'heave!', tapSound: 'jump', word: 'FLUMP!', sound: 'land', h: 110 }),
      T('roll', 'job', 1590, 'Unroll the toilet paper', 'unroll it', { taps: 3, noise: 0, tapWord: 'fwip!', tapSound: 'fwip', word: 'WHEEE!', sound: 'fwip' }),
      T('tiles', 'job', 2310, 'Smash one more tile tower', 'push the tower', TOWER),
      T('books', 'bonus', 810, 'Empty the bookshelf', 'pull out a book', { taps: 4, noise: 0, tapNoise: 0, tapWord: 'flop!', tapSound: 'fwip', word: 'flop flop flop!', sound: 'fwip', h: 86 }),
    ],
    guards: [{ type: 'mom', x: 800, dir: 1, a: 330, b: 1080 }, { type: 'dad', x: 2100, dir: -1, a: 1560, b: 2340 }],
    decorate(c) { windowAt(c, 130, 112, 120, 106); D.hook(c, 420, 170); V(c, R(640, 196, 150, 11, 5), C.terra, 4.6); D.jar(c, 664, 196, C.sky); D.bunny(c, 712, 196, .6); D.stack(c, 760, 196, 3); windowAt(c, 880, 112, 130, 110); A.bunting(c, 1230, 1500, 80); picture(c, 1580, 130, 96, 100, C.mint, (x, y) => heart(c, x, y, 20, C.coral, 4)); windowAt(c, 1780, 112, 140, 116); A.lamp(c, 1750, G); A.clock(c, 2060, 170); D.mirror(c, 2200, 150); D.rug(c, 650, 460, 170, C.sky, '#cdeaf6'); D.rug(c, 2070, 460, 200, C.leafD, C.leaf); },
  },
];

export const MESS = {
  sock: 'Why is this sock WET?!', books: 'Every single book is on the floor!', rings: 'I just stepped on a stacking ring!',
  tiles: 'The magnet tile tower! It took an hour!', tissues: 'The tissue box is EMPTY!', blocks: 'Blocks! Blocks everywhere!',
  bricks: 'The Lego castle is in a million pieces!', paint: 'Tiny handprints? Who made tiny handprints?', pots: 'Who was playing the drums on my pots?!',
  roll: 'There is paper all down the hall!', banana: 'Something squishy got my slipper!', laundry: 'I JUST folded that laundry!',
};

/* ---------- furniture you go under. Drawn in FRONT of the babies ---------- */
export const TABLE_TOP = G - 122;
export function coverBack(c, t) { c.fillStyle = 'rgba(80,40,70,.2)'; c.fillRect(t.x + 6, t.top ?? TABLE_TOP, t.w - 12, G - TABLE_TOP); }
export function coverFront(c, t) {
  const { x, w } = t, y = TABLE_TOP;
  if (t.kind === 'crib') {
    for (let bx = x + 16; bx < x + w - 12; bx += 20) V(c, R(bx, y - 78, 7, 84, 3), C.white, 3.4);
    V(c, R(x + 6, y - 14, w - 12, 30, 6), C.butter, 4.4); V(c, R(x + 2, y + 10, w - 4, 14, 6), C.white, 4.6); V(c, R(x - 4, y - 86, w + 8, 14, 7), C.pink, 4.8);
    for (const l of [-6, w - 10]) { V(c, R(x + l, y - 94, 16, G - y + 94, [8, 8, 4, 4]), C.white, 4.8); ell(c, x + l + 8, y - 96, 8, 8, C.coral, 4); }
    return;
  }
  const cloth = t.kind === 'dining' ? C.coral : C.sky, n = Math.round(w / 26), s = (w + 12) / n;
  for (const l of t.kind === 'dining' ? [8, w / 2 - 8, w - 24] : [8, w - 24]) V(c, R(x + l, y + 10, 16, G - y - 10, [2, 2, 6, 6]), C.terraD, 4.6);
  let d = `M${x - 6} ${y + 8}L${x + w + 6} ${y + 8}L${x + w + 6} ${y + 30}`; for (let i = 0; i < n; i++) d += `q${-s / 2} 14 ${-s} 0`;
  V(c, SVG(d + 'Z', 26), cloth, 4.6, { pat: A.within(x - 8, y, w + 16, 50, A.plaid('rgba(255,255,255,.5)', 18, 5)) });
  V(c, R(x - 10, y, w + 20, 15, 7), cloth, 5);
  if (t.kind === 'dining') { D.teapot(c, x + w * .3, y); D.jar(c, x + w * .52, y, C.pink); D.mug(c, x + w * .72, y, C.blue); } else { D.mug(c, x + w * .3, y, C.coral); D.stack(c, x + w * .66, y, 2); }
}
export function squeezeFront(c, q) {
  const { x, w } = q;
  if (q.kind === 'couch') { for (const l of [4, w - 20]) V(c, R(x + l, G - 48, 16, 48, [2, 2, 6, 6]), C.terraD, 4.6); A.sofa(c, x, G - 32, w); return; }
  // stripy play tunnel with peek holes, so you can still see your babies
  const cols = [C.coral, C.butter, C.leaf, C.blue], n = Math.round(w / 36), s = w / n;
  c.save(); const holes = new Path2D(); holes.rect(x - 40, G - 120, w + 80, 140); for (let i = 0; i < n; i++) { holes.moveTo(x + s * (i + .86), G - 24); holes.ellipse(x + s * (i + .5), G - 24, s * .36, 17, 0, 0, Math.PI * 2); } c.clip(holes, 'evenodd');
  for (let i = 0; i < n; i++) V(c, R(x + i * s, G - 70, s + 1, 72, 7), cols[i % 4], 4.6); c.restore();
  for (let i = 0; i < n; i++) V(c, E(x + s * (i + .5), G - 24, s * .36, 17), 'rgba(255,255,255,.22)', 3.4);
  for (const m of [x, x + w]) V(c, R(m - 7, G - 76, 14, 79, 7), C.white, 4.6);
}
export function pouf(c, p) { V(c, R(p.x, G - 48, p.w, 48, 18), C.lilac, 5, { pat: A.within(p.x, G - 50, p.w, 52, A.dots('rgba(255,255,255,.7)', 16, 2.4)) }); line(c, [[p.x + 5, G - 25], [p.x + p.w - 5, G - 25]], 3, '#a996cc'); }
export function gate(c, x) { for (let i = -44; i <= 38; i += 16) V(c, R(x + i, G - 74, 7, 72, 3), C.white, 3.6); for (const y of [G - 80, G - 14]) V(c, R(x - 54, y, 108, 11, 5), C.white, 4.6); V(c, R(x - 9, G - 50, 18, 20, 5), C.butter, 4.4); heart(c, x, G - 40, 4, C.coral, 0); }
export function bottle(c, x, y, s = 1) { c.save(); c.translate(x, y); c.scale(s, s); c.rotate(.2); V(c, R(-7, -8, 14, 21, 4), '#eef7fb', 3.8); c.fillStyle = '#fff'; c.fillRect(-5, 0, 10, 10); line(c, [[-5, 1], [0, 1]], 2, C.blue); line(c, [[-5, 6], [-1, 6]], 2, C.blue); V(c, R(-8, -13, 16, 6, 2), C.pink, 3.4); V(c, SVG('M-4 -13Q-4 -18 -1.5 -20Q0 -23 1.5 -20Q4 -18 4 -13Z', 6), '#f0b98c', 3); c.restore(); }
